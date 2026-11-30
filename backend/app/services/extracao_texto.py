"""Extração de texto dos documentos enviados: texto nativo e OCR local.

Amplia o componente de IA do LifeScan (eixo de Computação Visual): além de
avaliar a qualidade da captura, o sistema passa a ler o conteúdo dos
documentos. O OCR roda no próprio backend, com RapidOCR + ONNX Runtime, sem
enviar o arquivo a serviços externos — requisito de LGPD e de funcionamento
offline.

Formatos:

* ``txt`` — decodificado como UTF-8 (com ou sem BOM), com fallback para
  ``cp1252``/``latin-1``;
* ``docx`` — parágrafos e tabelas via ``python-docx``;
* ``pdf`` — texto nativo por página; páginas sem texto são renderizadas e
  passam por OCR (PDF escaneado);
* ``png``, ``jpg``, ``jpeg`` e ``webp`` — OCR;
* ``dcm`` — sem extração de texto (o arquivo continua aceito no upload).
"""

from __future__ import annotations

import io
import logging
import threading
from dataclasses import dataclass
from typing import Literal

from app.services.qualidade_imagem import ErroComponenteIndisponivel

logger = logging.getLogger(__name__)

# Limites de segurança: um PDF enorme não pode prender o worker nem devolver
# um texto gigante na resposta.
MAX_PAGINAS = 20
MAX_CARACTERES = 200_000

# Abaixo disso, a página do PDF é tratada como escaneada (só imagem).
MINIMO_TEXTO_NATIVO = 40

# Resolução usada ao transformar a página do PDF em imagem para o OCR.
DPI_OCR = 200

EXTENSOES_IMAGEM = ("png", "jpg", "jpeg", "webp")

MetodoExtracao = Literal["nativo", "ocr", "misto"]


class ErroFormatoNaoSuportado(ValueError):
    """O formato do arquivo não tem extração de texto."""


class ErroArquivoInvalido(ValueError):
    """O conteúdo não pôde ser lido no formato indicado."""


@dataclass(frozen=True)
class ResultadoExtracao:
    """Texto lido do documento e como ele foi obtido."""

    texto: str
    metodo: MetodoExtracao
    paginas: int
    confianca_media: float | None
    aviso: str | None


# O motor de OCR é carregado uma única vez por processo. A inferência é
# serializada porque o RapidOCR não garante segurança entre threads.
_motor = None
_trava_motor = threading.Lock()
_trava_ocr = threading.Lock()


def _obter_motor():
    """Carrega o RapidOCR na primeira chamada (modelos PP-OCRv6 small, em pt)."""
    global _motor
    if _motor is not None:
        return _motor

    with _trava_motor:
        if _motor is None:
            try:
                from rapidocr import RapidOCR
            except ImportError as erro:
                raise ErroComponenteIndisponivel(
                    "A extração de texto precisa de rapidocr e onnxruntime instalados no backend."
                ) from erro

            try:
                _motor = RapidOCR(
                    params={
                        "Rec.lang_type": "pt",
                        "Det.lang_type": "pt",
                        "Global.log_level": "warning",
                    }
                )
            except Exception as erro:  # noqa: BLE001 - falha de carregamento do modelo
                logger.exception("Falha ao carregar o motor de OCR.")
                raise ErroComponenteIndisponivel(
                    "Não foi possível carregar o motor de OCR."
                ) from erro

    return _motor


def _reconhecer_texto(imagem) -> tuple[str, float | None]:
    """Roda o OCR numa imagem BGR e devolve (texto, confiança média)."""
    motor = _obter_motor()
    with _trava_ocr:
        try:
            resultado = motor(imagem)
        except Exception as erro:  # noqa: BLE001 - falha interna do motor
            logger.exception("Falha ao reconhecer texto na imagem.")
            raise ErroArquivoInvalido("Não foi possível reconhecer o texto da imagem.") from erro

    textos = list(resultado.txts) if resultado.txts is not None else []
    notas = [float(nota) for nota in resultado.scores] if resultado.scores is not None else []
    confianca = round(sum(notas) / len(notas), 3) if notas else None
    return "\n".join(textos), confianca


