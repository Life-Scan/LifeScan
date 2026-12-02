"""Financeiro: tabela de preços, contas a receber, visão geral e relatórios."""

from datetime import date, timedelta

MES_ATUAL = date.today().replace(day=1)
AMANHA = (date.today() + timedelta(days=1)).isoformat()
ONTEM = (date.today() - timedelta(days=1)).isoformat()


def criar_procedimento(cliente, medico, nome="Consulta inicial", valor="350.00", **extras):
    dados = {"nome": nome, "valor": valor, "duracao_minutos": 45} | extras
    resposta = cliente.post("/finance/procedures", json=dados, headers=medico["headers"])
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def criar_recebimento(cliente, medico, paciente, procedimento_id, **extras):
    dados = {
        "paciente_id": paciente["usuario"]["id"],
        "procedimento_id": procedimento_id,
        "competencia": MES_ATUAL.isoformat(),
        "vencimento": AMANHA,
        "valor": "350.00",
    } | extras
    resposta = cliente.post("/finance/receivables", json=dados, headers=medico["headers"])
    assert resposta.status_code == 201, resposta.text
    return resposta.json()


def test_financeiro_e_exclusivo_do_medico(cliente, medico, paciente, colaborador):
    assert cliente.get("/finance/overview").status_code == 401
    assert cliente.get("/finance/overview", headers=paciente["headers"]).status_code == 403
    assert cliente.get("/finance/overview", headers=colaborador["headers"]).status_code == 403
    assert cliente.get("/finance/overview", headers=medico["headers"]).status_code == 200


def test_criar_listar_editar_e_excluir_procedimento(cliente, medico):
    criado = criar_procedimento(cliente, medico)
    assert criado["nome"] == "Consulta inicial"
    assert criado["valor"] == 350.0
    assert criado["ativo"] is True
    assert criado["usos"] == 0

    duplicado = cliente.post(
        "/finance/procedures",
        json={"nome": "consulta INICIAL", "valor": "400.00"},
        headers=medico["headers"],
    )
    assert duplicado.status_code == 409

    lista = cliente.get("/finance/procedures", headers=medico["headers"]).json()
    assert [item["nome"] for item in lista] == ["Consulta inicial"]

    editado = cliente.patch(
        f"/finance/procedures/{criado['id']}",
        json={"valor": "380.00", "ativo": False, "descricao": "Primeira consulta."},
        headers=medico["headers"],
    )
    assert editado.status_code == 200, editado.text
    assert editado.json()["valor"] == 380.0
    assert editado.json()["ativo"] is False
    assert editado.json()["descricao"] == "Primeira consulta."

    inativos = cliente.get("/finance/procedures?ativo=false", headers=medico["headers"]).json()
    assert len(inativos) == 1

    excluido = cliente.delete(f"/finance/procedures/{criado['id']}", headers=medico["headers"])
    assert excluido.status_code == 204
    assert cliente.get("/finance/procedures", headers=medico["headers"]).json() == []


def test_procedimento_em_uso_nao_pode_ser_excluido(cliente, medico, paciente):
    procedimento = criar_procedimento(cliente, medico)
    criar_recebimento(cliente, medico, paciente, procedimento["id"])

    resposta = cliente.delete(f"/finance/procedures/{procedimento['id']}", headers=medico["headers"])
    assert resposta.status_code == 409
    assert "Desative" in resposta.json()["detail"]


def test_criar_recebimento_pendente_e_pago(cliente, medico, paciente):
    procedimento = criar_procedimento(cliente, medico)

    pendente = criar_recebimento(cliente, medico, paciente, procedimento["id"])
    assert pendente["status"] == "pendente"
    assert pendente["situacao"] == "pendente"
    assert pendente["forma_pagamento"] is None
    assert pendente["pago_em"] is None
    assert pendente["paciente"]["nome"] == "Carlos Lima"
    assert pendente["procedimento"]["nome"] == "Consulta inicial"

    pago = criar_recebimento(
        cliente, medico, paciente, procedimento["id"], status="pago", forma_pagamento="pix"
    )
    assert pago["status"] == "pago"
    assert pago["situacao"] == "pago"
    assert pago["forma_pagamento"] == "pix"
    assert pago["pago_em"] == date.today().isoformat()


