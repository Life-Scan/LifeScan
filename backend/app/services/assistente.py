"""Assistente do médico: conversa com o Gemini, que mexe na agenda por meio de ferramentas.

Anonimização: o Gemini só vê IDs ("paciente #12"). O paciente escolhido no seletor do chat chega
como `{{paciente:12}}`, e nomes completos digitados são trocados pelo ID antes do envio. Na volta,
o ID vira nome de novo, só para o médico.

Alterações (agendar, remarcar, cancelar) nunca rodam direto: a IA propõe, o médico confirma na tela
e só então o backend executa, pelas mesmas regras de services/agendamentos.py.
"""

import json
import re
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import obter_configuracoes
from app.models.agendamento import StatusAgendamento
from app.models.usuario import TipoUsuario, Usuario
from app.services import agendamentos
from app.views.agendamento import AgendamentoAtualizacao, AgendamentoEntrada
from app.views.assistente import (
    AcaoPendenteSaida,
    ConfirmacaoAcaoEntrada,
    MensagemAssistenteEntrada,
    RespostaAssistenteSaida,
)

# Teto de idas e voltas com a IA por mensagem do médico (evita laço infinito de ferramentas)
MAX_RODADAS = 6
# Máximo de consultas devolvidas por listagem
LIMITE_AGENDAMENTOS = 50

FERRAMENTAS_DE_ALTERACAO = {"agendar_consulta", "remarcar_consulta", "cancelar_consulta"}

TOKEN_PACIENTE = re.compile(r"\{\{paciente:(\d+)\}\}")
REFERENCIA_PACIENTE = re.compile(r"paciente #(\d+)", re.IGNORECASE)

