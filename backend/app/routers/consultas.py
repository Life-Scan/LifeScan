from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.deps import garantir_acompanhamento_editavel, obter_acompanhamento_com_acesso, obter_acompanhamento_do_medico
from app.db.sessao import obter_sessao
from app.models.consulta import Consulta, Prescricao
from app.models.acompanhamento import Acompanhamento
from app.schemas.auth import MensagemSaida
from app.schemas.consulta import ConsultaEntrada, ConsultaSaida
from app.schemas.paginacao import Pagina, Paginacao, paginar

router = APIRouter(prefix="/follow-ups/{acompanhamento_id}/consultations", tags=["Consultas"])


@router.post("", response_model=ConsultaSaida, status_code=status.HTTP_201_CREATED)
def registrar_consulta(
    dados: ConsultaEntrada,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> Consulta:
    """Registra uma consulta ou retorno, com as prescrições (RF10, RF13)."""
    garantir_acompanhamento_editavel(acompanhamento)
    consulta = Consulta(
        acompanhamento_id=acompanhamento.id,
        tipo=dados.tipo,
        data=dados.data,
        anotacoes=dados.anotacoes,
        prescricoes=[Prescricao(**prescricao.model_dump()) for prescricao in dados.prescricoes],
    )
    sessao.add(consulta)
    sessao.commit()
    return consulta


@router.get("", response_model=Pagina[ConsultaSaida] | list[ConsultaSaida])
def listar_consultas(
    paginacao: Paginacao = Depends(),
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_com_acesso),
    sessao: Session = Depends(obter_sessao),
):
    consulta = (
        select(Consulta).options(selectinload(Consulta.prescricoes))
        .where(Consulta.acompanhamento_id == acompanhamento.id)
        .order_by(Consulta.data.desc(), Consulta.id.desc())
    )
    return paginar(sessao, consulta, paginacao)


def _obter_consulta_do_acompanhamento(sessao: Session, acompanhamento: Acompanhamento, consulta_id: int) -> Consulta:
    consulta = sessao.scalar(
        select(Consulta)
        .options(selectinload(Consulta.prescricoes))
        .where(Consulta.id == consulta_id, Consulta.acompanhamento_id == acompanhamento.id)
    )
    if consulta is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Consulta não encontrada.")
    return consulta


@router.patch("/{consulta_id}", response_model=ConsultaSaida)
def editar_consulta(
    consulta_id: int,
    dados: ConsultaEntrada,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> Consulta:
    """Edita uma consulta ou retorno e suas prescrições."""
    garantir_acompanhamento_editavel(acompanhamento)
    consulta = _obter_consulta_do_acompanhamento(sessao, acompanhamento, consulta_id)
    consulta.tipo = dados.tipo
    consulta.data = dados.data
    consulta.anotacoes = dados.anotacoes
    consulta.prescricoes = [Prescricao(**prescricao.model_dump()) for prescricao in dados.prescricoes]
    sessao.commit()
    return consulta


@router.delete("/{consulta_id}", response_model=MensagemSaida)
def excluir_consulta(
    consulta_id: int,
    acompanhamento: Acompanhamento = Depends(obter_acompanhamento_do_medico),
    sessao: Session = Depends(obter_sessao),
) -> MensagemSaida:
    """Exclui uma consulta ou retorno do acompanhamento."""
    garantir_acompanhamento_editavel(acompanhamento)
    consulta = _obter_consulta_do_acompanhamento(sessao, acompanhamento, consulta_id)
    sessao.delete(consulta)
    sessao.commit()
    return MensagemSaida(mensagem="Consulta excluída.")
