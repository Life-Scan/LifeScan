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
from app.models.acompanhamento import Acompanhamento, StatusAcompanhamento
from app.models.usuario import TipoUsuario, Usuario
from app.models.documento import Documento, StatusDocumento
from app.models.solicitacao import Solicitacao, StatusSolicitacao
from app.schemas.acompanhamento import AcompanhamentoEdicao, AcompanhamentoEntrada, AcompanhamentoSaida, PassoEntrada, StatusEntrada
from app.schemas.paginacao import Pagina, Paginacao, paginar
from app.schemas.auth import MensagemSaida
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
