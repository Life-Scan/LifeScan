"""une financeiro e email opcional

Migração de merge, sem mudança no banco. As migrações do financeiro (#86) e do email
opcional do paciente (#87) partiram da mesma revisão (c4e8a1b2d3f4) e deixaram o Alembic
com duas "cabeças"; esta junta as duas para que `alembic upgrade head` volte a funcionar.

Revision ID: f3b8d1e6a2c7
Revises: e5f1a7c2b9d4, d7a2c9e4f1b3
Create Date: 2026-12-02 15:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f3b8d1e6a2c7'
down_revision: Union[str, Sequence[str], None] = ('e5f1a7c2b9d4', 'd7a2c9e4f1b3')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Aplica a migração."""
    pass


def downgrade() -> None:
    """Desfaz a migração."""
    pass
