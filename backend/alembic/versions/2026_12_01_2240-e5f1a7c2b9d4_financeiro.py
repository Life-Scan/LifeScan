"""financeiro: tabela de preços e contas a receber

Revision ID: e5f1a7c2b9d4
Revises: c4e8a1b2d3f4
Create Date: 2026-12-01 22:40:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'e5f1a7c2b9d4'
down_revision: Union[str, Sequence[str], None] = 'c4e8a1b2d3f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_HORA = sa.DateTime().with_variant(mysql.DATETIME(fsp=6), 'mysql')


def upgrade() -> None:
    """Cria a tabela de preços do médico e os recebimentos (contas a receber)."""
    op.create_table(
        'procedimentos',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('medico_id', sa.Integer(), nullable=False),
        sa.Column('nome', sa.String(length=120), nullable=False),
        sa.Column('descricao', sa.String(length=255), nullable=True),
        sa.Column('valor', sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column('duracao_minutos', sa.Integer(), nullable=False),
        sa.Column('ativo', sa.Boolean(), nullable=False),
        sa.Column('criado_em', _HORA, nullable=False),
        sa.Column('atualizado_em', _HORA, nullable=False),
        sa.CheckConstraint('valor >= 0', name='ck_procedimentos_valor_nao_negativo'),
        sa.ForeignKeyConstraint(['medico_id'], ['usuarios.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('medico_id', 'nome', name='uq_procedimentos_medico_nome'),
    )
    op.create_index(op.f('ix_procedimentos_medico_id'), 'procedimentos', ['medico_id'], unique=False)

    op.create_table(
        'recebimentos',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('medico_id', sa.Integer(), nullable=False),
        sa.Column('paciente_id', sa.Integer(), nullable=False),
        sa.Column('procedimento_id', sa.Integer(), nullable=False),
        sa.Column('competencia', sa.Date(), nullable=False),
        sa.Column('vencimento', sa.Date(), nullable=False),
        sa.Column('valor', sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column(
            'status',
            sa.Enum('pendente', 'pago', 'cancelado', name='status_recebimento'),
            nullable=False,
        ),
        sa.Column(
            'forma_pagamento',
            sa.Enum('pix', 'cartao', 'dinheiro', 'transferencia', 'boleto', 'outro', name='forma_pagamento'),
            nullable=True,
        ),
        sa.Column('pago_em', sa.Date(), nullable=True),
        sa.Column('observacao', sa.String(length=255), nullable=True),
        sa.Column('criado_por_id', sa.Integer(), nullable=False),
        sa.Column('criado_em', _HORA, nullable=False),
        sa.Column('atualizado_em', _HORA, nullable=False),
        sa.CheckConstraint('valor > 0', name='ck_recebimentos_valor_positivo'),
        sa.ForeignKeyConstraint(['criado_por_id'], ['usuarios.id'], ),
        sa.ForeignKeyConstraint(['medico_id'], ['usuarios.id'], ),
        sa.ForeignKeyConstraint(['paciente_id'], ['usuarios.id'], ),
        sa.ForeignKeyConstraint(['procedimento_id'], ['procedimentos.id'], ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_recebimentos_competencia'), 'recebimentos', ['competencia'], unique=False)
    op.create_index(op.f('ix_recebimentos_medico_id'), 'recebimentos', ['medico_id'], unique=False)
    op.create_index(op.f('ix_recebimentos_paciente_id'), 'recebimentos', ['paciente_id'], unique=False)
    op.create_index(op.f('ix_recebimentos_procedimento_id'), 'recebimentos', ['procedimento_id'], unique=False)
    op.create_index(op.f('ix_recebimentos_vencimento'), 'recebimentos', ['vencimento'], unique=False)


def downgrade() -> None:
    """Desfaz a migração."""
    op.drop_index(op.f('ix_recebimentos_vencimento'), table_name='recebimentos')
    op.drop_index(op.f('ix_recebimentos_procedimento_id'), table_name='recebimentos')
    op.drop_index(op.f('ix_recebimentos_paciente_id'), table_name='recebimentos')
    op.drop_index(op.f('ix_recebimentos_medico_id'), table_name='recebimentos')
    op.drop_index(op.f('ix_recebimentos_competencia'), table_name='recebimentos')
    op.drop_table('recebimentos')
    op.drop_index(op.f('ix_procedimentos_medico_id'), table_name='procedimentos')
    op.drop_table('procedimentos')
