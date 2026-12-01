"""Exclusão definitiva com FKs ativas, preservação de contas e falhas de disco/banco."""

from datetime import datetime, timedelta, timezone
import importlib.util
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import MetaData, Table, create_engine, func, inspect, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.seguranca import gerar_hash_senha
from app.models import (
    Acompanhamento, Agendamento, Anamnese, Arquivo, AtribuicaoParceiro,
    Consentimento, Consulta, Documento, ExclusaoArquivo, Prescricao, RegistroAcesso, Solicitacao, Usuario,
)
from app.models.usuario import PROFISSAO_MEDICO, TipoUsuario
from app.services.armazenamento import caminho_do_arquivo
from app.services.exclusao_acompanhamento import limpar_arquivos_excluidos
from tests.conftest import (
    SENHA, abrir_sessao, atribuir_parceiro, criar_acompanhamento,
    criar_solicitacao, entrar, enviar_documento,
)


@pytest.fixture(autouse=True)
def chaves_estrangeiras(cliente):
    with abrir_sessao() as sessao:
        sessao.execute(text("PRAGMA foreign_keys=ON"))
        assert sessao.scalar(text("PRAGMA foreign_keys")) == 1


def popular(cliente, medico, paciente, parceiro, acompanhamento):
    base = f"/follow-ups/{acompanhamento['id']}"
    atribuir_parceiro(cliente, medico, acompanhamento, parceiro)
    pedido = criar_solicitacao(cliente, medico, acompanhamento)
    consulta = cliente.post(f"{base}/consultations", json={
        "tipo": "consulta", "data": datetime.now(timezone.utc).isoformat(), "anotacoes": "Anotações da consulta",
        "prescricoes": [{"descricao": "Prescrição de teste"}],
    }, headers=medico["headers"])
    assert consulta.status_code == 201
    anamnese = cliente.put(f"{base}/anamnesis", json={"diagnosticos": "Registro de teste"}, headers=medico["headers"])
    assert anamnese.status_code == 200
    agenda = cliente.post("/appointments", json={
        "paciente_id": paciente["usuario"]["id"],
        "data_hora": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
    }, headers=medico["headers"])
    assert agenda.status_code == 201
    doc = enviar_documento(cliente, paciente, acompanhamento, solicitacao_id=pedido["id"])
    assert doc.status_code == 201
    doc_parceiro = enviar_documento(cliente, parceiro, acompanhamento, nome="plano.txt", conteudo=b"Plano de teste", categoria="outro")
    assert doc_parceiro.status_code == 201
    with abrir_sessao() as sessao:
        arquivos = sessao.scalars(select(Arquivo).where(Arquivo.acompanhamento_id == acompanhamento["id"])).all()
        return [caminho_do_arquivo(arquivo) for arquivo in arquivos]


def contagens():
    modelos = (Usuario, Consentimento, RegistroAcesso, Acompanhamento, Consulta, Prescricao, Documento,
               Arquivo, Solicitacao, Agendamento, Anamnese, AtribuicaoParceiro, ExclusaoArquivo)
    with abrir_sessao() as sessao:
        return {modelo: sessao.scalar(select(func.count()).select_from(modelo)) for modelo in modelos}