def test_validacoes_do_recebimento(cliente, medico, paciente):
    procedimento = criar_procedimento(cliente, medico)

    resposta = cliente.post(
        "/finance/receivables",
        json={
            "paciente_id": paciente["usuario"]["id"],
            "procedimento_id": procedimento["id"],
            "competencia": MES_ATUAL.isoformat(),
            "vencimento": AMANHA,
            "valor": "0",
        },
        headers=medico["headers"],
    )
    assert resposta.status_code == 422

    pago_sem_forma = cliente.post(
        "/finance/receivables",
        json={
            "paciente_id": paciente["usuario"]["id"],
            "procedimento_id": procedimento["id"],
            "competencia": MES_ATUAL.isoformat(),
            "vencimento": AMANHA,
            "valor": "350.00",
            "status": "pago",
        },
        headers=medico["headers"],
    )
    assert pago_sem_forma.status_code == 422

    paciente_inexistente = cliente.post(
        "/finance/receivables",
        json={
            "paciente_id": 9999,
            "procedimento_id": procedimento["id"],
            "competencia": MES_ATUAL.isoformat(),
            "vencimento": AMANHA,
            "valor": "350.00",
        },
        headers=medico["headers"],
    )
    assert paciente_inexistente.status_code == 404

    cliente.patch(
        f"/finance/procedures/{procedimento['id']}", json={"ativo": False}, headers=medico["headers"]
    )
    inativo = cliente.post(
        "/finance/receivables",
        json={
            "paciente_id": paciente["usuario"]["id"],
            "procedimento_id": procedimento["id"],
            "competencia": MES_ATUAL.isoformat(),
            "vencimento": AMANHA,
            "valor": "350.00",
        },
        headers=medico["headers"],
    )
    assert inativo.status_code == 422


def test_pagamento_e_cancelamento(cliente, medico, paciente):
    procedimento = criar_procedimento(cliente, medico)
    recebimento = criar_recebimento(cliente, medico, paciente, procedimento["id"])

    pago = cliente.post(
        f"/finance/receivables/{recebimento['id']}/payment",
        json={"forma_pagamento": "cartao"},
        headers=medico["headers"],
    )
    assert pago.status_code == 200, pago.text
    assert pago.json()["status"] == "pago"
    assert pago.json()["forma_pagamento"] == "cartao"
    assert pago.json()["pago_em"] == date.today().isoformat()

    repetido = cliente.post(
        f"/finance/receivables/{recebimento['id']}/payment",
        json={"forma_pagamento": "pix"},
        headers=medico["headers"],
    )
    assert repetido.status_code == 409

    cancelar_pago = cliente.post(
        f"/finance/receivables/{recebimento['id']}/cancellation", headers=medico["headers"]
    )
    assert cancelar_pago.status_code == 409

    outro = criar_recebimento(cliente, medico, paciente, procedimento["id"])
    cancelado = cliente.post(
        f"/finance/receivables/{outro['id']}/cancellation", headers=medico["headers"]
    )
    assert cancelado.status_code == 200
    assert cancelado.json()["status"] == "cancelado"
    assert cancelado.json()["situacao"] == "cancelado"

    cancelar_de_novo = cliente.post(
        f"/finance/receivables/{outro['id']}/cancellation", headers=medico["headers"]
    )
    assert cancelar_de_novo.status_code == 409

    pagar_cancelado = cliente.post(
        f"/finance/receivables/{outro['id']}/payment",
        json={"forma_pagamento": "pix"},
        headers=medico["headers"],
    )
    assert pagar_cancelado.status_code == 409


def test_filtros_busca_e_paginacao(cliente, medico, paciente, outro_paciente):
    procedimento = criar_procedimento(cliente, medico)
    outro = criar_procedimento(cliente, medico, nome="Teleconsulta", valor="250.00")

    criar_recebimento(cliente, medico, paciente, procedimento["id"])
    criar_recebimento(cliente, medico, paciente, outro["id"], valor="250.00")
    criar_recebimento(
        cliente, medico, outro_paciente, procedimento["id"], status="pago", forma_pagamento="pix"
    )

    todos = cliente.get("/finance/receivables?pagina=1&tamanho=2", headers=medico["headers"]).json()
    assert todos["total"] == 3
    assert todos["paginas"] == 2
    assert len(todos["itens"]) == 2

    segunda = cliente.get("/finance/receivables?pagina=2&tamanho=2", headers=medico["headers"]).json()
    assert segunda["pagina"] == 2
    assert len(segunda["itens"]) == 1

    pagos = cliente.get("/finance/receivables?situacao=pago", headers=medico["headers"]).json()
    assert len(pagos) == 1
    assert pagos[0]["paciente"]["nome"] == "Maria Alves"

    busca = cliente.get("/finance/receivables?busca=Maria", headers=medico["headers"]).json()
    assert len(busca) == 1

    por_procedimento = cliente.get(
        "/finance/receivables?busca=teleconsulta", headers=medico["headers"]
    ).json()
    assert len(por_procedimento) == 1


