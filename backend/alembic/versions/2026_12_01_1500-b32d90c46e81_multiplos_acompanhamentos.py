"""Permite vários acompanhamentos por paciente, preservando os existentes.

Revision ID: b32d90c46e81
Revises: f0d9a31b2c64
"""

from alembic import op
import sqlalchemy as sa

revision = "b32d90c46e81"
down_revision = "f0d9a31b2c64"
branch_labels = None
depends_on = None


def upgrade():
    # MySQL precisa de um índice de suporte para manter a FK ao remover o UNIQUE.
    op.create_index("ix_acompanhamentos_paciente_id", "acompanhamentos", ["paciente_id"])
    conexao = op.get_bind()
    if conexao.dialect.name == "mysql":
        for indice in sa.inspect(conexao).get_indexes("acompanhamentos"):
            if indice["unique"] and indice["column_names"] == ["paciente_id"]:
                op.drop_index(indice["name"], table_name="acompanhamentos")
    else:
        with op.batch_alter_table("acompanhamentos", naming_convention={"uq": "uq_%(table_name)s_%(column_0_name)s"}) as batch:
            for restricao in sa.inspect(conexao).get_unique_constraints("acompanhamentos"):
                if restricao["column_names"] == ["paciente_id"]:
                    batch.drop_constraint(restricao["name"] or "uq_acompanhamentos_paciente_id", type_="unique")


def downgrade():
    duplicado = op.get_bind().scalar(sa.text(
        "SELECT paciente_id FROM acompanhamentos GROUP BY paciente_id HAVING COUNT(*) > 1 LIMIT 1"
    ))
    if duplicado is not None:
        raise RuntimeError("Existem pacientes com vários acompanhamentos; a reversão não pode descartar dados.")
    with op.batch_alter_table("acompanhamentos") as batch:
        batch.create_unique_constraint("uq_acompanhamentos_paciente_id", ["paciente_id"])
    op.drop_index("ix_acompanhamentos_paciente_id", table_name="acompanhamentos")
