"""etapas personalizadas do acompanhamento

Revision ID: c4e8a1b2d3f4
Revises: b32d90c46e81
Create Date: 2026-12-01 16:30:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "c4e8a1b2d3f4"
down_revision: Union[str, None] = "b32d90c46e81"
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
    op.drop_index(op.f("ix_etapas_acompanhamento_acompanhamento_id"), table_name="etapas_acompanhamento")
    op.drop_table("etapas_acompanhamento")
