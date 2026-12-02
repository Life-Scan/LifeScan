"""Testes da extração de texto dos documentos (texto nativo e OCR local)."""

from io import BytesIO
from pathlib import Path

import pymupdf
import pytest
from docx import Document as DocumentoWord
from PIL import Image, ImageDraw, ImageFont

from app.services.extracao_texto import (
    MAX_CARACTERES,
    MAX_PAGINAS,
    ErroArquivoInvalido,
    ErroFormatoNaoSuportado,
    extrair_texto,
)
from tests.conftest import enviar_documento


def _fonte(tamanho: int):
    candidatos = [
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for caminho in candidatos:
        if Path(caminho).exists():
            return ImageFont.truetype(caminho, tamanho)
    pytest.skip("Nenhuma fonte TrueType disponível para gerar a imagem do teste de OCR.")


def _imagem_com_texto(texto: str = "Exame de sangue", largura: int = 600, altura: int = 160) -> bytes:
    imagem = Image.new("RGB", (largura, altura), "white")
    desenho = ImageDraw.Draw(imagem)
    desenho.text((30, 50), texto, fill="black", font=_fonte(40))
    buffer = BytesIO()
    imagem.save(buffer, format="PNG")
    return buffer.getvalue()


def _pdf_nativo(linhas: list[str]) -> bytes:
    documento = pymupdf.open()
    for linha in linhas:
        pagina = documento.new_page()
        pagina.insert_textbox(pymupdf.Rect(72, 72, 520, 140), linha, fontsize=12)
    dados = documento.tobytes()
    documento.close()
    return dados


def _pdf_com_tabela() -> bytes:
    """PDF nativo com duas linhas de tabela, cada célula num bloco próprio."""
    documento = pymupdf.open()
    pagina = documento.new_page()
    linhas = (
        (100, ("Exame", "Resultado", "Unidade", "Referência")),
        (130, ("Glicose (jejum)", "112", "7mp/6dl", "70 a 99")),
    )
    for y, celulas in linhas:
        for x, texto in zip((72, 200, 330, 450), celulas):
            pagina.insert_text((x, y), texto, fontsize=10)
    dados = documento.tobytes()
    documento.close()
    return dados


def _pdf_escaneado(texto: str = "Laudo escaneado") -> bytes:
    imagem = _imagem_com_texto(texto)
    documento = pymupdf.open()
    pagina = documento.new_page(width=300, height=80)
    pagina.insert_image(pymupdf.Rect(0, 0, 300, 80), stream=imagem)
    dados = documento.tobytes()
    documento.close()
    return dados


def _docx_com_tabela() -> bytes:
    documento = DocumentoWord()
    documento.add_paragraph("Plano alimentar")
    tabela = documento.add_table(rows=1, cols=2)
    tabela.cell(0, 0).text = "Café da manhã"
    tabela.cell(0, 1).text = "Frutas"
    buffer = BytesIO()
    documento.save(buffer)
    return buffer.getvalue()


def test_txt_utf8():
    resultado = extrair_texto("Hemoglobina: 13,8 g/dL\nPaciente: José".encode("utf-8"), "txt")
    assert resultado.metodo == "nativo"
    assert resultado.paginas == 1
    assert resultado.confianca_media is None
    assert "José" in resultado.texto
    assert resultado.aviso is None


def test_txt_cp1252():
    resultado = extrair_texto("Observação: coração saudável".encode("cp1252"), "txt")
    assert "Observação: coração saudável" in resultado.texto


def test_txt_com_byte_nulo_e_recusado():
    with pytest.raises(ErroArquivoInvalido):
        extrair_texto(b"texto\x00binario", "txt")


def test_txt_vazio_gera_aviso():
    resultado = extrair_texto("   \n\n".encode("utf-8"), "txt")
    assert resultado.texto == ""
    assert resultado.aviso == "Nenhum texto foi encontrado no documento."


def test_texto_longo_e_limitado():
    resultado = extrair_texto(("a" * (MAX_CARACTERES + 10)).encode("utf-8"), "txt")
    assert len(resultado.texto) == MAX_CARACTERES
    assert "limitado" in resultado.aviso


def test_docx_le_paragrafos_e_tabela():
    resultado = extrair_texto(_docx_com_tabela(), "docx")
    assert resultado.metodo == "nativo"
    assert "Plano alimentar" in resultado.texto
    assert "Café da manhã | Frutas" in resultado.texto


def test_pdf_com_texto_nativo_nao_usa_ocr():
    resultado = extrair_texto(
        _pdf_nativo(["Laudo de exames com texto nativo, sem precisar de OCR"]), "pdf"
    )
    assert resultado.metodo == "nativo"
    assert resultado.paginas == 1
    assert resultado.confianca_media is None
    assert "texto nativo" in resultado.texto


def test_pdf_nativo_junta_as_celulas_da_mesma_linha():
    resultado = extrair_texto(_pdf_com_tabela(), "pdf")
    assert "Exame | Resultado | Unidade | Referência" in resultado.texto
    assert "Glicose (jejum) | 112 | 7mp/6dl | 70 a 99" in resultado.texto


def test_pdf_limita_o_numero_de_paginas():
    resultado = extrair_texto(
        _pdf_nativo(
            [
                f"Pagina {indice} com texto nativo suficiente para nao usar OCR"
                for indice in range(MAX_PAGINAS + 1)
            ]
        ),
        "pdf",
    )
    assert resultado.paginas == MAX_PAGINAS
    assert f"foram lidas as primeiras {MAX_PAGINAS}" in resultado.aviso


def test_pdf_invalido_e_recusado():
    with pytest.raises(ErroArquivoInvalido):
        extrair_texto(b"%PDF-1.4 conteudo de teste", "pdf")


@pytest.mark.parametrize("extensao", ["dcm", "xlsx", ""])
def test_formatos_sem_extracao_sao_recusados(extensao):
    with pytest.raises(ErroFormatoNaoSuportado):
        extrair_texto(b"conteudo", extensao)


def test_ocr_de_imagem():
    pytest.importorskip("rapidocr")
    resultado = extrair_texto(_imagem_com_texto("Exame de sangue"), "png")
    assert resultado.metodo == "ocr"
    assert resultado.confianca_media is not None
    assert 0 <= resultado.confianca_media <= 1
    assert "Exame" in resultado.texto


def test_ocr_junta_as_celulas_da_mesma_linha(monkeypatch):
    """Células da mesma linha da tabela viram uma linha só, com ``|`` entre elas."""
    from types import SimpleNamespace

    from app.services import extracao_texto

    resposta = SimpleNamespace(
        txts=("Glicose (jejum)", "Exame", "112", "Resultado"),
        scores=(0.9, 0.8, 0.7, 0.6),
        # A ordem dos blocos é a de detecção, não a de leitura.
        boxes=[
            [[10, 50], [140, 50], [140, 70], [10, 70]],
            [[10, 10], [80, 10], [80, 30], [10, 30]],
            [[200, 50], [230, 50], [230, 70], [200, 70]],
            [[200, 10], [280, 10], [280, 30], [200, 30]],
        ],
    )
    monkeypatch.setattr(extracao_texto, "_obter_motor", lambda: lambda _imagem: resposta)

    texto, confianca = extracao_texto._reconhecer_texto(None)
    assert texto == "Exame | Resultado\nGlicose (jejum) | 112"
    assert confianca == 0.75


def test_pdf_escaneado_usa_ocr():
    pytest.importorskip("rapidocr")
    resultado = extrair_texto(_pdf_escaneado("Laudo escaneado"), "pdf")
    assert resultado.metodo == "ocr"
    assert resultado.confianca_media is not None
    assert "Laudo" in resultado.texto


def _enviar_txt(
    cliente,
    usuario: dict,
    acompanhamento: dict,
    texto: str = "Hemoglobina: 13,8 g/dL",
    nome: str = "notas.txt",
):
    return enviar_documento(
        cliente,
        usuario,
        acompanhamento,
        nome=nome,
        conteudo=texto.encode("utf-8"),
    )


def test_rota_extrai_texto_de_txt(cliente, paciente, acompanhamento):
    documento = _enviar_txt(cliente, paciente, acompanhamento).json()
    resposta = cliente.get(f"/documents/{documento['id']}/text", headers=paciente["headers"])
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["documento_id"] == documento["id"]
    assert corpo["metodo"] == "nativo"
    assert corpo["paginas"] == 1
    assert corpo["confianca_media"] is None
    assert "Hemoglobina" in corpo["texto"]
    assert corpo["aviso"] is None
    assert corpo["qualidade"] is None


def test_rota_de_imagem_devolve_a_qualidade_da_foto(
    cliente, paciente, acompanhamento, monkeypatch
):
    """A legibilidade é medida na mesma leitura do texto, não no envio."""
    from app.controllers import documentos as rota_documentos
    from app.services.extracao_texto import ResultadoExtracao
    from app.services.qualidade_imagem import ResultadoQualidade

    documento = enviar_documento(
        cliente, paciente, acompanhamento, nome="foto.png", conteudo=b"imagem"
    ).json()

    monkeypatch.setattr(
        rota_documentos,
        "obter_extracao",
        lambda _documento: ResultadoExtracao(
            texto="Hemoglobina", metodo="ocr", paginas=1, confianca_media=0.9, aviso=None
        ),
    )
    monkeypatch.setattr(
        rota_documentos,
        "verificar_qualidade",
        lambda _conteudo: ResultadoQualidade(
            legivel=False,
            classe="borrada",
            motivo="A foto está fora de foco.",
            confianca=0.9,
            indicadores={
                "nitidez": 1.0,
                "brilho": 150.0,
                "contraste": 30.0,
                "resolucao_px": 600,
                "altura_texto_relativa": 0.01,
                "angulo": 0.0,
            },
        ),
    )

    resposta = cliente.get(f"/documents/{documento['id']}/text", headers=paciente["headers"])
    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["texto"] == "Hemoglobina"
    assert corpo["qualidade"]["classe"] == "borrada"
    assert corpo["qualidade"]["legivel"] is False


def test_rota_respeita_permissoes(
    cliente,
    medico,
    paciente,
    outro_paciente,
    parceiro_atribuido,
    colaborador,
    acompanhamento,
):
    documento = _enviar_txt(cliente, paciente, acompanhamento).json()
    url = f"/documents/{documento['id']}/text"

    assert cliente.get(url).status_code == 401
    assert cliente.get(url, headers=medico["headers"]).status_code == 200
    assert cliente.get(url, headers=paciente["headers"]).status_code == 200
    assert cliente.get(url, headers=outro_paciente["headers"]).status_code == 403
    # O parceiro atribuído não lê documentos enviados por outra pessoa
    assert cliente.get(url, headers=parceiro_atribuido["headers"]).status_code == 404
    assert cliente.get(url, headers=colaborador["headers"]).status_code == 403


def test_parceiro_le_o_proprio_documento(cliente, parceiro_atribuido, acompanhamento):
    documento = _enviar_txt(
        cliente, parceiro_atribuido, acompanhamento, "Plano alimentar do nutricionista"
    ).json()
    resposta = cliente.get(
        f"/documents/{documento['id']}/text", headers=parceiro_atribuido["headers"]
    )
    assert resposta.status_code == 200, resposta.text
    assert "Plano alimentar" in resposta.json()["texto"]


def test_parceiro_nao_atribuido_recebe_403(cliente, paciente, parceiro, acompanhamento):
    documento = _enviar_txt(cliente, paciente, acompanhamento).json()
    resposta = cliente.get(
        f"/documents/{documento['id']}/text", headers=parceiro["headers"]
    )
    assert resposta.status_code == 403


def test_rota_recusa_dicom(cliente, paciente, acompanhamento):
    documento = enviar_documento(
        cliente, paciente, acompanhamento, nome="tomografia.dcm", conteudo=b"dicom"
    ).json()
    resposta = cliente.get(f"/documents/{documento['id']}/text", headers=paciente["headers"])
    assert resposta.status_code == 415
    assert "DICOM" in resposta.json()["detail"]


def test_rota_recusa_pdf_invalido(cliente, paciente, acompanhamento):
    documento = enviar_documento(cliente, paciente, acompanhamento).json()
    resposta = cliente.get(f"/documents/{documento['id']}/text", headers=paciente["headers"])
    assert resposta.status_code == 415
    assert "PDF" in resposta.json()["detail"]


def test_rota_documento_inexistente(cliente, paciente):
    resposta = cliente.get("/documents/999/text", headers=paciente["headers"])
    assert resposta.status_code == 404
