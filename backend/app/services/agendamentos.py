"""Regras da agenda de consultas: quem pode ser agendado, conflito de horário e mudanças de status."""

from datetime import datetime, timedelta
from typing import Literal

from fastapi import HTTPException, status
from sqlalchemy import Select, exists, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import obter_configuracoes
from app.db.base import agora_utc
from app.models.acompanhamento import Acompanhamento, StatusAcompanhamento
from app.models.agendamento import Agendamento, StatusAgendamento
from app.models.consulta import Consulta
from app.models.usuario import TipoUsuario, Usuario
from app.views.agendamento import AgendamentoAtualizacao, AgendamentoEntrada

AGENDAMENTO_NAO_ENCONTRADO = "Agendamento não encontrado."


def _com_relacoes(consulta: Select) -> Select:
    return consulta.options(
        selectinload(Agendamento.acompanhamento).selectinload(Acompanhamento.paciente),
        selectinload(Agendamento.criado_por),
    )


def _ja_teve_primeira_consulta():
    """O acompanhamento tem ao menos uma consulta registrada pelo médico."""
    return exists().where(Consulta.acompanhamento_id == Acompanhamento.id)


def _garantir_acompanhamento_ativo(acompanhamento: Acompanhamento) -> None:
    if acompanhamento.encerrado:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "O acompanhamento deste paciente está encerrado. Reabra-o para agendar consultas.",
        )


def _acompanhamento_para_agendar(sessao: Session, paciente_id: int, acompanhamento_id: int | None = None) -> Acompanhamento:
    """Acompanhamento do paciente, desde que ele possa ter consultas agendadas."""
    paciente = sessao.get(Usuario, paciente_id)
    if paciente is None or paciente.tipo_usuario != TipoUsuario.paciente:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paciente não encontrado.")
    if not paciente.ativo:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A conta deste paciente está desativada.")
    consulta = select(Acompanhamento).where(Acompanhamento.paciente_id == paciente_id)
    if acompanhamento_id is not None:
        consulta = consulta.where(Acompanhamento.id == acompanhamento_id)
    else:
        elegiveis = sessao.scalars(consulta.where(
            Acompanhamento.status == StatusAcompanhamento.ativo, _ja_teve_primeira_consulta(),
        )).all()
        if len(elegiveis) > 1:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Selecione o acompanhamento para agendar esta consulta.")
        if elegiveis:
            return elegiveis[0]
    acompanhamento = sessao.scalar(consulta.order_by(Acompanhamento.id.desc()))
    if acompanhamento is None or sessao.scalar(
        select(Consulta.id).where(Consulta.acompanhamento_id == acompanhamento.id).limit(1)
    ) is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Este paciente ainda não passou pela primeira consulta com o médico.",
        )
    _garantir_acompanhamento_ativo(acompanhamento)
    return acompanhamento


def _descrever_minutos(minutos: int) -> str:
    """30 -> "30 minutos"; 60 -> "1 hora"; 90 -> "1 hora e 30 minutos"."""
    horas, resto = divmod(minutos, 60)
    partes = []
    if horas:
        partes.append(f"{horas} hora{'s' if horas > 1 else ''}")
    if resto or not horas:
        partes.append(f"{resto} minuto{'s' if resto != 1 else ''}")
    return " e ".join(partes)


def _validar_horario(sessao: Session, data_hora: datetime, ignorar_id: int | None = None) -> None:
    """O horário precisa ser futuro e ficar a pelo menos o intervalo mínimo das outras consultas agendadas.

    Só consultas ainda agendadas ocupam horário: uma realizada, com falta ou cancelada libera na hora
    qualquer horário futuro (ex.: consulta das 14h marcada como realizada às 14h10 libera as 14h15).
    """
    if data_hora <= agora_utc():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Escolha uma data e hora futuras.")
    minutos = obter_configuracoes().minutos_entre_agendamentos
    intervalo = timedelta(minutes=minutos)
    consulta = select(Agendamento.id).where(
        Agendamento.status == StatusAgendamento.agendada,
        # Estritamente dentro do intervalo: exatamente no limite é aceito
        Agendamento.data_hora > data_hora - intervalo,
        Agendamento.data_hora < data_hora + intervalo,
    )
    if ignorar_id is not None:
        consulta = consulta.where(Agendamento.id != ignorar_id)
    if sessao.scalar(consulta.limit(1)) is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Já existe uma consulta agendada a menos de {_descrever_minutos(minutos)} deste horário. Escolha outro horário.",
        )


def _garantir_agendada(agendamento: Agendamento) -> None:
    if agendamento.status != StatusAgendamento.agendada:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta consulta não está mais agendada.")


def obter_agendamento(sessao: Session, agendamento_id: int) -> Agendamento:
    agendamento = sessao.scalar(_com_relacoes(select(Agendamento).where(Agendamento.id == agendamento_id)))
    if agendamento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, AGENDAMENTO_NAO_ENCONTRADO)
    return agendamento


