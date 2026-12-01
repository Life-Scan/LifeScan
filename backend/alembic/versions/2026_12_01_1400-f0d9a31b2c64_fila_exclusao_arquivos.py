"""Fila persistente para apagar arquivos de acompanhamentos excluídos.

Revision ID: f0d9a31b2c64
Revises: 8b1d4c2e7a90
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision = "f0d9a31b2c64"
down_revision = "8b1d4c2e7a90"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "exclusoes_arquivos",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("nome_armazenado", sa.String(64), nullable=False, unique=True),
        sa.Column("criado_em", sa.DateTime().with_variant(mysql.DATETIME(fsp=6), "mysql"), nullable=False),
    )


def downgrade():
    pendentes = op.get_bind().scalar(sa.text("SELECT COUNT(*) FROM exclusoes_arquivos"))
    if pendentes:
        raise RuntimeError("Conclua a limpeza dos arquivos excluídos antes de desfazer esta migração.")
    op.drop_table("exclusoes_arquivos")
