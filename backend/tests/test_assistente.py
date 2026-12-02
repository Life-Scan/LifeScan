"""Assistente do médico: o Gemini é simulado; nenhum teste chama a API de verdade."""

import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest

from app.models.agendamento import Agendamento
from app.services import assistente as servico
from tests.conftest import abrir_sessao

FUSO = "America/Sao_Paulo"


class GeminiFalso:
    """Devolve as interações roteirizadas, na ordem, e guarda o que recebeu."""

    def __init__(self):
        self.roteiro: list[SimpleNamespace] = []
        self.recebido: list[dict] = []
        self.interactions = self

    def create(self, **parametros):
        self.recebido.append(parametros)
        proximo = self.roteiro.pop(0)
        if isinstance(proximo, Exception):
            raise proximo
        return proximo


class ErroGemini(Exception):
    def __init__(self, codigo: int):
        super().__init__(f"Erro {codigo}")
        self.status_code = codigo


def _texto(conteudo: str, ident: str = "int-1") -> SimpleNamespace:
    return SimpleNamespace(id=ident, output_text=conteudo, steps=[SimpleNamespace(type="model_output")])


def _chamada(nome: str, argumentos: dict, ident: str = "int-1", chamada_id: str = "c1") -> SimpleNamespace:
    passo = SimpleNamespace(type="function_call", id=chamada_id, name=nome, arguments=argumentos)
    return SimpleNamespace(id=ident, output_text="", steps=[passo])


def _resultado_enviado(parametros: dict) -> dict:
    """Conteúdo do function_result que o backend mandou para a IA."""
    resultado = parametros["input"][0]
    return {"is_error": resultado["is_error"], **json.loads(resultado["result"][0]["text"])}


def _local_daqui_a(dias: int, hora: int = 14) -> str:
    momento = datetime.now(ZoneInfo(FUSO)) + timedelta(days=dias)
    return momento.replace(hour=hora, minute=0).strftime("%Y-%m-%dT%H:%M")


def _agendamentos() -> list[Agendamento]:
    sessao = abrir_sessao()
    encontrados = sessao.query(Agendamento).all()
    sessao.close()
    return encontrados


@pytest.fixture
def gemini(config_teste, monkeypatch):
    falso = GeminiFalso()
    monkeypatch.setattr(config_teste, "chave_gemini", "chave-de-teste")
    monkeypatch.setattr(servico, "_cliente", lambda _chave: falso)
    return falso


@pytest.fixture
def paciente_atendido(cliente, medico, paciente, acompanhamento):
    resposta = cliente.post(
        f"/follow-ups/{acompanhamento['id']}/consultations",
        json={"tipo": "consulta", "data": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(), "anotacoes": "1ª"},
        headers=medico["headers"],
    )
    assert resposta.status_code == 201, resposta.text
    return paciente


def _enviar(cliente, medico, mensagem: str, conversa_id: str | None = None):
    dados = {"mensagem": mensagem, "fuso": FUSO}
    if conversa_id:
        dados["conversa_id"] = conversa_id
    return cliente.post("/assistant/messages", json=dados, headers=medico["headers"])


def test_sem_chave_responde_503(cliente, medico, config_teste, monkeypatch):
    monkeypatch.setattr(config_teste, "chave_gemini", "")
    resposta = _enviar(cliente, medico, "Oi")
    assert resposta.status_code == 503


def test_so_o_medico_usa(cliente, colaborador, paciente, gemini):
    assert _enviar(cliente, colaborador, "Oi").status_code == 403
    assert _enviar(cliente, paciente, "Oi").status_code == 403
    assert gemini.recebido == []


def test_nome_do_paciente_nao_vai_para_a_ia(cliente, medico, paciente, outro_paciente, gemini):
    carlos, maria = paciente["usuario"]["id"], outro_paciente["usuario"]["id"]
    gemini.roteiro = [_texto(f"Certo, paciente #{carlos} e paciente #{maria}.")]

    resposta = _enviar(cliente, medico, f"Agenda {{{{paciente:{carlos}}}}} e a maria alves amanhã")

    assert resposta.status_code == 200, resposta.text
    enviado = gemini.recebido[0]["input"]
    assert f"paciente #{carlos}" in enviado and f"paciente #{maria}" in enviado
    assert "Carlos" not in enviado and "maria alves" not in enviado.lower()
    assert enviado.startswith("[Agora: ")
    # Na volta, o médico lê os nomes
    assert resposta.json()["resposta"] == "Certo, Carlos Lima e Maria Alves."


