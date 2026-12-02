"""Testes da busca no texto dos documentos e do cache criptografado da extração."""

import json
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import text as sql_text

from app.models.documento import Documento
from app.services import busca_documentos
from app.services.extracao_texto import VERSAO_EXTRACAO
from tests.conftest import abrir_sessao, criar_conta_ativa


def _enviar(
    cliente,
    usuario: dict,
    acompanhamento: dict,
    titulo: str,
    conteudo: bytes,
    nome: str = "notas.txt",
):
    return cliente.post(
        f"/follow-ups/{acompanhamento['id']}/documents",
        data={"titulo": titulo},
        files={"arquivo": (nome, conteudo)},
        headers=usuario["headers"],
    )


def _buscar(cliente, usuario: dict, acompanhamento: dict, consulta: str, **parametros):
    return cliente.get(
        f"/follow-ups/{acompanhamento['id']}/documents",
        params={"busca": consulta, **parametros},
        headers=usuario["headers"],
    )


def _texto(conteudo: str) -> bytes:
    return conteudo.encode("utf-8")


def _imagem_com_texto(texto: str) -> bytes:
    candidatos = [
        r"C:\Windows\Fonts\arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    fonte = next((ImageFont.truetype(caminho, 40) for caminho in candidatos if Path(caminho).exists()), None)
    if fonte is None:
        pytest.skip("Nenhuma fonte TrueType disponível para gerar a imagem do teste de OCR.")

    imagem = Image.new("RGB", (600, 160), "white")
    ImageDraw.Draw(imagem).text((30, 50), texto, fill="black", font=fonte)
    buffer = BytesIO()
    imagem.save(buffer, format="PNG")
    return buffer.getvalue()


def test_busca_no_texto_ignora_acentos_e_maiusculas(cliente, paciente, acompanhamento):
    _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Hemograma",
        _texto("Paciente: Maria da Conceição\nHemoglobina: 13,8 g/dL"),
    )
    _enviar(cliente, paciente, acompanhamento, "Glicemia", _texto("Glicemia de jejum: 92 mg/dL"))

    resposta = _buscar(cliente, paciente, acompanhamento, "CONCEICAO")
    assert resposta.status_code == 200, resposta.text
    itens = resposta.json()
    assert len(itens) == 1
    assert itens[0]["titulo"] == "Hemograma"
    assert "Conceição" in itens[0]["trecho"]


def test_busca_por_titulo(cliente, paciente, acompanhamento):
    _enviar(cliente, paciente, acompanhamento, "Laudo de tomografia", _texto("Sem texto relevante"))
    _enviar(cliente, paciente, acompanhamento, "Plano alimentar", _texto("Café da manhã"))

    resposta = _buscar(cliente, paciente, acompanhamento, "tomografia")
    assert resposta.status_code == 200, resposta.text
    itens = resposta.json()
    assert len(itens) == 1
    assert itens[0]["trecho"] == "Laudo de tomografia"


def test_busca_exige_todos_os_termos(cliente, paciente, acompanhamento):
    _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Glicemia",
        _texto("Glicemia de jejum: 92 mg/dL"),
    )
    _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Hemograma",
        _texto("Hemoglobina: 13,8 g/dL"),
    )

    assert len(_buscar(cliente, paciente, acompanhamento, "jejum 92").json()) == 1
    assert _buscar(cliente, paciente, acompanhamento, "jejum 13").json() == []


def test_busca_encontra_termos_em_linhas_diferentes(cliente, paciente, acompanhamento):
    _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Laudo",
        _texto("Paciente: Maria da Silva\nHemoglobina: 13,8 g/dL"),
    )

    itens = _buscar(cliente, paciente, acompanhamento, "maria hemoglobina").json()
    assert len(itens) == 1
    assert "Maria da Silva" in itens[0]["trecho"]


def test_busca_sem_resultado_e_consulta_curta(cliente, paciente, acompanhamento):
    _enviar(cliente, paciente, acompanhamento, "Hemograma", _texto("Hemoglobina: 13,8"))

    assert _buscar(cliente, paciente, acompanhamento, "colesterol").json() == []
    assert _buscar(cliente, paciente, acompanhamento, "a").status_code == 422


def test_busca_pagina_resultados(cliente, paciente, acompanhamento):
    for indice in range(3):
        _enviar(
            cliente,
            paciente,
            acompanhamento,
            f"Exame {indice}",
            _texto(f"Resultado do exame numero {indice}"),
        )

    completa = _buscar(cliente, paciente, acompanhamento, "exame").json()
    assert len(completa) == 3

    pagina = _buscar(cliente, paciente, acompanhamento, "exame", pagina=2, tamanho=1).json()
    assert pagina["total"] == 3
    assert pagina["paginas"] == 3
    assert pagina["pagina"] == 2
    assert len(pagina["itens"]) == 1


