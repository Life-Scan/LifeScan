from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.deps import (
    exigir_tipo,
    garantir_acompanhamento_editavel,
    obter_acompanhamento_com_acesso_de_parceiro,
    obter_acompanhamento_do_medico,
    obter_usuario_atual,
)
from app.db.sessao import obter_sessao
from app.models.atribuicao import AtribuicaoParceiro
from app.models.acompanhamento import Acompanhamento, EtapaAcompanhamento, PassoAcompanhamento, StatusAcompanhamento
from app.models.usuario import TipoUsuario, Usuario
from app.models.documento import Documento, StatusDocumento
from app.models.solicitacao import Solicitacao, StatusSolicitacao
from app.views.acompanhamento import (
    AcompanhamentoEdicao,
    AcompanhamentoEntrada,
    AcompanhamentoSaida,
    EtapaEdicao,
    EtapaEntrada,
    EtapaSaida,
    PassoEntrada,
    StatusEntrada,
)
from app.views.paginacao import Pagina, Paginacao, paginar
from app.views.auth import MensagemSaida
from app.services.exclusao_acompanhamento import excluir_dados_acompanhamento

router = APIRouter(prefix="/follow-ups", tags=["Acompanhamentos"])


@router.post("", response_model=AcompanhamentoSaida, status_code=status.HTTP_201_CREATED)
def criar_acompanhamento(
    dados: AcompanhamentoEntrada,
    medico: Usuario = Depends(exigir_tipo(TipoUsuario.medico)),
    sessao: Session = Depends(obter_sessao),
) -> Acompanhamento:
    """Abre o acompanhamento de um paciente. Não depende de o paciente já ter acessado o sistema."""
    paciente = sessao.get(Usuario, dados.paciente_id)
    if paciente is None or paciente.tipo_usuario != TipoUsuario.paciente:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    if not paciente.ativo:
        raise HTTPException(status.HTTP_409_CONFLICT, "A conta deste paciente está desativada.")

    acompanhamento = Acompanhamento(
        medico_id=medico.id,
        paciente_id=paciente.id,
        titulo=dados.titulo,
        descricao=dados.descricao,
    )
    sessao.add(acompanhamento)
    sessao.flush()
    # Nasce com uma etapa só; as próximas o médico adiciona em "Gerenciar etapas"
    sessao.add(EtapaAcompanhamento(
        acompanhamento_id=acompanhamento.id, titulo=ETAPA_INICIAL, ordem=1, concluida=False, atual=True,
    ))
    sessao.commit()
    return acompanhamento


@router.get("", response_model=Pagina[AcompanhamentoSaida] | list[AcompanhamentoSaida])
def listar_acompanhamentos(
    paginacao: Paginacao = Depends(),
    status_filtro: StatusAcompanhamento | None = Query(None, alias="status"),
    busca: str | None = Query(None, max_length=255, description="Parte do nome do paciente ou título do acompanhamento"),
    # O colaborador não participa dos acompanhamentos
    usuario: Usuario = Depends(exigir_tipo(TipoUsuario.medico, TipoUsuario.paciente, TipoUsuario.parceiro)),
    sessao: Session = Depends(obter_sessao),
):
    """Médico: os acompanhamentos que conduz. Paciente: a própria. Parceiro: as que lhe foram atribuídas."""
    consulta = select(Acompanhamento).options(selectinload(Acompanhamento.medico), selectinload(Acompanhamento.paciente))
    if usuario.tipo_usuario == TipoUsuario.medico:
        consulta = consulta.where(Acompanhamento.medico_id == usuario.id)
    elif usuario.tipo_usuario == TipoUsuario.paciente:
        consulta = consulta.where(Acompanhamento.paciente_id == usuario.id)
    else:
        consulta = consulta.join(
            AtribuicaoParceiro, AtribuicaoParceiro.acompanhamento_id == Acompanhamento.id
        ).where(AtribuicaoParceiro.parceiro_id == usuario.id)
    if status_filtro is not None:
        consulta = consulta.where(Acompanhamento.status == status_filtro)
    termo = busca.strip() if busca else ""
    if termo:
        consulta = consulta.where(or_(
            Acompanhamento.titulo.icontains(termo, autoescape=True),
            Acompanhamento.paciente.has(Usuario.nome.icontains(termo, autoescape=True)),
        ))
    return paginar(sessao, consulta.order_by(Acompanhamento.atualizado_em.desc(), Acompanhamento.id.desc()), paginacao)


