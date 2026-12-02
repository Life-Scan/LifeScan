"""etapas personalizadas do acompanhamento

Revision ID: c4e8a1b2d3f4
Revises: a4803c4c850a
Create Date: 2026-12-01 16:30:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "c4e8a1b2d3f4"
down_revision: Union[str, None] = "a4803c4c850a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "etapas_acompanhamento",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("acompanhamento_id", sa.Integer(), nullable=False),
        sa.Column("titulo", sa.String(length=80), nullable=False),
        sa.Column("ordem", sa.Integer(), nullable=False),
        sa.Column("concluida", sa.Boolean(), nullable=False),
        sa.Column("atual", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["acompanhamento_id"], ["acompanhamentos.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_etapas_acompanhamento_acompanhamento_id"), "etapas_acompanhamento", ["acompanhamento_id"], unique=False)


def downgrade() -> None:
    # Sem drop_index antes: no MySQL o índice sustenta a chave estrangeira e não pode sair sozinho
    # (erro 1553). Apagar a tabela já remove os índices dela.
    op.drop_table("etapas_acompanhamento")
