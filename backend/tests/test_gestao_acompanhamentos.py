"""Abas por status, edição e vários tratamentos por paciente."""

from datetime import datetime, timedelta, timezone
import importlib.util
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Column, ForeignKey, Integer, MetaData, Table, create_engine, inspect, select

from app.models import Agendamento, Anamnese
from tests.conftest import abrir_sessao, criar_acompanhamento, atribuir_parceiro


def test_filtro_status_respeita_permissoes_e_paginacao(cliente, medico, paciente, outro_paciente, parceiro, acompanhamento):
    segundo = criar_acompanhamento(cliente, medico, paciente, "Outro tratamento")
    terceiro = criar_acompanhamento(cliente, medico, outro_paciente, "Paciente diferente")
    atribuir_parceiro(cliente, medico, segundo, parceiro)
    cliente.patch(f"/follow-ups/{segundo['id']}/status", json={"status": "encerrado"}, headers=medico["headers"])
    ativos = cliente.get("/follow-ups", params={"status": "ativo", "pagina": 1, "tamanho": 1}, headers=medico["headers"]).json()
    assert ativos["total"] == 2
    assert len(ativos["itens"]) == 1
    inativos = cliente.get("/follow-ups", params={"status": "encerrado"}, headers=medico["headers"]).json()
    assert [item["id"] for item in inativos] == [segundo["id"]]
    assert [item["id"] for item in cliente.get("/follow-ups", params={"status": "ativo"}, headers=paciente["headers"]).json()] == [acompanhamento["id"]]
    assert cliente.get("/follow-ups", params={"status": "ativo"}, headers=parceiro["headers"]).json() == []
    assert [item["id"] for item in cliente.get("/follow-ups", params={"status": "encerrado"}, headers=parceiro["headers"]).json()] == [segundo["id"]]
    assert cliente.get("/follow-ups", params={"status": "invalido"}, headers=medico["headers"]).status_code == 422
    assert terceiro["id"] != segundo["id"]


@pytest.mark.parametrize("inativo", [False, True])
def test_edita_titulo_descricao_sem_alterar_paciente_ou_status(cliente, medico, paciente, acompanhamento, inativo):
    base = f"/follow-ups/{acompanhamento['id']}"
    if inativo:
        cliente.patch(f"{base}/status", json={"status": "encerrado"}, headers=medico["headers"])
    resposta = cliente.patch(base, json={"titulo": "  Tratamento atualizado  ", "descricao": "  Nova descrição  "}, headers=medico["headers"])
    assert resposta.status_code == 200
    dados = resposta.json()
    assert dados["titulo"] == "Tratamento atualizado"
    assert dados["descricao"] == "Nova descrição"
    assert dados["paciente"]["id"] == paciente["usuario"]["id"]
    assert dados["status"] == ("encerrado" if inativo else "ativo")
    assert dados["passo_atual"] == acompanhamento["passo_atual"]
    assert cliente.get(base, headers=paciente["headers"]).json()["titulo"] == dados["titulo"]
    assert cliente.patch(base, json={"titulo": "Tratamento atualizado", "descricao": ""}, headers=medico["headers"]).json()["descricao"] is None


def test_edicao_valida_dados_e_permissoes(cliente, medico, paciente, parceiro_atribuido, colaborador, acompanhamento):
    base = f"/follow-ups/{acompanhamento['id']}"
    for usuario in (paciente, parceiro_atribuido, colaborador):
        assert cliente.patch(base, json={"titulo": "Outro título"}, headers=usuario["headers"]).status_code == 403
    assert cliente.patch(base, json={"titulo": "Outro título"}).status_code == 401
    for titulo in ("", "  ", "ab", "x" * 151):
        assert cliente.patch(base, json={"titulo": titulo}, headers=medico["headers"]).status_code == 422
    assert cliente.patch(base, json={"titulo": "Válido", "descricao": "x" * 5001}, headers=medico["headers"]).status_code == 422
    assert cliente.get(base, headers=medico["headers"]).json()["titulo"] == acompanhamento["titulo"]


def test_exclusao_de_um_tratamento_preserva_a_ficha_usada_por_outro(cliente, medico, paciente, acompanhamento):
    outro = criar_acompanhamento(cliente, medico, paciente, "Outro tratamento")
    assert cliente.put(f"/follow-ups/{acompanhamento['id']}/anamnesis", json={"observacoes": "Ficha compartilhada"}, headers=medico["headers"]).status_code == 200
    assert cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"]).status_code == 200
    ficha = cliente.get(f"/follow-ups/{outro['id']}/anamnesis", headers=medico["headers"]).json()
    assert ficha["observacoes"] == "Ficha compartilhada"
    assert cliente.delete(f"/follow-ups/{outro['id']}", headers=medico["headers"]).status_code == 200
    with abrir_sessao() as sessao:
        assert sessao.scalar(select(Anamnese).where(Anamnese.paciente_id == paciente["usuario"]["id"])) is None