@router.get("/{acompanhamento_id}", response_model=AcompanhamentoSaida)
def obter_acompanhamento(acompanhamento: Acompanhamento = Depends(obter_acompanhamento_com_acesso_de_parceiro)) -> Acompanhamento:
    return acompanhamento


@router.delete("/{acompanhamento_id}", response_model=MensagemSaida)
def excluir_acompanhamento(
    resposta: Response,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> MensagemSaida:
    """Apaga o acompanhamento e seus dados, preservando as contas dos participantes."""
    pendentes = excluir_dados_acompanhamento(sessao, acompanhamento)
    if pendentes:
        resposta.status_code = status.HTTP_202_ACCEPTED
        return MensagemSaida(mensagem=(
            "Acompanhamento excluído. A remoção de alguns arquivos do disco ainda está pendente. "
            "Avise o administrador para concluir a limpeza."
        ))
    return MensagemSaida(mensagem="Acompanhamento e seus dados excluídos definitivamente. As contas dos usuários foram mantidas.")


@router.patch("/{acompanhamento_id}", response_model=AcompanhamentoSaida)
def editar_acompanhamento(
    dados: AcompanhamentoEdicao,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> Acompanhamento:
    acompanhamento.titulo = dados.titulo
    acompanhamento.descricao = dados.descricao or None
    sessao.commit()
    return acompanhamento


@router.get("/{acompanhamento_id}/summary")
def resumo_acompanhamento(
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_com_acesso_de_parceiro),
    usuario: Usuario = Depends(obter_usuario_atual),
    sessao: Session = Depends(obter_sessao),
) -> dict[str, int]:
    pedidos = select(func.count(Solicitacao.id)).where(
        Solicitacao.acompanhamento_id == acompanhamento.id, Solicitacao.status == StatusSolicitacao.pendente
    )
    if usuario.tipo_usuario != TipoUsuario.medico:
        pedidos = pedidos.where(Solicitacao.destinatario_id == usuario.id)
    documentos = 0
    if usuario.tipo_usuario == TipoUsuario.medico:
        documentos = sessao.scalar(select(func.count(Documento.id)).where(
            Documento.acompanhamento_id == acompanhamento.id, Documento.status == StatusDocumento.enviado,
            Documento.enviado_por_id != usuario.id,
        ))
    return {"solicitacoes": sessao.scalar(pedidos), "documentos": documentos}


@router.patch("/{acompanhamento_id}/step", response_model=AcompanhamentoSaida)
def alterar_passo(
    dados: PassoEntrada,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> Acompanhamento:
    """Altera o passo atual do acompanhamento entre consulta, exame e retorno."""
    garantir_acompanhamento_editavel(acompanhamento)
    acompanhamento.passo_atual = dados.passo_atual
    sessao.commit()
    return acompanhamento


@router.patch("/{acompanhamento_id}/status", response_model=AcompanhamentoSaida)
def alterar_status(
    dados: StatusEntrada,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> Acompanhamento:
    """Encerra ou reabre o acompanhamento. Encerrada, ela fica somente leitura."""
    acompanhamento.status = dados.status
    sessao.commit()
    return acompanhamento


_ETAPAS_PADRAO = (
    (PassoAcompanhamento.consulta, "Consulta"),
    (PassoAcompanhamento.exame, "Exame"),
    (PassoAcompanhamento.retorno, "Retorno"),
)
ETAPA_INICIAL = "Primeira consulta"
_PASSOS_POR_TITULO = {"primeira consulta": PassoAcompanhamento.consulta, "consulta": PassoAcompanhamento.consulta, "exame": PassoAcompanhamento.exame, "retorno": PassoAcompanhamento.retorno}


def _listar_etapas_ordenadas(sessao: Session, acompanhamento_id: int) -> list[EtapaAcompanhamento]:
    return list(
        sessao.scalars(
            select(EtapaAcompanhamento)
            .where(EtapaAcompanhamento.acompanhamento_id == acompanhamento_id)
            .order_by(EtapaAcompanhamento.ordem, EtapaAcompanhamento.id)
        )
    )


def _garantir_etapas(sessao: Session, acompanhamento: Acompanhamento) -> list[EtapaAcompanhamento]:
    """Etapas do acompanhamento. Os criados antes das etapas personalizadas ganham as padrão na 1ª leitura."""
    etapas = _listar_etapas_ordenadas(sessao, acompanhamento.id)
    if etapas:
        return etapas
    # Trava a linha do acompanhamento e confere de novo: duas leituras ao mesmo tempo (a tela pede as
    # etapas em paralelo) criavam as etapas padrão duas vezes
    sessao.execute(select(Acompanhamento.id).where(Acompanhamento.id == acompanhamento.id).with_for_update())
    etapas = _listar_etapas_ordenadas(sessao, acompanhamento.id)
    if etapas:
        return etapas
    indice_atual = next(
        (i for i, (chave, _) in enumerate(_ETAPAS_PADRAO) if chave == acompanhamento.passo_atual),
        0,
    )
    for indice, (_, titulo) in enumerate(_ETAPAS_PADRAO, start=1):
        sessao.add(
            EtapaAcompanhamento(
                acompanhamento_id=acompanhamento.id,
                titulo=titulo,
                ordem=indice,
                concluida=(indice - 1) < indice_atual,
                atual=(indice - 1) == indice_atual,
            )
        )
    sessao.commit()
    return _listar_etapas_ordenadas(sessao, acompanhamento.id)


def _marcar_etapa_atual(etapas: list[EtapaAcompanhamento], alvo_id: int, acompanhamento: Acompanhamento) -> None:
    indice_alvo = next(i for i, e in enumerate(etapas) if e.id == alvo_id)
    for indice, etapa in enumerate(etapas):
        etapa.ordem = indice + 1
        etapa.concluida = indice < indice_alvo
        etapa.atual = indice == indice_alvo
    passo_equivalente = _PASSOS_POR_TITULO.get(etapas[indice_alvo].titulo.strip().lower())
    if passo_equivalente is not None:
        acompanhamento.passo_atual = passo_equivalente


@router.get("/{acompanhamento_id}/steps", response_model=list[EtapaSaida])
def listar_etapas(
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_com_acesso_de_parceiro),
    sessao: Session = Depends(obter_sessao),
) -> list[EtapaAcompanhamento]:
    """Lista as etapas do acompanhamento (os antigos, sem etapas, ganham as 3 padrão na primeira leitura)."""
    return _garantir_etapas(sessao, acompanhamento)


@router.post("/{acompanhamento_id}/steps", response_model=EtapaSaida, status_code=status.HTTP_201_CREATED)
def adicionar_etapa(
    dados: EtapaEntrada,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> EtapaAcompanhamento:
    """Adiciona uma nova etapa ao acompanhamento."""
    garantir_acompanhamento_editavel(acompanhamento)
    etapas = _garantir_etapas(sessao, acompanhamento)
    nova = EtapaAcompanhamento(
        acompanhamento_id=acompanhamento.id,
        titulo=dados.titulo,
        ordem=len(etapas) + 1,
        concluida=False,
        atual=False,
    )
    sessao.add(nova)
    sessao.commit()
    return nova


@router.patch("/{acompanhamento_id}/steps/{etapa_id}", response_model=list[EtapaSaida])
def editar_etapa(
    etapa_id: int,
    dados: EtapaEdicao,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> list[EtapaAcompanhamento]:
    """Edita o título de uma etapa e/ou define como etapa atual."""
    garantir_acompanhamento_editavel(acompanhamento)
    etapas = _garantir_etapas(sessao, acompanhamento)
    etapa = next((e for e in etapas if e.id == etapa_id), None)
    if etapa is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Etapa não encontrada.")
    if dados.titulo is not None:
        etapa.titulo = dados.titulo
    if dados.atual:
        _marcar_etapa_atual(etapas, etapa.id, acompanhamento)
    sessao.commit()
    return _listar_etapas_ordenadas(sessao, acompanhamento.id)


@router.delete("/{acompanhamento_id}/steps/{etapa_id}", response_model=list[EtapaSaida])
def excluir_etapa(
    etapa_id: int,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> list[EtapaAcompanhamento]:
    """Exclui uma etapa do acompanhamento (mantendo pelo menos uma)."""
    garantir_acompanhamento_editavel(acompanhamento)
    etapas = _garantir_etapas(sessao, acompanhamento)
    indice = next((i for i, e in enumerate(etapas) if e.id == etapa_id), None)
    if indice is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Etapa não encontrada.")
    if len(etapas) <= 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "O acompanhamento precisa ter pelo menos uma etapa.")

    removida = etapas.pop(indice)
    sessao.delete(removida)
    if removida.atual and etapas:
        proximo_indice = min(indice, len(etapas) - 1)
        _marcar_etapa_atual(etapas, etapas[proximo_indice].id, acompanhamento)
    else:
        for i, etapa in enumerate(etapas, start=1):
            etapa.ordem = i
    sessao.commit()
    return _listar_etapas_ordenadas(sessao, acompanhamento.id)