DIAS_DA_SEMANA = ["segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]

# Erros das regras de negócio e de argumentos malformados vindos da IA
ERROS_DE_FERRAMENTA = (HTTPException, ValueError, KeyError, TypeError)

INSTRUCOES = """Você é o assistente de agenda do médico no LifeScan. Responda em português do Brasil, curto e direto, \
em texto simples: sem Markdown (nada de asteriscos ou títulos); para listas, uma linha por item começando com "- ". \
Datas para o médico no formato DD/MM às HH:MM.

Privacidade: você não conhece o nome de nenhum paciente. Cada paciente aparece como "paciente #ID". \
Refira-se a ele sempre assim e nunca invente nomes. Se o médico citar um paciente sem o "paciente #ID", \
peça que ele escolha o paciente no seletor do chat (digitando @).

Datas: cada mensagem começa com a data e hora atuais e o fuso do médico. Interprete "amanhã", "sexta" \
etc. a partir dela. Nas ferramentas, use sempre horário local no formato AAAA-MM-DDTHH:MM.

Ferramentas: consulte antes de alterar quando faltar informação (ex.: listar_agendamentos para achar o ID \
da consulta a remarcar ou cancelar). Se o paciente tiver mais de um acompanhamento ativo, pergunte qual.

Alterações: agendar_consulta, remarcar_consulta e cancelar_consulta só rodam depois que o médico confirma \
na tela. Chame uma por vez, sozinha na rodada. Não diga que algo foi feito antes de receber o resultado.

Escopo: só a agenda de consultas. Para qualquer outro pedido, diga que ainda não sabe fazer isso. \
Não dê orientação clínica."""

_DATA_HORA = {"type": "string", "description": "Data e hora local, formato AAAA-MM-DDTHH:MM"}

FERRAMENTAS: list[dict[str, Any]] = [
    {
        "type": "function",
        "name": "listar_acompanhamentos",
        "description": "Acompanhamentos ativos do paciente em que dá para agendar consulta.",
        "parameters": {
            "type": "object",
            "properties": {"paciente_id": {"type": "integer"}},
            "required": ["paciente_id"],
        },
    },
    {
        "type": "function",
        "name": "listar_agendamentos",
        "description": "Consultas da agenda entre duas datas (fim exclusivo), em ordem de horário.",
        "parameters": {
            "type": "object",
            "properties": {
                "inicio": _DATA_HORA,
                "fim": _DATA_HORA,
                "status": {"type": "string", "enum": [s.value for s in StatusAgendamento]},
            },
            "required": ["inicio", "fim"],
        },
    },
    {
        "type": "function",
        "name": "agendar_consulta",
        "description": "Propõe agendar uma consulta. Só executa depois da confirmação do médico.",
        "parameters": {
            "type": "object",
            "properties": {
                "paciente_id": {"type": "integer"},
                "data_hora": _DATA_HORA,
                "acompanhamento_id": {
                    "type": "integer",
                    "description": "Obrigatório quando o paciente tem mais de um acompanhamento ativo.",
                },
                "observacao": {"type": "string", "description": "Opcional, até 255 caracteres."},
            },
            "required": ["paciente_id", "data_hora"],
        },
    },
    {
        "type": "function",
        "name": "remarcar_consulta",
        "description": "Propõe mudar a data e hora de uma consulta agendada. Só executa depois da confirmação.",
        "parameters": {
            "type": "object",
            "properties": {"agendamento_id": {"type": "integer"}, "data_hora": _DATA_HORA},
            "required": ["agendamento_id", "data_hora"],
        },
    },
    {
        "type": "function",
        "name": "cancelar_consulta",
        "description": "Propõe cancelar uma consulta agendada. Só executa depois da confirmação.",
        "parameters": {
            "type": "object",
            "properties": {"agendamento_id": {"type": "integer"}},
            "required": ["agendamento_id"],
        },
    },
]


# --- Datas ---------------------------------------------------------------

def _fuso(nome: str | None) -> ZoneInfo:
    for candidato in (nome, obter_configuracoes().fuso_padrao):
        if candidato:
            try:
                return ZoneInfo(candidato)
            except (ZoneInfoNotFoundError, ValueError):
                continue
    return ZoneInfo("UTC")


def _ler_data_hora(texto: Any, fuso: ZoneInfo) -> datetime:
    """Horário local vindo da IA -> datetime com fuso (o schema de entrada converte para UTC)."""
    valor = datetime.fromisoformat(str(texto))
    return valor if valor.tzinfo is not None else valor.replace(tzinfo=fuso)


def _local(utc_sem_fuso: datetime, fuso: ZoneInfo) -> datetime:
    return utc_sem_fuso.replace(tzinfo=timezone.utc).astimezone(fuso)


def _para_ia(utc_sem_fuso: datetime, fuso: ZoneInfo) -> str:
    return _local(utc_sem_fuso, fuso).strftime("%Y-%m-%dT%H:%M")


def _para_medico(momento: datetime) -> str:
    return momento.strftime("%d/%m/%Y às %H:%M")


def _cabecalho_agora(fuso: ZoneInfo) -> str:
    agora = datetime.now(fuso)
    return f"[Agora: {DIAS_DA_SEMANA[agora.weekday()]}, {agora:%Y-%m-%dT%H:%M}, fuso {fuso.key}]"


# --- Anonimização ----------------------------------------------------------

def anonimizar(sessao: Session, texto: str) -> str:
    """Troca o paciente do seletor e nomes completos digitados por "paciente #ID"."""
    texto = TOKEN_PACIENTE.sub(lambda m: f"paciente #{m[1]}", texto)
    pacientes = sessao.execute(
        select(Usuario.id, Usuario.nome).where(Usuario.tipo_usuario == TipoUsuario.paciente)
    ).all()
    # Nomes maiores primeiro: "Maria Alves Souza" antes de "Maria Alves"
    for paciente_id, nome in sorted(pacientes, key=lambda p: len(p.nome), reverse=True):
        padrao = re.compile(rf"(?<!\w){re.escape(nome.strip())}(?!\w)", re.IGNORECASE)
        texto = padrao.sub(f"paciente #{paciente_id}", texto)
    return texto


def desanonimizar(sessao: Session, texto: str) -> str:
    """Troca "paciente #ID" pelo nome, para o médico ler. ID desconhecido fica como está."""
    ids = {int(m) for m in REFERENCIA_PACIENTE.findall(texto)}
    if not ids:
        return texto
    nomes = dict(sessao.execute(
        select(Usuario.id, Usuario.nome).where(Usuario.id.in_(ids), Usuario.tipo_usuario == TipoUsuario.paciente)
    ).all())
    return REFERENCIA_PACIENTE.sub(lambda m: nomes.get(int(m[1]), m[0]), texto)


# --- Ferramentas -----------------------------------------------------------

def _listar_acompanhamentos(sessao: Session, argumentos: dict, _fuso_medico: ZoneInfo) -> dict:
    acompanhamentos = agendamentos.listar_acompanhamentos_agendaveis(sessao, int(argumentos["paciente_id"]))
    if not acompanhamentos:
        return {"acompanhamentos": [], "aviso": "Nenhum acompanhamento agendável: paciente sem primeira consulta, "
                                                "com acompanhamento encerrado ou conta desativada."}
    return {"acompanhamentos": [{"id": a.id, "titulo": a.titulo} for a in acompanhamentos]}


def _listar_agendamentos(sessao: Session, argumentos: dict, fuso: ZoneInfo, medico: Usuario) -> dict:
    inicio = _ler_data_hora(argumentos["inicio"], fuso).astimezone(timezone.utc).replace(tzinfo=None)
    fim = _ler_data_hora(argumentos["fim"], fuso).astimezone(timezone.utc).replace(tzinfo=None)
    status_filtro = StatusAgendamento(argumentos["status"]) if argumentos.get("status") else None
    consulta = agendamentos.consulta_agendamentos(medico, inicio, fim, status_filtro, "asc")
    encontrados = sessao.scalars(consulta.limit(LIMITE_AGENDAMENTOS)).all()
    # Sem observação: texto livre pode trazer nome do paciente
    return {"agendamentos": [
        {
            "id": a.id,
            "paciente": f"paciente #{a.acompanhamento.paciente_id}",
            "acompanhamento_id": a.acompanhamento_id,
            "data_hora": _para_ia(a.data_hora, fuso),
            "status": a.status.value,
        }
        for a in encontrados
    ]}


def _executar_leitura(sessao: Session, medico: Usuario, nome: str, argumentos: dict, fuso: ZoneInfo) -> dict:
    if nome == "listar_acompanhamentos":
        return _listar_acompanhamentos(sessao, argumentos, fuso)
    if nome == "listar_agendamentos":
        return _listar_agendamentos(sessao, argumentos, fuso, medico)
    raise ValueError(f"Ferramenta desconhecida: {nome}.")


def _resumo_agendamento(agendamento, fuso: ZoneInfo) -> dict:
    return {
        "agendamento_id": agendamento.id,
        "paciente": f"paciente #{agendamento.acompanhamento.paciente_id}",
        "data_hora": _para_ia(agendamento.data_hora, fuso),
        "status": agendamento.status.value,
    }


def _executar_alteracao(sessao: Session, medico: Usuario, nome: str, argumentos: dict, fuso: ZoneInfo) -> dict:
    if nome == "agendar_consulta":
        return _resumo_agendamento(agendamentos.agendar(sessao, _entrada_agendamento(argumentos, fuso), medico), fuso)
    if nome == "remarcar_consulta":
        dados = AgendamentoAtualizacao(data_hora=_ler_data_hora(argumentos["data_hora"], fuso))
        return _resumo_agendamento(agendamentos.remarcar(sessao, int(argumentos["agendamento_id"]), dados), fuso)
    if nome == "cancelar_consulta":
        agendamento = agendamentos.alterar_status(sessao, int(argumentos["agendamento_id"]), StatusAgendamento.cancelada)
        return _resumo_agendamento(agendamento, fuso)
    raise ValueError(f"Ferramenta desconhecida: {nome}.")


def _entrada_agendamento(argumentos: dict, fuso: ZoneInfo) -> AgendamentoEntrada:
    return AgendamentoEntrada(
        paciente_id=int(argumentos["paciente_id"]),
        acompanhamento_id=argumentos.get("acompanhamento_id"),
        data_hora=_ler_data_hora(argumentos["data_hora"], fuso),
        observacao=argumentos.get("observacao"),
    )


def _descrever_alteracao(sessao: Session, nome: str, argumentos: dict, fuso: ZoneInfo) -> str:
    """Texto do cartão de confirmação, com o nome do paciente.

    Antes do cartão, a ação passa pelas mesmas regras da execução (primeira consulta, conflito de horário,
    consulta ainda agendada): o que não daria certo volta como erro para a IA, sem pedir confirmação à toa.
    """
    if nome == "agendar_consulta":
        dados = _entrada_agendamento(argumentos, fuso)
        acompanhamento = agendamentos.validar_agendamento(sessao, dados)
        quando = _para_medico(_local(dados.data_hora, fuso))
        descricao = f"Agendar consulta de {acompanhamento.paciente.nome} em {quando} ({acompanhamento.titulo})"
        if dados.observacao:
            descricao += f". Observação: {dados.observacao}"
        return descricao + "."

    if nome == "remarcar_consulta":
        nova = _ler_data_hora(argumentos["data_hora"], fuso)
        nova_utc = nova.astimezone(timezone.utc).replace(tzinfo=None)
        agendamento = agendamentos.validar_remarcacao(sessao, int(argumentos["agendamento_id"]), nova_utc)
        atual = _para_medico(_local(agendamento.data_hora, fuso))
        paciente = agendamento.acompanhamento.paciente.nome
        return f"Remarcar a consulta de {paciente} de {atual} para {_para_medico(nova)}."

    if nome == "cancelar_consulta":
        agendamento = agendamentos.validar_cancelamento(sessao, int(argumentos["agendamento_id"]))
        atual = _para_medico(_local(agendamento.data_hora, fuso))
        return f"Cancelar a consulta de {agendamento.acompanhamento.paciente.nome} de {atual}."
    raise ValueError(f"Ferramenta desconhecida: {nome}.")


def _mensagem_de_erro(erro: Exception) -> str:
    if isinstance(erro, HTTPException):
        return str(erro.detail)
    if isinstance(erro, KeyError):
        return f"Argumento obrigatório ausente: {erro.args[0]}."
    return str(erro) or "Argumentos inválidos."


def _resultado(chamada_id: str, nome: str, conteudo: dict, erro: bool = False) -> dict:
    return {
        "type": "function_result",
        "call_id": chamada_id,
        "name": nome,
        "result": [{"type": "text", "text": json.dumps(conteudo, ensure_ascii=False)}],
        "is_error": erro,
    }


# --- Gemini ----------------------------------------------------------------

@lru_cache
def _cliente(chave: str):
    from google import genai  # import tardio: só carrega o SDK quando o assistente é usado
    from google.genai import types

    # Poucas tentativas rápidas por modelo: com o modelo sobrecarregado, melhor passar logo ao reserva
    opcoes = types.HttpOptions(
        timeout=45_000,  # ms, por requisição
        retry_options=types.HttpRetryOptions(attempts=2, initial_delay=1.0, max_delay=3.0),
    )
    return genai.Client(api_key=chave, http_options=opcoes)


# Falhas em que vale tentar o próximo modelo: limite, sobrecarga, erro interno, timeout/conexão (sem código)
CODIGOS_TRANSITORIOS = {None, 429, 500, 503}


def _criar_interacao(entrada: str | list[dict], conversa_id: str | None):
    """Chama o Gemini no modelo principal; se ele estiver sobrecarregado ou no limite, tenta os reservas."""
    config = obter_configuracoes()
    if not config.chave_gemini:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Assistente indisponível: defina GEMINI_API_KEY no backend/.env."
        )
    parametros: dict[str, Any] = {"input": entrada, "tools": FERRAMENTAS, "system_instruction": INSTRUCOES}
    if conversa_id:
        parametros["previous_interaction_id"] = conversa_id
    ultimo_erro: Exception | None = None
    for modelo in config.modelos_assistente:
        try:
            return _cliente(config.chave_gemini).interactions.create(model=modelo, **parametros)
        except Exception as erro:  # o SDK não exporta publicamente as classes de erro da Interactions API
            ultimo_erro = erro
            if getattr(erro, "status_code", None) not in CODIGOS_TRANSITORIOS:
                break
    raise _erro_http(ultimo_erro, conversa_id) from ultimo_erro


