"""une cache de texto e fila de exclusao

Migração de merge, sem mudança no banco. As migrações do cache de texto (#71) e da
fila de exclusão (#73) partiram da mesma revisão (8b1d4c2e7a90) e deixaram o Alembic
com duas "cabeças"; esta junta as duas para que `alembic upgrade head` volte a funcionar.

Revision ID: a4803c4c850a
Revises: b3f8c2a91d47, b32d90c46e81
Create Date: 2026-12-01 20:48:37.339838

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a4803c4c850a'
down_revision: Union[str, Sequence[str], None] = ('b3f8c2a91d47', 'b32d90c46e81')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Aplica a migração."""
    pass


def downgrade() -> None:
    """Desfaz a migração."""
    pass
