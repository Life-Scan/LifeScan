from typing import Annotated

from pydantic import BaseModel, StringConstraints

from app.models.acompanhamento import PassoAcompanhamento, StatusAcompanhamento
from app.schemas.base import DataHoraUTC, SchemaSaida
from app.schemas.usuario import UsuarioResumo

Titulo = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=150)]


class AcompanhamentoEntrada(BaseModel):
    paciente_id: int
    titulo: Titulo
    descricao: str | None = None


class AcompanhamentoEdicao(BaseModel):
    titulo: Titulo
    descricao: Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)] | None = None


class PassoEntrada(BaseModel):
    passo_atual: PassoAcompanhamento


class StatusEntrada(BaseModel):
    status: StatusAcompanhamento


class AcompanhamentoSaida(SchemaSaida):
    id: int
    titulo: str
    descricao: str | None
    passo_atual: PassoAcompanhamento
    status: StatusAcompanhamento
    criado_em: DataHoraUTC
    atualizado_em: DataHoraUTC
    medico: UsuarioResumo
    paciente: UsuarioResumo


TituloEtapa = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]


class EtapaEntrada(BaseModel):
    titulo: TituloEtapa


class EtapaEdicao(BaseModel):
    titulo: TituloEtapa | None = None
    atual: bool | None = None


class EtapaSaida(SchemaSaida):
    id: int
    acompanhamento_id: int
    titulo: str
    ordem: int
    concluida: bool
    atual: bool
