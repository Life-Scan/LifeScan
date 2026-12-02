"""adiciona motivo_cancelamento em recebimentos

Revision ID: a9c4e2f1b8d3
Revises: f3b8d1e6a2c7
Create Date: 2026-12-02 16:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op


# revision identifiers, used by Alembic.
revision: str = "a9c4e2f1b8d3"
down_revision: Union[str, Sequence[str], None] = "f3b8d1e6a2c7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Adiciona coluna opcional de motivo no cancelamento do recebimento."""
    with op.batch_alter_table("recebimentos") as tabela:
        tabela.add_column(sa.Column("motivo_cancelamento", sa.String(length=255), nullable=True))


def downgrade() -> None:
    """Remove a coluna de motivo do cancelamento."""
    with op.batch_alter_table("recebimentos") as tabela:
        tabela.drop_column("motivo_cancelamento")
