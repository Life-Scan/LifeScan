"""Exclusão definitiva dos dados do acompanhamento e limpeza recuperável do disco."""

import logging

from sqlalchemy import delete, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import obter_configuracoes
from app.models.acompanhamento import Acompanhamento, EtapaAcompanhamento
from app.models.agendamento import Agendamento
from app.models.anamnese import Anamnese
from app.models.arquivo import Arquivo
from app.models.atribuicao import AtribuicaoParceiro
from app.models.consulta import Consulta, Prescricao
from app.models.documento import Documento
from app.models.exclusao_arquivo import ExclusaoArquivo
from app.models.solicitacao import Solicitacao
from app.models.usuario import Usuario

logger = logging.getLogger(__name__)


def limpar_arquivos_excluidos(sessao: Session, nomes: list[str] | None = None) -> int:
    """Tenta limpar a fila. Falhas de disco mantêm o registro para nova tentativa.

    Arquivo já ausente conta como limpo, tornando a operação idempotente.
    Nunca remove caminhos fora da pasta de uploads.
    """
    pasta = obter_configuracoes().pasta_uploads.resolve()
    consulta = select(ExclusaoArquivo).order_by(ExclusaoArquivo.id)
    if nomes is not None:
        consulta = consulta.where(ExclusaoArquivo.nome_armazenado.in_(nomes))
    pendencias = sessao.scalars(consulta).all()
    falhas = 0
    for pendencia in pendencias:
        try:
            caminho = pasta / pendencia.nome_armazenado
            if caminho.resolve().parent != pasta or caminho.name != pendencia.nome_armazenado:
                raise OSError("Caminho de arquivo inválido.")
            caminho.unlink(missing_ok=True)
        except OSError:
            falhas += 1
            logger.exception("Falha na limpeza do arquivo excluído %s; tentativa pendente.", pendencia.id)
        else:
            sessao.delete(pendencia)
    sessao.commit()
    return falhas


def excluir_dados_acompanhamento(sessao: Session, acompanhamento: Acompanhamento) -> int:
    """Exclui registros numa transação; só depois do commit remove os arquivos.

    A fila persistente impede perder os nomes dos arquivos se o processo cair
    depois do commit ou se algum arquivo estiver temporariamente bloqueado.
    Contas, consentimentos e a auditoria pseudônima de acessos são preservados.
    """
    # Serializa exclusões do mesmo paciente e protege a decisão sobre a ficha compartilhada.
    sessao.execute(select(Usuario.id).where(Usuario.id == acompanhamento.paciente_id).with_for_update()).all()
    # No MySQL, bloqueia a linha pai enquanto removemos as linhas dependentes.
    sessao.execute(select(Acompanhamento.id).where(Acompanhamento.id == acompanhamento.id).with_for_update()).all()
    consulta_ids = select(Consulta.id).where(Consulta.acompanhamento_id == acompanhamento.id)
    nomes = sessao.scalars(select(Arquivo.nome_armazenado).where(Arquivo.acompanhamento_id == acompanhamento.id)).all()
    try:
        sessao.add_all(ExclusaoArquivo(nome_armazenado=nome) for nome in nomes)
        # Documentos dependem de arquivos e solicitações; prescrições dependem de consultas.
        sessao.execute(delete(Documento).where(Documento.acompanhamento_id == acompanhamento.id))
        sessao.execute(delete(Prescricao).where(Prescricao.consulta_id.in_(consulta_ids)))
        for modelo in (EtapaAcompanhamento, Consulta, Solicitacao, Agendamento, AtribuicaoParceiro, Arquivo):
            sessao.execute(delete(modelo).where(modelo.acompanhamento_id == acompanhamento.id))
        # A ficha atual pertence ao paciente e pode ser usada por outro tratamento.
        outro = sessao.scalar(select(Acompanhamento.id).where(
            Acompanhamento.paciente_id == acompanhamento.paciente_id,
            Acompanhamento.id != acompanhamento.id,
        ).limit(1))
        if outro is None:
            sessao.execute(delete(Anamnese).where(Anamnese.paciente_id == acompanhamento.paciente_id))
        sessao.delete(acompanhamento)
        sessao.commit()
    except Exception:
        sessao.rollback()
        raise
    try:
        return limpar_arquivos_excluidos(sessao, nomes)
    except SQLAlchemyError:
        sessao.rollback()
        logger.exception("Acompanhamento excluído; limpeza de arquivos permanece na fila.")
        return 1