def test_agenda_exige_escolher_tratamento_sem_duplicar_paciente(cliente, medico, colaborador, paciente, outro_paciente, acompanhamento):
    segundo = criar_acompanhamento(cliente, medico, paciente, "Segundo tratamento")
    diferente = criar_acompanhamento(cliente, medico, outro_paciente, "Diferente")
    for item in (acompanhamento, segundo, diferente):
        assert cliente.post(f"/follow-ups/{item['id']}/consultations", json={"tipo": "consulta", "data": datetime.now(timezone.utc).isoformat()}, headers=medico["headers"]).status_code == 201
    lista = cliente.get("/appointments/patients", params={"pagina": 1}, headers=colaborador["headers"]).json()
    assert lista["total"] == 2
    assert len({item["id"] for item in lista["itens"]}) == 2
    escolhas = cliente.get(f"/appointments/patients/{paciente['usuario']['id']}/follow-ups", headers=colaborador["headers"])
    assert {item["id"] for item in escolhas.json()} == {acompanhamento["id"], segundo["id"]}
    dados = {"paciente_id": paciente["usuario"]["id"], "data_hora": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()}
    assert cliente.post("/appointments", json=dados, headers=colaborador["headers"]).status_code == 422
    assert cliente.post("/appointments", json={**dados, "acompanhamento_id": diferente["id"]}, headers=colaborador["headers"]).status_code == 422
    resposta = cliente.post("/appointments", json={**dados, "acompanhamento_id": segundo["id"]}, headers=colaborador["headers"])
    assert resposta.status_code == 201
    with abrir_sessao() as sessao:
        assert sessao.get(Agendamento, resposta.json()["id"]).acompanhamento_id == segundo["id"]
    cliente.patch(f"/follow-ups/{segundo['id']}/status", json={"status": "encerrado"}, headers=medico["headers"])
    assert [item["id"] for item in cliente.get(f"/appointments/patients/{paciente['usuario']['id']}/follow-ups", headers=colaborador["headers"]).json()] == [acompanhamento["id"]]
    assert cliente.post("/appointments", json={**dados, "acompanhamento_id": segundo["id"]}, headers=colaborador["headers"]).status_code == 422


def test_migracao_remove_unicidade_sem_perder_dados():
    caminho = Path(__file__).parents[1] / "alembic/versions/2026_12_01_1500-b32d90c46e81_multiplos_acompanhamentos.py"
    spec = importlib.util.spec_from_file_location("migracao_multiplos", caminho)
    migracao = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migracao)
    engine = create_engine("sqlite://")
    with engine.begin() as conexao:
        metadados = MetaData()
        usuarios = Table("usuarios", metadados, Column("id", Integer, primary_key=True))
        tabela = Table("acompanhamentos", metadados, Column("id", Integer, primary_key=True), Column("paciente_id", Integer, ForeignKey("usuarios.id"), unique=True))
        metadados.create_all(conexao)
        conexao.execute(usuarios.insert().values(id=1))
        conexao.execute(tabela.insert().values(id=1, paciente_id=1))
        with Operations.context(MigrationContext.configure(conexao)):
            migracao.upgrade()
            assert conexao.execute(select(tabela.c.id, tabela.c.paciente_id)).all() == [(1, 1)]
            conexao.execute(tabela.insert().values(id=2, paciente_id=1))
            with pytest.raises(RuntimeError):
                migracao.downgrade()
            conexao.execute(tabela.delete().where(tabela.c.id == 2))
            migracao.downgrade()
            assert any(item["column_names"] == ["paciente_id"] for item in inspect(conexao).get_unique_constraints("acompanhamentos"))
    engine.dispose()


def _etapas(cliente, medico, acompanhamento):
    resposta = cliente.get(f"/follow-ups/{acompanhamento['id']}/steps", headers=medico["headers"])
    assert resposta.status_code == 200, resposta.text
    return [(etapa["titulo"], etapa["atual"]) for etapa in resposta.json()]


def test_acompanhamento_novo_nasce_so_com_a_primeira_consulta(cliente, medico, acompanhamento):
    assert _etapas(cliente, medico, acompanhamento) == [("Primeira consulta", True)]
    # Ler de novo (a tela pede as etapas mais de uma vez) não cria nada
    assert _etapas(cliente, medico, acompanhamento) == [("Primeira consulta", True)]


def test_acompanhamento_antigo_sem_etapas_ganha_as_padrao_uma_vez(cliente, medico, acompanhamento):
    from app.models.acompanhamento import EtapaAcompanhamento

    with abrir_sessao() as sessao:  # como os criados antes das etapas personalizadas
        sessao.query(EtapaAcompanhamento).filter_by(acompanhamento_id=acompanhamento["id"]).delete()
        sessao.commit()
    padrao = [("Consulta", True), ("Exame", False), ("Retorno", False)]
    assert _etapas(cliente, medico, acompanhamento) == padrao
    assert _etapas(cliente, medico, acompanhamento) == padrao