def test_agendar_pede_confirmacao_e_so_entao_executa(cliente, medico, paciente_atendido, gemini):
    pid = paciente_atendido["usuario"]["id"]
    quando = _local_daqui_a(2)
    gemini.roteiro = [_chamada("agendar_consulta", {"paciente_id": pid, "data_hora": quando})]

    resposta = _enviar(cliente, medico, f"Agenda {{{{paciente:{pid}}}}} depois de amanhã às 14h")

    corpo = resposta.json()
    assert corpo["acao_pendente"]["nome"] == "agendar_consulta"
    assert "Carlos Lima" in corpo["acao_pendente"]["descricao"]
    assert _agendamentos() == []  # nada é gravado sem confirmação

    gemini.roteiro = [_texto(f"Consulta de paciente #{pid} agendada.", ident="int-2")]
    confirmacao = cliente.post("/assistant/actions", json={
        "conversa_id": corpo["conversa_id"],
        "chamada": {k: corpo["acao_pendente"][k] for k in ("id", "nome", "argumentos")},
        "confirmar": True,
        "fuso": FUSO,
    }, headers=medico["headers"])

    assert confirmacao.status_code == 200, confirmacao.text
    assert confirmacao.json()["agenda_alterada"] is True
    assert confirmacao.json()["resposta"] == "Consulta de Carlos Lima agendada."
    assert len(_agendamentos()) == 1
    enviado = _resultado_enviado(gemini.recebido[-1])
    assert enviado["is_error"] is False and enviado["data_hora"] == quando
    assert gemini.recebido[-1]["previous_interaction_id"] == "int-1"


def test_recusar_nao_altera_nada(cliente, medico, paciente_atendido, gemini):
    pid = paciente_atendido["usuario"]["id"]
    gemini.roteiro = [_texto("Tudo bem, não agendei.")]
    resposta = cliente.post("/assistant/actions", json={
        "conversa_id": "int-1",
        "chamada": {"id": "c1", "nome": "agendar_consulta", "argumentos": {"paciente_id": pid, "data_hora": _local_daqui_a(2)}},
        "confirmar": False,
    }, headers=medico["headers"])

    assert resposta.json()["agenda_alterada"] is False
    assert _agendamentos() == []
    assert "recusado" in _resultado_enviado(gemini.recebido[0])


def test_erro_de_regra_volta_para_a_ia(cliente, medico, paciente_atendido, gemini):
    pid = paciente_atendido["usuario"]["id"]
    gemini.roteiro = [_texto("Esse horário já passou.")]
    resposta = cliente.post("/assistant/actions", json={
        "conversa_id": "int-1",
        "chamada": {"id": "c1", "nome": "agendar_consulta", "argumentos": {"paciente_id": pid, "data_hora": _local_daqui_a(-2)}},
        "confirmar": True,
    }, headers=medico["headers"])

    assert resposta.json()["agenda_alterada"] is False
    assert _agendamentos() == []
    enviado = _resultado_enviado(gemini.recebido[0])
    assert enviado["is_error"] is True and "futuras" in enviado["erro"]


def test_paciente_inexistente_nao_vira_cartao(cliente, medico, gemini):
    gemini.roteiro = [
        _chamada("agendar_consulta", {"paciente_id": 999, "data_hora": _local_daqui_a(2)}),
        _texto("Não encontrei esse paciente.", ident="int-2"),
    ]
    resposta = _enviar(cliente, medico, "Agenda o paciente #999")

    assert resposta.json()["acao_pendente"] is None
    assert _resultado_enviado(gemini.recebido[1])["erro"] == "Paciente não encontrado."