def consulta_pacientes_agendaveis(busca: str | None) -> Select:
    """Pacientes ativos, com acompanhamento ativo e que já passaram pela primeira consulta."""
    consulta = (
        select(Usuario).distinct()
        .join(Acompanhamento, Acompanhamento.paciente_id == Usuario.id)
        .where(
            Usuario.tipo_usuario == TipoUsuario.paciente,
            Usuario.ativo.is_(True),
            Acompanhamento.status == StatusAcompanhamento.ativo,
            _ja_teve_primeira_consulta(),
        )
    )
    termo = busca.strip() if busca else ""
    if termo:
        consulta = consulta.where(or_(
            Usuario.nome.icontains(termo, autoescape=True),
            Usuario.email.icontains(termo, autoescape=True),
        ))
    return consulta.order_by(Usuario.nome, Usuario.id)


def listar_acompanhamentos_agendaveis(sessao: Session, paciente_id: int) -> list[Acompanhamento]:
    return list(sessao.scalars(select(Acompanhamento).join(Usuario, Usuario.id == Acompanhamento.paciente_id).where(
        Acompanhamento.paciente_id == paciente_id,
        Acompanhamento.status == StatusAcompanhamento.ativo,
        Usuario.ativo.is_(True), _ja_teve_primeira_consulta(),
    ).order_by(Acompanhamento.titulo, Acompanhamento.id)).all())


def consulta_agendamentos(
    usuario: Usuario,
    inicio: datetime | None,
    fim: datetime | None,
    status_filtro: StatusAgendamento | None,
    ordem: Literal["asc", "desc"],
) -> Select:
    """Médico e colaborador veem a agenda inteira; o paciente, só as próprias consultas."""
    consulta = _com_relacoes(select(Agendamento))
    if usuario.tipo_usuario == TipoUsuario.paciente:
        consulta = consulta.join(Acompanhamento, Acompanhamento.id == Agendamento.acompanhamento_id).where(
            Acompanhamento.paciente_id == usuario.id
        )
    if inicio is not None:
        consulta = consulta.where(Agendamento.data_hora >= inicio)
    if fim is not None:
        consulta = consulta.where(Agendamento.data_hora < fim)
    if status_filtro is not None:
        consulta = consulta.where(Agendamento.status == status_filtro)
    if ordem == "desc":
        return consulta.order_by(Agendamento.data_hora.desc(), Agendamento.id.desc())
    return consulta.order_by(Agendamento.data_hora, Agendamento.id)


def validar_agendamento(sessao: Session, dados: AgendamentoEntrada) -> Acompanhamento:
    """Confere se o agendamento passaria, sem gravar. Devolve o acompanhamento que receberia a consulta."""
    acompanhamento = _acompanhamento_para_agendar(sessao, dados.paciente_id, dados.acompanhamento_id)
    _validar_horario(sessao, dados.data_hora)
    return acompanhamento


def validar_remarcacao(sessao: Session, agendamento_id: int, data_hora: datetime) -> Agendamento:
    """Confere se a remarcação passaria, sem gravar."""
    agendamento = obter_agendamento(sessao, agendamento_id)
    _garantir_agendada(agendamento)
    if data_hora != agendamento.data_hora:
        _garantir_acompanhamento_ativo(agendamento.acompanhamento)
        _validar_horario(sessao, data_hora, ignorar_id=agendamento.id)
    return agendamento


def validar_cancelamento(sessao: Session, agendamento_id: int) -> Agendamento:
    """Confere se a consulta ainda pode ser cancelada, sem gravar."""
    agendamento = obter_agendamento(sessao, agendamento_id)
    _garantir_agendada(agendamento)
    return agendamento


def agendar(sessao: Session, dados: AgendamentoEntrada, criado_por: Usuario) -> Agendamento:
    acompanhamento = validar_agendamento(sessao, dados)
    agendamento = Agendamento(
        acompanhamento_id=acompanhamento.id,
        data_hora=dados.data_hora,
        observacao=dados.observacao or None,
        criado_por_id=criado_por.id,
    )
    sessao.add(agendamento)
    sessao.commit()
    return obter_agendamento(sessao, agendamento.id)


def remarcar(sessao: Session, agendamento_id: int, dados: AgendamentoAtualizacao) -> Agendamento:
    """Muda a data e hora (remarcação) ou a observação de uma consulta ainda agendada."""
    agendamento = obter_agendamento(sessao, agendamento_id)
    _garantir_agendada(agendamento)
    if dados.data_hora is not None and dados.data_hora != agendamento.data_hora:
        _garantir_acompanhamento_ativo(agendamento.acompanhamento)
        _validar_horario(sessao, dados.data_hora, ignorar_id=agendamento.id)
        agendamento.data_hora = dados.data_hora
    if "observacao" in dados.model_fields_set:
        agendamento.observacao = dados.observacao or None
    sessao.commit()
    return obter_agendamento(sessao, agendamento.id)


def alterar_status(sessao: Session, agendamento_id: int, novo_status: StatusAgendamento) -> Agendamento:
    """Cancela a consulta a qualquer momento, ou registra, depois do horário, se ela foi realizada ou se o paciente faltou."""
    agendamento = obter_agendamento(sessao, agendamento_id)
    _garantir_agendada(agendamento)
    if novo_status == StatusAgendamento.agendada:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A consulta já está agendada.")
    if novo_status in (StatusAgendamento.realizada, StatusAgendamento.faltou) and agendamento.data_hora > agora_utc():
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Só é possível marcar a consulta como realizada ou falta depois do horário dela.",
        )
    agendamento.status = novo_status
    sessao.commit()
    return obter_agendamento(sessao, agendamento.id)
