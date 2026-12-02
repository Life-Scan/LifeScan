"""Financeiro do consultório: tabela de preços e contas a receber.

O recorte atual é a receita particular do médico: cada recebimento é um valor
combinado com um paciente, ligado a um procedimento da tabela de preços.
Convênios, despesas e repasses ficam para depois.
"""

import enum
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, Integer, Numeric, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, DataHora, agora_utc, coluna_enum
from app.models.usuario import Usuario


class StatusRecebimento(str, enum.Enum):
    """Situação gravada: o atraso é derivado do vencimento, não uma situação à parte."""

    pendente = "pendente"
    pago = "pago"
    cancelado = "cancelado"


class SituacaoRecebimento(str, enum.Enum):
    """Situação mostrada na tela, com o atraso calculado a partir do vencimento."""

    pendente = "pendente"
    pago = "pago"
    atrasado = "atrasado"
    cancelado = "cancelado"


class FormaPagamento(str, enum.Enum):
    pix = "pix"
    cartao = "cartao"
    dinheiro = "dinheiro"
    transferencia = "transferencia"
    boleto = "boleto"
    outro = "outro"


class Procedimento(Base):
    """Item da tabela de preços do médico.

    O valor pode ser zero para procedimentos de cortesia (ex.: retorno), mas um
    recebimento sempre tem valor maior que zero.
    """

    __tablename__ = "procedimentos"
    __table_args__ = (
        UniqueConstraint("medico_id", "nome", name="uq_procedimentos_medico_nome"),
        CheckConstraint("valor >= 0", name="ck_procedimentos_valor_nao_negativo"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    nome: Mapped[str] = mapped_column(String(120))
    descricao: Mapped[str | None] = mapped_column(String(255))
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0"))
    duracao_minutos: Mapped[int] = mapped_column(Integer, default=30)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    criado_em: Mapped[datetime] = mapped_column(DataHora, default=agora_utc)
    atualizado_em: Mapped[datetime] = mapped_column(DataHora, default=agora_utc, onupdate=agora_utc)

    medico: Mapped[Usuario] = relationship(foreign_keys=[medico_id])
    recebimentos: Mapped[list["Recebimento"]] = relationship(back_populates="procedimento")

    @property
    def usos(self) -> int:
        """Quantos recebimentos já usaram este procedimento."""
        return len(self.recebimentos)


class Recebimento(Base):
    """Valor a receber de um paciente por um procedimento realizado.

    A competência é sempre o primeiro dia do mês de referência. O valor é
    copiado no momento do lançamento: mudar a tabela de preços depois não altera
    o que já foi combinado.
    """

    __tablename__ = "recebimentos"
    __table_args__ = (
        CheckConstraint("valor > 0", name="ck_recebimentos_valor_positivo"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    medico_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    procedimento_id: Mapped[int] = mapped_column(ForeignKey("procedimentos.id"), index=True)
    competencia: Mapped[date] = mapped_column(Date, index=True)
    vencimento: Mapped[date] = mapped_column(Date, index=True)
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    status: Mapped[StatusRecebimento] = mapped_column(
        coluna_enum(StatusRecebimento, "status_recebimento"), default=StatusRecebimento.pendente
    )
    forma_pagamento: Mapped[FormaPagamento | None] = mapped_column(coluna_enum(FormaPagamento, "forma_pagamento"))
    pago_em: Mapped[date | None] = mapped_column(Date)
    observacao: Mapped[str | None] = mapped_column(String(255))
    motivo_cancelamento: Mapped[str | None] = mapped_column(String(255))
    criado_por_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    criado_em: Mapped[datetime] = mapped_column(DataHora, default=agora_utc)
    atualizado_em: Mapped[datetime] = mapped_column(DataHora, default=agora_utc, onupdate=agora_utc)

    # foreign_keys explícito: a tabela aponta três vezes para usuarios
    paciente: Mapped[Usuario] = relationship(foreign_keys=[paciente_id])
    procedimento: Mapped[Procedimento] = relationship(back_populates="recebimentos")
    criado_por: Mapped[Usuario] = relationship(foreign_keys=[criado_por_id])

    @property
    def atrasado(self) -> bool:
        return self.status == StatusRecebimento.pendente and self.vencimento < date.today()

    @property
    def procedimento_nome(self) -> str:
        """Nome do procedimento no momento da leitura (o valor combinado já está em self.valor)."""
        return self.procedimento.nome

    @property
    def situacao(self) -> SituacaoRecebimento:
        if self.atrasado:
            return SituacaoRecebimento.atrasado
        return SituacaoRecebimento(self.status.value)

    @property
    def dias_atraso(self) -> int:
        if not self.atrasado:
            return 0
        return (date.today() - self.vencimento).days
