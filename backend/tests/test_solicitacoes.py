from datetime import datetime, timedelta, timezone

from tests.conftest import criar_solicitacao, definir_prazo, enviar_documento


def test_medico_cria_solicitacoes_de_todos_os_tipos(cliente, medico, acompanhamento):
    for tipo in ("exame", "consulta_extra", "orientacao_profissional", "outro"):
        solicitacao = criar_solicitacao(cliente, medico, acompanhamento, tipo=tipo)
        assert solicitacao["tipo"] == tipo
        assert solicitacao["status"] == "pendente"
        assert solicitacao["vencida"] is False


def test_prazo_no_passado_retorna_422(cliente, medico, acompanhamento):
    ontem = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    resposta = cliente.post(
        f"/follow-ups/{acompanhamento['id']}/requests",
        json={"tipo": "exame", "descricao": "Hemograma", "prazo": ontem},
        headers=medico["headers"],
    )
    assert resposta.status_code == 422
    assert resposta.json()["detail"] == "O prazo deve ser uma data futura."


def test_paciente_nao_cria_solicitacao(cliente, paciente, acompanhamento):
    prazo = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    resposta = cliente.post(
        f"/follow-ups/{acompanhamento['id']}/requests",
        json={"tipo": "exame", "descricao": "Hemograma", "prazo": prazo},
        headers=paciente["headers"],
    )
    assert resposta.status_code == 403


def test_vencida_e_calculada_e_nao_gravada(cliente, medico, paciente, acompanhamento):
    solicitacao = criar_solicitacao(cliente, medico, acompanhamento)
    definir_prazo(solicitacao["id"], timedelta(days=-1))

    lista = cliente.get(f"/follow-ups/{acompanhamento['id']}/requests", headers=paciente["headers"]).json()
    assert lista[0]["status"] == "pendente"
    assert lista[0]["vencida"] is True


def test_paciente_ve_consulta_extra_mas_nao_age_sobre_ela(cliente, medico, paciente, acompanhamento):
    consulta_extra = criar_solicitacao(cliente, medico, acompanhamento, tipo="consulta_extra")

    lista = cliente.get(f"/follow-ups/{acompanhamento['id']}/requests", headers=paciente["headers"]).json()
    assert [s["tipo"] for s in lista] == ["consulta_extra"]

    for acao in ("complete", "cancel"):
        resposta = cliente.patch(f"/requests/{consulta_extra['id']}/{acao}", headers=paciente["headers"])
        assert resposta.status_code == 403


def test_medico_conclui_e_cancela_solicitacoes(cliente, medico, acompanhamento):
    consulta_extra = criar_solicitacao(cliente, medico, acompanhamento, tipo="consulta_extra")
    outro = criar_solicitacao(cliente, medico, acompanhamento, tipo="outro")

    concluida = cliente.patch(f"/requests/{consulta_extra['id']}/complete", headers=medico["headers"]).json()
    assert concluida["status"] == "atendida"
    assert concluida["atendida_em"] is not None

    cancelada = cliente.patch(f"/requests/{outro['id']}/cancel", headers=medico["headers"]).json()
    assert cancelada["status"] == "cancelada"
    assert cancelada["vencida"] is False

    # Já resolvidas não podem mudar de novo
    resposta = cliente.patch(f"/requests/{outro['id']}/complete", headers=medico["headers"])
    assert resposta.status_code == 409


def test_filtro_por_status(cliente, medico, acompanhamento):
    primeira = criar_solicitacao(cliente, medico, acompanhamento)
    criar_solicitacao(cliente, medico, acompanhamento)
    cliente.patch(f"/requests/{primeira['id']}/cancel", headers=medico["headers"])

    pendentes = cliente.get(
        f"/follow-ups/{acompanhamento['id']}/requests", params={"status": "pendente"}, headers=medico["headers"]
    ).json()
    assert len(pendentes) == 1


def test_parceiro_nao_conclui_solicitacao(cliente, medico, parceiro, acompanhamento):
    solicitacao = criar_solicitacao(cliente, medico, acompanhamento)
    resposta = cliente.patch(f"/requests/{solicitacao['id']}/complete", headers=parceiro["headers"])
    assert resposta.status_code == 403


def test_medico_edita_solicitacao_pendente(cliente, medico, acompanhamento):
    solicitacao = criar_solicitacao(cliente, medico, acompanhamento)
    prazo = (datetime.now(timezone.utc) + timedelta(days=10)).isoformat()
    resposta = cliente.put(
        f"/requests/{solicitacao['id']}",
        json={"tipo": "outro", "descricao": "Trazer exames antigos", "prazo": prazo},
        headers=medico["headers"],
    )
    assert resposta.status_code == 200, resposta.text
    editada = resposta.json()
    assert editada["tipo"] == "outro"
    assert editada["descricao"] == "Trazer exames antigos"


def test_editar_vencida_mantendo_prazo_e_prazo_novo_no_passado(cliente, medico, acompanhamento):
    solicitacao = criar_solicitacao(cliente, medico, acompanhamento)
    definir_prazo(solicitacao["id"], timedelta(days=-1))
    prazo_atual = cliente.get(f"/follow-ups/{acompanhamento['id']}/requests", headers=medico["headers"]).json()[0]["prazo"]

    mantendo = cliente.put(
        f"/requests/{solicitacao['id']}",
        json={"tipo": "exame", "descricao": "Hemograma e glicemia", "prazo": prazo_atual},
        headers=medico["headers"],
    )
    assert mantendo.status_code == 200, mantendo.text

    anteontem = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    resposta = cliente.put(
        f"/requests/{solicitacao['id']}",
        json={"tipo": "exame", "descricao": "Hemograma", "prazo": anteontem},
        headers=medico["headers"],
    )
    assert resposta.status_code == 422


def test_nao_edita_resolvida_e_so_medico_edita(cliente, medico, paciente, acompanhamento):
    solicitacao = criar_solicitacao(cliente, medico, acompanhamento)
    prazo = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    corpo = {"tipo": "exame", "descricao": "Hemograma", "prazo": prazo}

    assert cliente.put(f"/requests/{solicitacao['id']}", json=corpo, headers=paciente["headers"]).status_code == 403

    cliente.patch(f"/requests/{solicitacao['id']}/cancel", headers=medico["headers"])
    assert cliente.put(f"/requests/{solicitacao['id']}", json=corpo, headers=medico["headers"]).status_code == 409


def test_medico_exclui_solicitacao_e_documento_fica(cliente, medico, paciente, acompanhamento):
    solicitacao = criar_solicitacao(cliente, medico, acompanhamento)
    documento = enviar_documento(cliente, paciente, acompanhamento, solicitacao_id=solicitacao["id"])
    assert documento.status_code == 201, documento.text

    assert cliente.delete(f"/requests/{solicitacao['id']}", headers=paciente["headers"]).status_code == 403
    assert cliente.delete(f"/requests/{solicitacao['id']}", headers=medico["headers"]).status_code == 204

    lista = cliente.get(f"/follow-ups/{acompanhamento['id']}/requests", headers=medico["headers"]).json()
    assert lista == []
    documentos = cliente.get(f"/follow-ups/{acompanhamento['id']}/documents", headers=medico["headers"]).json()
    itens = documentos["itens"] if isinstance(documentos, dict) else documentos
    assert [d["solicitacao_id"] for d in itens] == [None]
    assert cliente.delete(f"/requests/{solicitacao['id']}", headers=medico["headers"]).status_code == 404