@pytest.mark.parametrize("encerrado", [False, True])
def test_exclui_dados_e_arquivos_sem_excluir_contas(cliente, medico, paciente, parceiro, acompanhamento, encerrado):
    caminhos = popular(cliente, medico, paciente, parceiro, acompanhamento)
    antes = contagens()
    base = f"/follow-ups/{acompanhamento['id']}"
    if encerrado:
        cliente.patch(f"{base}/status", json={"status": "encerrado"}, headers=medico["headers"])
    resposta = cliente.delete(base, headers=medico["headers"])
    assert resposta.status_code == 200, resposta.text
    depois = contagens()
    for modelo in (Usuario, Consentimento, RegistroAcesso):
        assert depois[modelo] == antes[modelo]
    for modelo in (Acompanhamento, Consulta, Prescricao, Documento, Arquivo, Solicitacao, Agendamento,
                   Anamnese, AtribuicaoParceiro, ExclusaoArquivo):
        assert depois[modelo] == 0
    assert all(not caminho.exists() for caminho in caminhos)
    assert cliente.get(base, headers=medico["headers"]).status_code == 404
    assert cliente.delete(base, headers=medico["headers"]).status_code == 404
    assert cliente.get("/follow-ups", headers=paciente["headers"]).json() == []
    assert cliente.get("/follow-ups", headers=parceiro["headers"]).json() == []
    for usuario in (medico, paciente, parceiro):
        assert cliente.get("/auth/me", headers=usuario["headers"]).status_code == 200
    # A conta preservada pode ser usada em um novo acompanhamento, sem recuperar os dados apagados.
    novo = criar_acompanhamento(cliente, medico, paciente)
    assert cliente.get(f"/follow-ups/{novo['id']}/consultations", headers=medico["headers"]).json() == []
    assert cliente.get(f"/follow-ups/{novo['id']}/anamnesis", headers=medico["headers"]).json()["preenchida"] is False


def test_nao_apaga_outro_acompanhamento(cliente, medico, paciente, outro_paciente, parceiro, acompanhamento):
    alvo = popular(cliente, medico, paciente, parceiro, acompanhamento)
    outro = criar_acompanhamento(cliente, medico, outro_paciente)
    atribuir_parceiro(cliente, medico, outro, parceiro)
    doc = enviar_documento(cliente, outro_paciente, outro)
    assert doc.status_code == 201
    with abrir_sessao() as sessao:
        arquivo_outro = sessao.scalar(select(Arquivo).where(Arquivo.acompanhamento_id == outro["id"]))
        caminho_outro = caminho_do_arquivo(arquivo_outro)
    assert cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"]).status_code == 200
    assert cliente.get(f"/follow-ups/{outro['id']}", headers=medico["headers"]).status_code == 200
    assert len(cliente.get(f"/follow-ups/{outro['id']}/documents", headers=medico["headers"]).json()) == 1
    assert len(cliente.get(f"/follow-ups/{outro['id']}/partners", headers=medico["headers"]).json()) == 1
    assert caminho_outro.exists()
    assert all(not caminho.exists() for caminho in alvo)


def test_permissoes_de_exclusao(cliente, medico, paciente, parceiro_atribuido, colaborador, acompanhamento):
    url = f"/follow-ups/{acompanhamento['id']}"
    with abrir_sessao() as sessao:
        sessao.add(Usuario(tipo_usuario=TipoUsuario.medico, nome="Outro médico", email="outro@clinica.com",
                           profissao=PROFISSAO_MEDICO, senha_hash=gerar_hash_senha(SENHA)))
        sessao.commit()
    outro_medico = entrar(cliente, "outro@clinica.com")
    assert cliente.delete(url).status_code == 401
    for usuario in (paciente, parceiro_atribuido, colaborador, outro_medico):
        assert cliente.delete(url, headers=usuario["headers"]).status_code == 403
    assert cliente.get(url, headers=medico["headers"]).status_code == 200
    assert cliente.delete("/follow-ups/999999", headers=medico["headers"]).status_code == 404


def test_arquivo_ausente_nao_impede_exclusao(cliente, medico, paciente, parceiro, acompanhamento):
    caminhos = popular(cliente, medico, paciente, parceiro, acompanhamento)
    caminhos[0].unlink()
    assert cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"]).status_code == 200
    assert contagens()[ExclusaoArquivo] == 0


def test_exclui_acompanhamento_sem_registros(cliente, medico, acompanhamento):
    assert cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"]).status_code == 200
    assert contagens()[Acompanhamento] == 0