def test_listar_agendamentos_roda_sozinho_e_sem_nome(cliente, medico, paciente_atendido, gemini):
    pid = paciente_atendido["usuario"]["id"]
    cliente.post("/appointments", json={
        "paciente_id": pid, "data_hora": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        "observacao": "Carlos pediu horário cedo",
    }, headers=medico["headers"])
    gemini.roteiro = [
        _chamada("listar_agendamentos", {"inicio": _local_daqui_a(0, 0), "fim": _local_daqui_a(7, 0)}),
        _texto("Você tem 1 consulta nesta semana.", ident="int-2"),
    ]

    resposta = _enviar(cliente, medico, "O que tenho esta semana?")

    assert resposta.json()["resposta"] == "Você tem 1 consulta nesta semana."
    texto_enviado = gemini.recebido[1]["input"][0]["result"][0]["text"]
    assert f"paciente #{pid}" in texto_enviado
    assert "Carlos" not in texto_enviado  # nem o nome nem a observação


def test_alteracao_junto_com_outra_chamada_e_recusada(cliente, medico, paciente_atendido, gemini):
    pid = paciente_atendido["usuario"]["id"]
    passos = [
        SimpleNamespace(type="function_call", id="c1", name="listar_acompanhamentos", arguments={"paciente_id": pid}),
        SimpleNamespace(type="function_call", id="c2", name="cancelar_consulta", arguments={"agendamento_id": 1}),
    ]
    gemini.roteiro = [SimpleNamespace(id="int-1", output_text="", steps=passos), _texto("Ok.", ident="int-2")]

    resposta = _enviar(cliente, medico, f"Cancela a consulta de {{{{paciente:{pid}}}}}")

    assert resposta.json()["acao_pendente"] is None
    resultados = gemini.recebido[1]["input"]
    assert [r["is_error"] for r in resultados] == [False, True]


@pytest.fixture
def com_reservas(config_teste, monkeypatch):
    monkeypatch.setattr(config_teste, "modelo_assistente", "principal")
    monkeypatch.setattr(config_teste, "modelos_reserva_texto", "reserva-1, reserva-2")


def test_modelo_sobrecarregado_passa_para_o_reserva(cliente, medico, gemini, com_reservas):
    gemini.roteiro = [ErroGemini(503), ErroGemini(429), _texto("Oi!")]

    resposta = _enviar(cliente, medico, "Oi")

    assert resposta.json()["resposta"] == "Oi!"
    assert [p["model"] for p in gemini.recebido] == ["principal", "reserva-1", "reserva-2"]


def test_todos_no_limite_responde_429(cliente, medico, gemini, com_reservas):
    gemini.roteiro = [ErroGemini(429), ErroGemini(429), ErroGemini(429)]
    assert _enviar(cliente, medico, "Oi").status_code == 429


def test_erro_do_pedido_nao_tenta_reserva(cliente, medico, gemini, com_reservas):
    gemini.roteiro = [ErroGemini(400)]
    assert _enviar(cliente, medico, "Oi").status_code == 502
    assert len(gemini.recebido) == 1


def test_acao_que_nao_passaria_nao_vira_cartao(cliente, medico, paciente, acompanhamento, gemini):
    """Paciente sem a primeira consulta: a regra barra antes do cartão, e a IA recebe o motivo."""
    pid = paciente["usuario"]["id"]
    gemini.roteiro = [
        _chamada("agendar_consulta", {"paciente_id": pid, "data_hora": _local_daqui_a(2)}),
        _texto("Esse paciente ainda não passou pela primeira consulta.", ident="int-2"),
    ]

    resposta = _enviar(cliente, medico, f"Agenda {{{{paciente:{pid}}}}} depois de amanhã")

    assert resposta.json()["acao_pendente"] is None
    enviado = _resultado_enviado(gemini.recebido[1])
    assert enviado["is_error"] is True and "primeira consulta" in enviado["erro"]


def test_horario_ocupado_nao_vira_cartao(cliente, medico, paciente_atendido, gemini):
    pid = paciente_atendido["usuario"]["id"]
    quando = _local_daqui_a(2)
    cliente.post("/appointments", json={
        "paciente_id": pid, "data_hora": datetime.fromisoformat(quando).replace(tzinfo=ZoneInfo(FUSO)).isoformat(),
    }, headers=medico["headers"])
    gemini.roteiro = [
        _chamada("agendar_consulta", {"paciente_id": pid, "data_hora": quando}),
        _texto("Esse horário já está ocupado.", ident="int-2"),
    ]

    resposta = _enviar(cliente, medico, "Agenda de novo no mesmo horário")

    assert resposta.json()["acao_pendente"] is None
    assert _resultado_enviado(gemini.recebido[1])["is_error"] is True
