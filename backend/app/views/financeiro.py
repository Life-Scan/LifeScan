"""Schemas do financeiro: tabela de preços, recebimentos, visão geral e relatórios."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

from app.models.financeiro import FormaPagamento, SituacaoRecebimento, StatusRecebimento
from app.views.base import DataHoraUTC, SchemaSaida
from app.views.usuario import UsuarioResumo

NomeProcedimento = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
Descricao = Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)]
Observacao = Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)]
Valor = Annotated[Decimal, Field(gt=0, le=Decimal("999999.99"), max_digits=10, decimal_places=2)]
ValorProcedimento = Annotated[Decimal, Field(ge=0, le=Decimal("999999.99"), max_digits=10, decimal_places=2)]


class ProcedimentoEntrada(BaseModel):
    nome: NomeProcedimento
    descricao: Descricao | None = None
    valor: ValorProcedimento = Decimal("0")
    duracao_minutos: int = Field(30, ge=5, le=600)


class ProcedimentoAtualizacao(BaseModel):
    nome: NomeProcedimento | None = None
    descricao: Descricao | None = None
    valor: ValorProcedimento | None = None
    duracao_minutos: int | None = Field(None, ge=5, le=600)
    ativo: bool | None = None


class ProcedimentoResumo(SchemaSaida):
    id: int
    nome: str


class ProcedimentoSaida(SchemaSaida):
    id: int
    nome: str
    descricao: str | None
    valor: float
    duracao_minutos: int
    ativo: bool
    usos: int
    criado_em: DataHoraUTC
    atualizado_em: DataHoraUTC


class RecebimentoEntrada(BaseModel):
    paciente_id: int = Field(gt=0)
    procedimento_id: int = Field(gt=0)
    competencia: date
    vencimento: date
    valor: Valor
    status: Literal["pendente", "pago"] = "pendente"
    forma_pagamento: FormaPagamento | None = None
    observacao: Observacao | None = None

    @model_validator(mode="after")
    def normalizar(self) -> "RecebimentoEntrada":
        # A competência é sempre o mês inteiro, representado pelo primeiro dia
        self.competencia = self.competencia.replace(day=1)
        if self.status == "pago" and self.forma_pagamento is None:
            raise ValueError("Informe a forma de pagamento de um recebimento já pago.")
        if self.status == "pendente":
            self.forma_pagamento = None
        return self


class RecebimentoAtualizacao(BaseModel):
    paciente_id: int | None = Field(None, gt=0)
    procedimento_id: int | None = Field(None, gt=0)
    competencia: date | None = None
    vencimento: date | None = None
    valor: Valor | None = None
    observacao: Observacao | None = None

    @model_validator(mode="after")
    def validar_campos(self) -> "RecebimentoAtualizacao":
        obrigatorios = ("paciente_id", "procedimento_id", "competencia", "vencimento", "valor")
        for campo in obrigatorios:
            if campo in self.model_fields_set and getattr(self, campo) is None:
                raise ValueError(f"O campo '{campo}' não pode ser nulo.")
        if self.competencia is not None:
            self.competencia = self.competencia.replace(day=1)
        return self


class CancelamentoEntrada(BaseModel):
    motivo: Observacao | None = None


class PagamentoEntrada(BaseModel):
    forma_pagamento: FormaPagamento
    pago_em: date | None = None


class RecebimentoSaida(SchemaSaida):
    id: int
    paciente: UsuarioResumo
    procedimento: ProcedimentoResumo
    competencia: date
    vencimento: date
    valor: float
    status: StatusRecebimento
    situacao: SituacaoRecebimento
    forma_pagamento: FormaPagamento | None
    pago_em: date | None
    observacao: str | None
    motivo_cancelamento: str | None = None
    criado_em: DataHoraUTC
    atualizado_em: DataHoraUTC


class RecebimentoResumo(SchemaSaida):
    """Item curto das listas da visão geral."""

    id: int
    paciente: UsuarioResumo
    procedimento_nome: str
    vencimento: date
    valor: float
    situacao: SituacaoRecebimento


class PontoSerie(BaseModel):
    competencia: str
    rotulo: str
    valor: float


class FormaResumo(BaseModel):
    forma: FormaPagamento | None
    rotulo: str
    valor: float
    percentual: float


class VisaoFinanceira(BaseModel):
    competencia: str
    atualizado_em: DataHoraUTC
    recebido: float
    a_receber: float
    em_atraso: float
    ticket_medio: float
    # Percentual em relação ao mês anterior; None quando não há base de comparação
    variacao_recebido: float | None
    atrasados: int
    pendentes: int
    serie: list[PontoSerie]
    formas: list[FormaResumo]
    proximos_vencimentos: list[RecebimentoResumo]
    ultimos_recebimentos: list[RecebimentoResumo]


class ReceitaProcedimento(BaseModel):
    procedimento: str
    quantidade: int
    valor: float


class ReceitaPaciente(BaseModel):
    paciente: UsuarioResumo
    quantidade: int
    valor: float


class Inadimplente(BaseModel):
    id: int
    paciente: UsuarioResumo
    procedimento: str
    vencimento: date
    valor: float
    dias: int


class RelatorioFinanceiro(BaseModel):
    inicio: date
    fim: date
    receita_total: float
    receita_anterior: float = 0.0
    variacao_receita: float | None = None
    atendimentos: int
    ticket_medio: float
    inadimplencia: float
    percentual_inadimplencia: float
    por_procedimento: list[ReceitaProcedimento]
    por_paciente: list[ReceitaPaciente] = []
    formas: list[FormaResumo]
    inadimplentes: list[Inadimplente]


class PacienteCobravel(SchemaSaida):
    """Paciente ativo que pode receber um lançamento manual."""

    id: int
    nome: str
    # Nulo para paciente sem acesso ao sistema (cadastrado sem email)
    email: str | None
