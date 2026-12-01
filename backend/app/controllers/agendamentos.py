"""Agenda de consultas do médico, administrada pelo médico e pelos colaboradores.

As regras ficam em services/agendamentos.py; aqui só entra e sai HTTP.
"""

from typing import Literal

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.deps import exigir_tipo
from app.db.sessao import obter_sessao
from app.models.agendamento import Agendamento, StatusAgendamento
from app.models.usuario import TipoUsuario, Usuario
from app.services import agendamentos as servico
from app.views.agendamento import (
    AcompanhamentoAgendavel,
    AgendamentoAtualizacao,
    AgendamentoEntrada,
    AgendamentoSaida,
    PacienteAgendavel,
    StatusAgendamentoEntrada,
)
from app.views.base import DataHoraEntrada
from app.views.paginacao import Pagina, Paginacao, paginar

router = APIRouter(prefix="/appointments", tags=["Agendamentos"])

# Quem administra a agenda
exigir_equipe = exigir_tipo(TipoUsuario.medico, TipoUsuario.colaborador)


@router.get("/patients", response_model=Pagina[PacienteAgendavel] | list[PacienteAgendavel])
def listar_pacientes_agendaveis(
    busca: str | None = Query(None, max_length=255, description="Parte do nome ou email"),
    paginacao: Paginacao = Depends(),
    _: Usuario = Depends(exigir_equipe),
    sessao: Session = Depends(obter_sessao),
):
    """Pacientes ativos, com acompanhamento ativo e que já passaram pela primeira consulta."""
    return paginar(sessao, servico.consulta_pacientes_agendaveis(busca), paginacao)


@router.get("/patients/{paciente_id}/follow-ups", response_model=list[AcompanhamentoAgendavel])
def listar_acompanhamentos_agendaveis(
    paciente_id: int,
    _: Usuario = Depends(exigir_equipe),
    sessao: Session = Depends(obter_sessao),
):
    return servico.listar_acompanhamentos_agendaveis(sessao, paciente_id)


@router.get("", response_model=Pagina[AgendamentoSaida] | list[AgendamentoSaida])
def listar_agendamentos(
    inicio: DataHoraEntrada | None = Query(None, description="A partir desta data e hora"),
    fim: DataHoraEntrada | None = Query(None, description="Antes desta data e hora"),
    status_filtro: StatusAgendamento | None = Query(None, alias="status"),
    ordem: Literal["asc", "desc"] = Query("asc", description="asc: mais cedo primeiro; desc: mais recente primeiro"),
    paginacao: Paginacao = Depends(),
    usuario: Usuario = Depends(exigir_tipo(TipoUsuario.medico, TipoUsuario.colaborador, TipoUsuario.paciente)),
    sessao: Session = Depends(obter_sessao),
):
    """Médico e colaborador veem a agenda inteira; o paciente, só as próprias consultas."""
    consulta = servico.consulta_agendamentos(usuario, inicio, fim, status_filtro, ordem)
    return paginar(sessao, consulta, paginacao)


@router.post("", response_model=AgendamentoSaida, status_code=status.HTTP_201_CREATED)
def agendar_consulta(
    dados: AgendamentoEntrada,
    usuario: Usuario = Depends(exigir_equipe),
    sessao: Session = Depends(obter_sessao),
) -> Agendamento:
    return servico.agendar(sessao, dados, usuario)


@router.patch("/{agendamento_id}", response_model=AgendamentoSaida)
def remarcar_consulta(
    agendamento_id: int,
    dados: AgendamentoAtualizacao,
    _: Usuario = Depends(exigir_equipe),
    sessao: Session = Depends(obter_sessao),
) -> Agendamento:
    """Muda a data e hora (remarcação) ou a observação de uma consulta ainda agendada."""
    return servico.remarcar(sessao, agendamento_id, dados)


@router.patch("/{agendamento_id}/status", response_model=AgendamentoSaida)
def alterar_status(
    agendamento_id: int,
    dados: StatusAgendamentoEntrada,
    _: Usuario = Depends(exigir_equipe),
    sessao: Session = Depends(obter_sessao),
) -> Agendamento:
    """Cancela a consulta a qualquer momento, ou registra, depois do horário, se ela foi realizada ou se o paciente faltou."""
    return servico.alterar_status(sessao, agendamento_id, dados.status)
