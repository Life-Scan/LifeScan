"""Busca no texto dos documentos e cache criptografado da extração.

A busca é feita em Python porque o texto é cifrado em repouso (LGPD, art. 46):
o banco guarda um token Fernet, e o ``LIKE`` do SQL não enxerga o conteúdo.
O cache evita rodar o OCR de novo a cada busca; ele é gravado na primeira
leitura do documento (pela rota de texto ou pela própria busca).
"""

from __future__ import annotations

import json
import logging
import unicodedata
from dataclasses import asdict

from app.db.base import agora_utc
from app.models.documento import Documento
from app.services.armazenamento import caminho_do_arquivo, extrair_extensao
from app.services.extracao_texto import (
    VERSAO_EXTRACAO,
    ErroArquivoInvalido,
    ErroComponenteIndisponivel,
    ErroFormatoNaoSuportado,
    ResultadoExtracao,
    extrair_texto,
)

logger = logging.getLogger(__name__)

# Tamanho máximo do trecho devolvido junto do resultado da busca.
LIMITE_TRECHO = 160


def normalizar(texto: str) -> str:
    """Minúsculas e sem acentos, para a busca tolerar a forma como o usuário digita."""
    decomposto = unicodedata.normalize("NFKD", texto)
    return "".join(caractere for caractere in decomposto if not unicodedata.combining(caractere)).casefold()


def termos_de_busca(consulta: str) -> list[str]:
    """Quebra a consulta em termos normalizados; todos precisam aparecer no documento."""
    return [termo for termo in normalizar(consulta).split() if termo]


def _ler_cache(documento: Documento) -> ResultadoExtracao | None:
    if not documento.extracao_texto or documento.extracao_texto_em is None:
        return None
    try:
        dados = json.loads(documento.extracao_texto)
        if not isinstance(dados, dict):
            raise ValueError("Cache de extração não é um objeto.")
        # Cache gravado por uma versão antiga do extrator é lido de novo.
        if dados.pop("versao", 1) != VERSAO_EXTRACAO:
            return None
        return ResultadoExtracao(**dados)
    except (TypeError, ValueError, json.JSONDecodeError):
        logger.warning(
            "Cache de extração inválido no documento %s; extraindo de novo.", documento.id
        )
        return None


def _gravar_cache(documento: Documento, resultado: ResultadoExtracao) -> None:
    dados = asdict(resultado)
    dados["versao"] = VERSAO_EXTRACAO
    documento.extracao_texto = json.dumps(dados, ensure_ascii=False)
    documento.extracao_texto_em = agora_utc()


def obter_extracao(documento: Documento) -> ResultadoExtracao:
    """Devolve a extração do documento, usando o cache e gravando-o quando preciso.

    Não faz commit: quem chama decide quando persistir. Levanta as mesmas
    exceções de ``extrair_texto`` quando o arquivo não pode ser lido.
    """
    cache = _ler_cache(documento)
    if cache is not None:
        return cache

    conteudo = caminho_do_arquivo(documento.arquivo).read_bytes()
    resultado = extrair_texto(conteudo, extrair_extensao(documento.arquivo.nome_original))
    _gravar_cache(documento, resultado)
    return resultado


def texto_para_busca(documento: Documento) -> str:
    """Texto do documento para a busca; falhas de extração não interrompem a lista."""
    try:
        return obter_extracao(documento).texto
    except (ErroFormatoNaoSuportado, ErroArquivoInvalido, FileNotFoundError):
        return ""
    except ErroComponenteIndisponivel:
        logger.warning(
            "Componente de OCR indisponível; a busca segue com o título e os formatos nativos."
        )
        return ""


def _resumir(texto: str) -> str:
    texto = " ".join(texto.split())
    if len(texto) <= LIMITE_TRECHO:
        return texto
    return texto[: LIMITE_TRECHO - 1].rstrip() + "…"


def _trecho_da_linha(linha: str, termos: list[str]) -> str | None:
    normalizada = normalizar(linha)
    if all(termo in normalizada for termo in termos):
        return _resumir(linha)
    return None


def buscar_em_documento(documento: Documento, termos: list[str]) -> str | None:
    """Devolve o trecho que contém todos os termos, ou ``None`` se não casar."""
    trecho = _trecho_da_linha(documento.titulo, termos)
    if trecho is not None:
        return trecho

    texto = texto_para_busca(documento)
    for linha in texto.splitlines():
        trecho = _trecho_da_linha(linha, termos)
        if trecho is not None:
            return trecho

    # Termos espalhados por linhas diferentes: devolve o começo do texto.
    if texto and all(termo in normalizar(texto) for termo in termos):
        return _resumir(texto)
    return None
