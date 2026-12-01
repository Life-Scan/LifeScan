"""cache criptografado do texto extraído dos documentos

Revision ID: b3f8c2a91d47
Revises: 8b1d4c2e7a90
Create Date: 2026-11-30 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'b3f8c2a91d47'
down_revision: Union[str, Sequence[str], None] = '8b1d4c2e7a90'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_HORA = sa.DateTime().with_variant(mysql.DATETIME(fsp=6), 'mysql')
# O cache é JSON cifrado; o token Fernet cresce ~33% e pode passar dos 64 KB do TEXT.
_TEXTO = sa.Text().with_variant(mysql.MEDIUMTEXT(), 'mysql')


def upgrade() -> None:
    """Guarda a extração de texto (JSON cifrado pela aplicação) para a busca."""
    op.add_column('documentos', sa.Column('extracao_texto', _TEXTO, nullable=True))
    op.add_column('documentos', sa.Column('extracao_texto_em', _HORA, nullable=True))


def downgrade() -> None:
    """Remove o cache; o texto continua disponível sob demanda pelo arquivo."""
    op.drop_column('documentos', 'extracao_texto_em')
    op.drop_column('documentos', 'extracao_texto')