def test_situacao_atrasado_e_visao_geral(cliente, medico, paciente):
    procedimento = criar_procedimento(cliente, medico)
    criar_recebimento(
        cliente, medico, paciente, procedimento["id"], vencimento=ONTEM, valor="420.00"
    )
    criar_recebimento(
        cliente,
        medico,
        paciente,
        procedimento["id"],
        status="pago",
        forma_pagamento="pix",
        valor="350.00",
    )

    atrasados = cliente.get("/finance/receivables?situacao=atrasado", headers=medico["headers"]).json()
    assert len(atrasados) == 1
    assert atrasados[0]["situacao"] == "atrasado"
    assert atrasados[0]["status"] == "pendente"

    visao = cliente.get(
        f"/finance/overview?competencia={MES_ATUAL.isoformat()}", headers=medico["headers"]
    ).json()
    assert visao["recebido"] == 350.0
    assert visao["a_receber"] == 420.0
    assert visao["em_atraso"] == 420.0
    assert visao["atrasados"] == 1
    assert visao["pendentes"] == 1
    assert visao["ticket_medio"] == 350.0
    assert len(visao["serie"]) == 6
    assert visao["serie"][-1]["valor"] == 350.0
    assert visao["formas"] == [
        {"forma": "pix", "rotulo": "Pix", "valor": 350.0, "percentual": 100.0}
    ]
    assert visao["proximos_vencimentos"] == []
    assert [item["id"] for item in visao["ultimos_recebimentos"]] == [2]


def test_relatorio_do_periodo(cliente, medico, paciente):
    consulta = criar_procedimento(cliente, medico)
    tele = criar_procedimento(cliente, medico, nome="Teleconsulta", valor="250.00")

    criar_recebimento(
        cliente, medico, paciente, consulta["id"], status="pago", forma_pagamento="pix", valor="350.00"
    )
    criar_recebimento(
        cliente, medico, paciente, consulta["id"], status="pago", forma_pagamento="cartao", valor="350.00"
    )
    criar_recebimento(
        cliente, medico, paciente, tele["id"], status="pago", forma_pagamento="pix", valor="250.00"
    )
    criar_recebimento(cliente, medico, paciente, consulta["id"], vencimento=ONTEM, valor="420.00")

    relatorio = cliente.get(
        f"/finance/reports?inicio={MES_ATUAL.isoformat()}&fim={MES_ATUAL.isoformat()}",
        headers=medico["headers"],
    ).json()

    assert relatorio["receita_total"] == 950.0
    assert relatorio["atendimentos"] == 3
    assert round(relatorio["ticket_medio"], 2) == 316.67
    assert relatorio["inadimplencia"] == 420.0
    assert relatorio["percentual_inadimplencia"] == 44.2
    assert [item["procedimento"] for item in relatorio["por_procedimento"]] == [
        "Consulta inicial",
        "Teleconsulta",
    ]
    assert relatorio["por_procedimento"][0]["quantidade"] == 2
    assert relatorio["por_procedimento"][0]["valor"] == 700.0
    assert {item["forma"]: item["percentual"] for item in relatorio["formas"]} == {
        "pix": 63.2,
        "cartao": 36.8,
    }
    assert len(relatorio["inadimplentes"]) == 1
    assert relatorio["inadimplentes"][0]["dias"] == 1


def test_pacientes_cobraveis(cliente, medico, paciente, colaborador):
    lista = cliente.get("/finance/patients", headers=medico["headers"]).json()
    assert [item["nome"] for item in lista] == ["Carlos Lima"]

    filtrada = cliente.get("/finance/patients?busca=carlos", headers=medico["headers"]).json()
    assert len(filtrada) == 1


def test_paciente_sem_email_aparece_para_cobranca(cliente, medico):
    """Paciente cadastrado sem email (sem acesso ao sistema) também pode receber lançamentos."""
    criado = cliente.post("/users", json={"tipo_usuario": "paciente", "nome": "Paulo Reis"}, headers=medico["headers"])
    assert criado.status_code == 201, criado.text
    resposta = cliente.get("/finance/patients", headers=medico["headers"])
    assert resposta.status_code == 200, resposta.text
    assert {"id": criado.json()["id"], "nome": "Paulo Reis", "email": None} in resposta.json()