def _decodificar_imagem(conteudo: bytes):
    try:
        import cv2
        import numpy as np
    except ImportError as erro:  # pragma: no cover - depende do ambiente
        raise ErroComponenteIndisponivel(
            "A extração de texto precisa de opencv-python-headless e numpy instalados no backend."
        ) from erro

    buffer = np.frombuffer(conteudo, dtype=np.uint8)
    imagem = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if imagem is None:
        raise ErroArquivoInvalido("Não foi possível ler a imagem enviada.")
    return imagem


def _renderizar_pagina(pagina, pymupdf):
    """Transforma uma página do PDF numa imagem BGR para o OCR."""
    try:
        import cv2
        import numpy as np
    except ImportError as erro:  # pragma: no cover - depende do ambiente
        raise ErroComponenteIndisponivel(
            "A extração de texto precisa de opencv-python-headless e numpy instalados no backend."
        ) from erro

    try:
        pixmap = pagina.get_pixmap(dpi=DPI_OCR)
    except Exception as erro:  # noqa: BLE001 - PDF corrompido ou página inválida
        raise ErroArquivoInvalido("Não foi possível renderizar uma página do PDF.") from erro

    imagem = np.frombuffer(pixmap.samples, dtype=np.uint8).reshape(
        pixmap.height, pixmap.width, pixmap.n
    )
    if pixmap.n == 4:
        return cv2.cvtColor(imagem, cv2.COLOR_RGBA2BGR)
    if pixmap.n == 1:
        return cv2.cvtColor(imagem, cv2.COLOR_GRAY2BGR)
    return cv2.cvtColor(imagem, cv2.COLOR_RGB2BGR)


def _limpar_texto(texto: str) -> str:
    """Remove espaços à direita e reduz sequências de linhas em branco."""
    linhas = texto.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    limpas: list[str] = []
    vazia_anterior = False
    for linha in linhas:
        linha = linha.rstrip()
        if linha:
            limpas.append(linha)
            vazia_anterior = False
        elif not vazia_anterior:
            limpas.append("")
            vazia_anterior = True
    return "\n".join(limpas).strip()


def _finalizar(
    texto: str,
    metodo: MetodoExtracao,
    paginas: int,
    confianca: float | None,
    avisos: list[str],
) -> ResultadoExtracao:
    texto = _limpar_texto(texto)
    if len(texto) > MAX_CARACTERES:
        texto = texto[:MAX_CARACTERES].rstrip()
        avisos.append(
            f"O texto foi limitado aos primeiros {MAX_CARACTERES:,} caracteres.".replace(",", ".")
        )
    if not texto:
        avisos.append("Nenhum texto foi encontrado no documento.")
    return ResultadoExtracao(
        texto=texto,
        metodo=metodo,
        paginas=paginas,
        confianca_media=confianca,
        aviso=" ".join(avisos) or None,
    )


def _extrair_txt(conteudo: bytes) -> ResultadoExtracao:
    if b"\x00" in conteudo[:1024]:
        raise ErroArquivoInvalido("O arquivo não parece ser um texto.")

    texto = ""
    for codificacao in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            texto = conteudo.decode(codificacao)
            break
        except UnicodeDecodeError:
            continue
    return _finalizar(texto, "nativo", 1, None, [])


