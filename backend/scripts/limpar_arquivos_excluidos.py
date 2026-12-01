"""Repete a limpeza dos arquivos que estavam bloqueados durante uma exclusão.

Uso na pasta backend: python -m scripts.limpar_arquivos_excluidos
"""

from app.db.sessao import SessaoLocal
from app.services.exclusao_acompanhamento import limpar_arquivos_excluidos


def main():
    with SessaoLocal() as sessao:
        pendentes = limpar_arquivos_excluidos(sessao)
    print(f"Limpeza concluída. Arquivos ainda pendentes: {pendentes}.")
    if pendentes:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
