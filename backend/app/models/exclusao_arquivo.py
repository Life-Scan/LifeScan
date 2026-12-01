from datetime import datetime

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, DataHora, agora_utc


class ExclusaoArquivo(Base):
    """Limpeza de disco pendente, gravada na mesma transação da exclusão.

    Não guarda dados clínicos nem depende do acompanhamento já excluído.
    Se o disco falhar, o nome permanece disponível para nova tentativa.
    """

    __tablename__ = "exclusoes_arquivos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome_armazenado: Mapped[str] = mapped_column(String(64), unique=True)
    criado_em: Mapped[datetime] = mapped_column(DataHora, default=agora_utc)