def _extrair_docx(conteudo: bytes) -> ResultadoExtracao:
    try:
        from docx import Document as DocumentoWord
        from docx.table import Table
        from docx.text.paragraph import Paragraph
    except ImportError as erro:  # pragma: no cover - depende do ambiente
        raise ErroComponenteIndisponivel(
            "A extração de DOCX precisa de python-docx instalado no backend."
        ) from erro

    try:
        documento = DocumentoWord(io.BytesIO(conteudo))
    except Exception as erro:  # noqa: BLE001 - arquivo corrompido ou que não é DOCX
        raise ErroArquivoInvalido("Não foi possível ler o DOCX enviado.") from erro

    partes: list[str] = []
    # Percorre o corpo na ordem original, intercalando parágrafos e tabelas.
    for elemento in documento.element.body.iterchildren():
        if elemento.tag.endswith("}p"):
            texto = Paragraph(elemento, documento).text.strip()
            if texto:
                partes.append(texto)
        elif elemento.tag.endswith("}tbl"):
            tabela = Table(elemento, documento)
            for linha in tabela.rows:
                celulas = [celula.text.strip() for celula in linha.cells]
                if any(celulas):
                    partes.append(" | ".join(celulas))

    return _finalizar("\n".join(partes), "nativo", 1, None, [])


def _extrair_pdf(conteudo: bytes) -> ResultadoExtracao:
    try:
        import pymupdf
    except ImportError as erro:  # pragma: no cover - depende do ambiente
        raise ErroComponenteIndisponivel(
            "A extração de PDF precisa de pymupdf instalado no backend."
        ) from erro

    try:
        documento = pymupdf.open(stream=conteudo, filetype="pdf")
    except Exception as erro:  # noqa: BLE001 - arquivo corrompido ou que não é PDF
        raise ErroArquivoInvalido("Não foi possível ler o PDF enviado.") from erro

    try:
        if documento.needs_pass:
            raise ErroArquivoInvalido("O PDF está protegido por senha.")
        if documento.page_count == 0:
            raise ErroArquivoInvalido("O PDF não tem páginas.")

        total = documento.page_count
        paginas = min(total, MAX_PAGINAS)
        partes: list[str] = []
        metodos: set[str] = set()
        confiancas: list[float] = []

        for indice in range(paginas):
            pagina = documento.load_page(indice)
            texto_nativo = pagina.get_text("text").strip()
            if len(texto_nativo) >= MINIMO_TEXTO_NATIVO:
                partes.append(texto_nativo)
                metodos.add("nativo")
                continue

            texto_ocr, confianca = _reconhecer_texto(_renderizar_pagina(pagina, pymupdf))
            partes.append(texto_ocr)
            metodos.add("ocr")
            if confianca is not None:
                confiancas.append(confianca)

        avisos: list[str] = []
        if total > MAX_PAGINAS:
            avisos.append(f"O PDF tem {total} páginas; foram lidas as primeiras {MAX_PAGINAS}.")

        metodo: MetodoExtracao = "misto" if len(metodos) > 1 else next(iter(metodos))
        confianca_media = round(sum(confiancas) / len(confiancas), 3) if confiancas else None
        return _finalizar("\n\n".join(partes), metodo, paginas, confianca_media, avisos)
    finally:
        documento.close()


def _extrair_imagem(conteudo: bytes) -> ResultadoExtracao:
    texto, confianca = _reconhecer_texto(_decodificar_imagem(conteudo))
    return _finalizar(texto, "ocr", 1, confianca, [])


def extrair_texto(conteudo: bytes, extensao: str) -> ResultadoExtracao:
    """Extrai o texto do documento conforme a extensão do arquivo."""
    if not conteudo:
        raise ErroArquivoInvalido("O arquivo está vazio.")

    extensao = extensao.lower().lstrip(".")
    if extensao == "txt":
        return _extrair_txt(conteudo)
    if extensao == "docx":
        return _extrair_docx(conteudo)
    if extensao == "pdf":
        return _extrair_pdf(conteudo)
    if extensao in EXTENSOES_IMAGEM:
        return _extrair_imagem(conteudo)
    if extensao == "dcm":
        raise ErroFormatoNaoSuportado(
            "Arquivos DICOM não têm extração de texto disponível."
        )
    raise ErroFormatoNaoSuportado(f"Formato sem extração de texto: {extensao or 'desconhecido'}.")