def test_relatorio_comparativo_e_por_paciente(cliente, medico, paciente, outro_paciente):
    consulta = criar_procedimento(cliente, medico)
    mes_anterior = (MES_ATUAL - timedelta(days=1)).replace(day=1)

    # Mês anterior: 500,00
    criar_recebimento(
        cliente,
        medico,
        paciente,
        consulta["id"],
        competencia=mes_anterior.isoformat(),
        vencimento=mes_anterior.isoformat(),
        status="pago",
        forma_pagamento="pix",
        valor="500.00",
    )
    # Mês atual: 600,00 para Maria e 150,00 para Carlos (total 750,00 -> +50%)
    criar_recebimento(
        cliente,
        medico,
        outro_paciente,
        consulta["id"],
        status="pago",
        forma_pagamento="pix",
        valor="600.00",
    )
    criar_recebimento(
        cliente,
        medico,
        paciente,
        consulta["id"],
        status="pago",
        forma_pagamento="cartao",
        valor="150.00",
    )

    relatorio = cliente.get(
        f"/finance/reports?inicio={MES_ATUAL.isoformat()}&fim={MES_ATUAL.isoformat()}",
        headers=medico["headers"],
    ).json()

    assert relatorio["receita_total"] == 750.0
    assert relatorio["receita_anterior"] == 500.0
    assert relatorio["variacao_receita"] == 50.0
    assert [item["paciente"]["nome"] for item in relatorio["por_paciente"]] == [
        "Maria Alves",
        "Carlos Lima",
    ]
    assert [item["valor"] for item in relatorio["por_paciente"]] == [600.0, 150.0]
    assert [item["quantidade"] for item in relatorio["por_paciente"]] == [1, 1]
def test_editar_recebimento_pendente(cliente, medico, paciente, outro_paciente):
    consulta = criar_procedimento(cliente, medico)
    retorno = criar_procedimento(cliente, medico, nome="Retorno", valor="200.00")
    recebimento = criar_recebimento(cliente, medico, paciente, consulta["id"])

    editado = cliente.patch(
        f"/finance/receivables/{recebimento['id']}",
        json={
            "paciente_id": outro_paciente["usuario"]["id"],
            "procedimento_id": retorno["id"],
            "valor": "220.00",
            "vencimento": ONTEM,
            "observacao": "Reagendado para retorno.",
        },
        headers=medico["headers"],
    )
    assert editado.status_code == 200, editado.text
    corpo = editado.json()
    assert corpo["paciente"]["id"] == outro_paciente["usuario"]["id"]
    assert corpo["procedimento"]["id"] == retorno["id"]
    assert corpo["valor"] == 220.0
    assert corpo["vencimento"] == ONTEM
    assert corpo["situacao"] == "atrasado"
    assert corpo["observacao"] == "Reagendado para retorno."

    # Desativar o procedimento atual não impede ajustar apenas a observação ou valor
    cliente.patch(
        f"/finance/procedures/{retorno['id']}", json={"ativo": False}, headers=medico["headers"]
    )
    ajuste = cliente.patch(
        f"/finance/receivables/{recebimento['id']}",
        json={"observacao": "Desconto combinado"},
        headers=medico["headers"],
    )
    assert ajuste.status_code == 200, ajuste.text
    assert ajuste.json()["observacao"] == "Desconto combinado"

    # Não aceita campo obrigatório nulo
    nulo = cliente.patch(
        f"/finance/receivables/{recebimento['id']}",
        json={"valor": None},
        headers=medico["headers"],
    )
    assert nulo.status_code == 422

    # Pago e cancelado não podem ser editados
    cliente.post(
        f"/finance/receivables/{recebimento['id']}/payment",
        json={"forma_pagamento": "pix"},
        headers=medico["headers"],
    )
    editar_pago = cliente.patch(
        f"/finance/receivables/{recebimento['id']}",
        json={"valor": "100.00"},
        headers=medico["headers"],
    )
    assert editar_pago.status_code == 409

    outro = criar_recebimento(cliente, medico, paciente, consulta["id"])
    cliente.post(
        f"/finance/receivables/{outro['id']}/cancellation",
        json={"motivo": "Paciente desmarcou"},
        headers=medico["headers"],
    )
    editar_cancelado = cliente.patch(
        f"/finance/receivables/{outro['id']}",
        json={"valor": "100.00"},
        headers=medico["headers"],
    )
    assert editar_cancelado.status_code == 409


def test_cancelamento_com_motivo_e_filtro_por_forma(cliente, medico, paciente):
    procedimento = criar_procedimento(cliente, medico)
    pix = criar_recebimento(
        cliente, medico, paciente, procedimento["id"], status="pago", forma_pagamento="pix"
    )
    criar_recebimento(
        cliente, medico, paciente, procedimento["id"], status="pago", forma_pagamento="cartao"
    )
    pendente = criar_recebimento(cliente, medico, paciente, procedimento["id"])

    cancelado = cliente.post(
        f"/finance/receivables/{pendente['id']}/cancellation",
        json={"motivo": "Paciente remarcou para o próximo mês"},
        headers=medico["headers"],
    )
    assert cancelado.status_code == 200, cancelado.text
    assert cancelado.json()["status"] == "cancelado"
    assert cancelado.json()["motivo_cancelamento"] == "Paciente remarcou para o próximo mês"

    somente_pix = cliente.get(
        "/finance/receivables?forma_pagamento=pix", headers=medico["headers"]
    ).json()
    assert [item["id"] for item in somente_pix] == [pix["id"]]