def test_busca_respeita_o_parceiro(
    cliente, medico, paciente, parceiro_atribuido, acompanhamento
):
    _enviar(cliente, paciente, acompanhamento, "Documento do paciente", _texto("conteudo sigiloso"))
    _enviar(
        cliente,
        parceiro_atribuido,
        acompanhamento,
        "Documento do parceiro",
        _texto("conteudo sigiloso do parceiro"),
    )

    do_paciente = _buscar(cliente, paciente, acompanhamento, "sigiloso").json()
    assert len(do_paciente) == 2

    do_parceiro = _buscar(cliente, parceiro_atribuido, acompanhamento, "sigiloso").json()
    assert len(do_parceiro) == 1
    assert do_parceiro[0]["titulo"] == "Documento do parceiro"

    outro_parceiro = criar_conta_ativa(
        cliente, medico, "parceiro", "Outro Parceiro", "outro@nutri.com", profissao="Nutricionista"
    )
    assert _buscar(cliente, outro_parceiro, acompanhamento, "sigiloso").status_code == 403


def test_busca_nao_quebra_com_dicom(cliente, paciente, acompanhamento):
    _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Tomografia do tórax",
        b"dicom",
        nome="tomografia.dcm",
    )

    por_titulo = _buscar(cliente, paciente, acompanhamento, "tomografia")
    assert por_titulo.status_code == 200, por_titulo.text
    assert len(por_titulo.json()) == 1

    por_conteudo = _buscar(cliente, paciente, acompanhamento, "qualquer coisa")
    assert por_conteudo.status_code == 200, por_conteudo.text
    assert por_conteudo.json() == []


def test_texto_extraido_fica_criptografado_no_banco(cliente, paciente, acompanhamento):
    documento = _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Hemograma",
        _texto("Paciente: José\nHemoglobina: 13,8 g/dL"),
    ).json()

    assert cliente.get(
        f"/documents/{documento['id']}/text", headers=paciente["headers"]
    ).status_code == 200

    sessao = abrir_sessao()
    token = sessao.execute(
        sql_text("SELECT extracao_texto FROM documentos WHERE id = :id"),
        {"id": documento["id"]},
    ).scalar_one()
    assert token.startswith("gAAAA")
    assert "Hemoglobina" not in token

    salvo = sessao.get(Documento, documento["id"])
    assert salvo.extracao_texto_em is not None
    assert "Hemoglobina" in salvo.extracao_texto
    sessao.close()


def test_leitura_e_busca_usam_o_cache(cliente, paciente, acompanhamento, monkeypatch):
    documento = _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Hemograma",
        _texto("Hemoglobina: 13,8 g/dL"),
    ).json()

    chamadas = []
    extrair_original = busca_documentos.extrair_texto

    def contar(*args, **kwargs):
        chamadas.append(1)
        return extrair_original(*args, **kwargs)

    monkeypatch.setattr(busca_documentos, "extrair_texto", contar)

    for _ in range(2):
        assert cliente.get(
            f"/documents/{documento['id']}/text", headers=paciente["headers"]
        ).status_code == 200

    assert len(_buscar(cliente, paciente, acompanhamento, "hemoglobina").json()) == 1
    assert len(chamadas) == 1


def test_cache_de_extracao_de_versao_antiga_e_ignorado():
    def documento(cache: dict):
        return SimpleNamespace(
            extracao_texto=json.dumps(cache),
            extracao_texto_em=object(),
            id=1,
        )

    antigo = documento(
        {
            "texto": "Tabela antiga",
            "metodo": "ocr",
            "paginas": 1,
            "confianca_media": 0.9,
            "aviso": None,
        }
    )
    assert busca_documentos._ler_cache(antigo) is None

    atual = documento(
        {
            "texto": "Tabela nova",
            "metodo": "ocr",
            "paginas": 1,
            "confianca_media": 0.9,
            "aviso": None,
            "versao": VERSAO_EXTRACAO,
        }
    )
    assert busca_documentos._ler_cache(atual).texto == "Tabela nova"


def test_listagem_normal_nao_extrai_texto(cliente, paciente, acompanhamento):
    documento = _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Hemograma",
        _texto("Hemoglobina: 13,8 g/dL"),
    ).json()

    assert cliente.get(
        f"/follow-ups/{acompanhamento['id']}/documents", headers=paciente["headers"]
    ).status_code == 200

    sessao = abrir_sessao()
    assert sessao.get(Documento, documento["id"]).extracao_texto_em is None
    sessao.close()


def test_busca_em_imagem_com_ocr(cliente, paciente, acompanhamento):
    pytest.importorskip("rapidocr")
    _enviar(
        cliente,
        paciente,
        acompanhamento,
        "Foto de exame",
        _imagem_com_texto("Exame de sangue"),
        nome="exame.png",
    )

    resposta = _buscar(cliente, paciente, acompanhamento, "sangue")
    assert resposta.status_code == 200, resposta.text
    itens = resposta.json()
    assert len(itens) == 1
    assert "sangue" in itens[0]["trecho"].lower()