def _erro_http(erro: Exception | None, conversa_id: str | None) -> HTTPException:
    """Traduz a falha do Gemini para uma resposta em português."""
    codigo = getattr(erro, "status_code", None)
    if codigo == 429:
        return HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "O assistente atingiu o limite de uso. Tente de novo em instantes."
        )
    if codigo == 503:
        return HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "O assistente está indisponível agora. Tente de novo em instantes."
        )
    if codigo == 404 and conversa_id:
        return HTTPException(status.HTTP_410_GONE, "Esta conversa expirou. Comece uma nova.")
    return HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível falar com o assistente agora.")


def _rodar(
    sessao: Session,
    medico: Usuario,
    fuso: ZoneInfo,
    entrada: str | list[dict],
    conversa_id: str | None,
    agenda_alterada: bool = False,
) -> RespostaAssistenteSaida:
    for _ in range(MAX_RODADAS):
        interacao = _criar_interacao(entrada, conversa_id)
        conversa_id = interacao.id
        texto = desanonimizar(sessao, interacao.output_text or "")
        chamadas = [passo for passo in (interacao.steps or []) if getattr(passo, "type", None) == "function_call"]
        if not chamadas:
            return RespostaAssistenteSaida(conversa_id=conversa_id, resposta=texto, agenda_alterada=agenda_alterada)

        # Uma alteração sozinha: vira cartão de confirmação para o médico
        if len(chamadas) == 1 and chamadas[0].name in FERRAMENTAS_DE_ALTERACAO:
            chamada = chamadas[0]
            try:
                descricao = _descrever_alteracao(sessao, chamada.name, chamada.arguments, fuso)
            except ERROS_DE_FERRAMENTA as erro:
                entrada = [_resultado(chamada.id, chamada.name, {"erro": _mensagem_de_erro(erro)}, erro=True)]
                continue
            return RespostaAssistenteSaida(
                conversa_id=conversa_id,
                resposta=texto,
                acao_pendente=AcaoPendenteSaida(
                    id=chamada.id, nome=chamada.name, argumentos=chamada.arguments, descricao=descricao
                ),
                agenda_alterada=agenda_alterada,
            )

        entrada = []
        for chamada in chamadas:
            if chamada.name in FERRAMENTAS_DE_ALTERACAO:
                conteudo, erro = {"erro": "Proponha uma alteração por vez, sozinha na rodada."}, True
            else:
                try:
                    conteudo, erro = _executar_leitura(sessao, medico, chamada.name, chamada.arguments, fuso), False
                except ERROS_DE_FERRAMENTA as falha:
                    conteudo, erro = {"erro": _mensagem_de_erro(falha)}, True
            entrada.append(_resultado(chamada.id, chamada.name, conteudo, erro))

    return RespostaAssistenteSaida(
        conversa_id=conversa_id or "",
        resposta="Não consegui concluir este pedido. Tente reformular.",
        agenda_alterada=agenda_alterada,
    )