def test_falha_de_banco_preserva_dados_e_arquivos(cliente, medico, paciente, parceiro, acompanhamento, monkeypatch):
    caminhos = popular(cliente, medico, paciente, parceiro, acompanhamento)
    antes = contagens()
    def falhar_commit(self):
        raise SQLAlchemyError("Falha simulada antes do commit")
    with monkeypatch.context() as contexto:
        contexto.setattr(Session, "commit", falhar_commit)
        with pytest.raises(SQLAlchemyError):
            cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"])
    assert contagens() == antes
    assert all(caminho.exists() for caminho in caminhos)


def test_falha_de_disco_mantem_fila_para_nova_tentativa(cliente, medico, paciente, parceiro, acompanhamento, monkeypatch):
    caminhos = popular(cliente, medico, paciente, parceiro, acompanhamento)
    bloqueado = caminhos[0]
    unlink = Path.unlink
    def falhar_arquivo(caminho, *args, **kwargs):
        if caminho == bloqueado:
            raise PermissionError("Arquivo bloqueado")
        return unlink(caminho, *args, **kwargs)
    with monkeypatch.context() as contexto:
        contexto.setattr(Path, "unlink", falhar_arquivo)
        resposta = cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"])
    assert resposta.status_code == 202
    assert "pendente" in resposta.json()["mensagem"]
    assert contagens()[Acompanhamento] == 0
    assert contagens()[ExclusaoArquivo] == 1
    assert bloqueado.exists()
    with abrir_sessao() as sessao:
        assert limpar_arquivos_excluidos(sessao) == 0
    assert not bloqueado.exists()
    assert contagens()[ExclusaoArquivo] == 0


def test_falha_ao_confirmar_limpeza_nao_perde_fila(cliente, medico, paciente, parceiro, acompanhamento, monkeypatch):
    caminhos = popular(cliente, medico, paciente, parceiro, acompanhamento)
    commit = Session.commit
    chamadas = 0
    def falhar_segundo_commit(sessao):
        nonlocal chamadas
        chamadas += 1
        if chamadas == 2:
            raise SQLAlchemyError("Falha simulada ao confirmar limpeza")
        return commit(sessao)
    with monkeypatch.context() as contexto:
        contexto.setattr(Session, "commit", falhar_segundo_commit)
        resposta = cliente.delete(f"/follow-ups/{acompanhamento['id']}", headers=medico["headers"])
    assert resposta.status_code == 202
    assert contagens()[Acompanhamento] == 0
    assert contagens()[ExclusaoArquivo] == len(caminhos)
    with abrir_sessao() as sessao:
        # Arquivos ausentes são aceitos: repetir a limpeza conclui a operação.
        assert limpar_arquivos_excluidos(sessao) == 0
    assert contagens()[ExclusaoArquivo] == 0


def test_limpeza_nao_remove_arquivo_fora_de_uploads(cliente, config_teste, tmp_path):
    externo = tmp_path / "preservar.txt"
    externo.write_text("preservar", encoding="utf-8")
    with abrir_sessao() as sessao:
        sessao.add(ExclusaoArquivo(nome_armazenado="../preservar.txt"))
        sessao.commit()
        assert limpar_arquivos_excluidos(sessao) == 1
    assert externo.read_text(encoding="utf-8") == "preservar"


def test_migracao_da_fila_nao_descarta_pendencias():
    caminho = Path(__file__).parents[1] / "alembic/versions/2026_12_01_1400-f0d9a31b2c64_fila_exclusao_arquivos.py"
    spec = importlib.util.spec_from_file_location("migracao_exclusao", caminho)
    migracao = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migracao)
    engine = create_engine("sqlite://")
    with engine.begin() as conexao:
        with Operations.context(MigrationContext.configure(conexao)):
            migracao.upgrade()
            fila = Table("exclusoes_arquivos", MetaData(), autoload_with=conexao)
            conexao.execute(fila.insert().values(nome_armazenado="teste.pdf", criado_em=datetime.now()))
            with pytest.raises(RuntimeError):
                migracao.downgrade()
            assert conexao.scalar(select(func.count()).select_from(fila)) == 1
            conexao.execute(fila.delete())
            migracao.downgrade()
            assert "exclusoes_arquivos" not in inspect(conexao).get_table_names()
    engine.dispose()
