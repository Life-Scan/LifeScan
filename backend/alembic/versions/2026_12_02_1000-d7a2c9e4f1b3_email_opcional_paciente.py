"""email opcional para paciente sem acesso ao sistema

Revision ID: d7a2c9e4f1b3
Revises: c4e8a1b2d3f4
Create Date: 2026-12-02 10:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "d7a2c9e4f1b3"
down_revision: Union[str, None] = "c4e8a1b2d3f4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # O índice único continua: MySQL e SQLite aceitam vários NULL num índice único
    with op.batch_alter_table("usuarios") as tabela:
        tabela.alter_column("email", existing_type=sa.String(length=255), nullable=True)


def downgrade() -> None:
    sem_email = op.get_bind().execute(sa.text("SELECT COUNT(*) FROM usuarios WHERE email IS NULL")).scalar()
    if sem_email:
        raise RuntimeError(
            f"{sem_email} conta(s) sem email. Cadastre um email para elas antes de desfazer esta migração."
        )
    with op.batch_alter_table("usuarios") as tabela:
        tabela.alter_column("email", existing_type=sa.String(length=255), nullable=False)