# --- Entrada pública ---------------------------------------------------------

def conversar(sessao: Session, medico: Usuario, dados: MensagemAssistenteEntrada) -> RespostaAssistenteSaida:
    fuso = _fuso(dados.fuso)
    entrada = f"{_cabecalho_agora(fuso)}\n{anonimizar(sessao, dados.mensagem)}"
    return _rodar(sessao, medico, fuso, entrada, dados.conversa_id)


def responder_confirmacao(sessao: Session, medico: Usuario, dados: ConfirmacaoAcaoEntrada) -> RespostaAssistenteSaida:
    """Executa (ou recusa) a ação proposta e devolve o resultado para a IA continuar a conversa."""
    fuso = _fuso(dados.fuso)
    chamada = dados.chamada
    alterou = False
    if dados.confirmar:
        try:
            conteudo, erro = _executar_alteracao(sessao, medico, chamada.nome, chamada.argumentos, fuso), False
            alterou = True
        except ERROS_DE_FERRAMENTA as falha:
            sessao.rollback()
            conteudo, erro = {"erro": _mensagem_de_erro(falha)}, True
    else:
        conteudo, erro = {"recusado": "O médico não confirmou. Nada foi alterado."}, False
    entrada = [_resultado(chamada.id, chamada.nome, conteudo, erro)]
    return _rodar(sessao, medico, fuso, entrada, dados.conversa_id, agenda_alterada=alterou)
