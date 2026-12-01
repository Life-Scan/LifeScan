"""Busca no servidor, combinada com situação, paginação e autorização."""

from tests.conftest import atribuir_parceiro, criar_acompanhamento


def test_busca_por_paciente_e_tratamento_com_paginacao(cliente, medico, paciente, outro_paciente, acompanhamento):
    segundo = criar_acompanhamento(cliente, medico, paciente, "Dor de dente")
    terceiro = criar_acompanhamento(cliente, medico, outro_paciente, "Dor no joelho")
    resposta = cliente.get("/follow-ups", params={"busca": "  lImA  ", "pagina": 1, "tamanho": 1}, headers=medico["headers"])
    assert resposta.status_code == 200
    primeira = resposta.json()
    assert primeira["total"] == 2
    assert len(primeira["itens"]) == 1
    segunda = cliente.get("/follow-ups", params={"busca": "lima", "pagina": 2, "tamanho": 1}, headers=medico["headers"]).json()
    assert {primeira["itens"][0]["id"], segunda["itens"][0]["id"]} == {acompanhamento["id"], segundo["id"]}
    por_titulo = cliente.get("/follow-ups", params={"busca": "DOR"}, headers=medico["headers"]).json()
    assert {item["id"] for item in por_titulo} == {segundo["id"], terceiro["id"]}


def test_busca_combina_status_e_nao_expoe_outros_acompanhamentos(cliente, medico, paciente, outro_paciente, parceiro, acompanhamento):
    outro = criar_acompanhamento(cliente, medico, paciente, "Dor de dente")
    atribuir_parceiro(cliente, medico, outro, parceiro)
    cliente.patch(f"/follow-ups/{outro['id']}/status", json={"status": "encerrado"}, headers=medico["headers"])
    filtros = {"busca": "Carlos", "status": "ativo"}
    ativos = cliente.get("/follow-ups", params=filtros, headers=medico["headers"]).json()
    assert [item["id"] for item in ativos] == [acompanhamento["id"]]
    inativos = cliente.get("/follow-ups", params={**filtros, "status": "encerrado"}, headers=parceiro["headers"]).json()
    assert [item["id"] for item in inativos] == [outro["id"]]
    assert cliente.get("/follow-ups", params=filtros, headers=parceiro["headers"]).json() == []
    assert cliente.get("/follow-ups", params={"busca": "Carlos"}, headers=outro_paciente["headers"]).json() == []
    assert len(cliente.get("/follow-ups", params={"busca": "Carlos"}, headers=paciente["headers"]).json()) == 2


def test_busca_trata_curingas_como_texto_e_valida_tamanho(cliente, medico, paciente, acompanhamento):
    especial = criar_acompanhamento(cliente, medico, paciente, "Controle 100%_teste")
    for termo in ("%", "_", "100%_"):
        resultado = cliente.get("/follow-ups", params={"busca": termo}, headers=medico["headers"]).json()
        assert [item["id"] for item in resultado] == [especial["id"]]
    assert cliente.get("/follow-ups", params={"busca": "inexistente"}, headers=medico["headers"]).json() == []
    assert len(cliente.get("/follow-ups", params={"busca": "   "}, headers=medico["headers"]).json()) == 2
    assert cliente.get("/follow-ups", params={"busca": "x" * 256}, headers=medico["headers"]).status_code == 422
