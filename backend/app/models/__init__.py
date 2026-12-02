"""Importa todos os modelos para que fiquem registrados em Base.metadata (usado pelo Alembic)."""

from app.models.acompanhamento import Acompanhamento, EtapaAcompanhamento, PassoAcompanhamento, StatusAcompanhamento
from app.models.agendamento import Agendamento, StatusAgendamento
from app.models.anamnese import Anamnese, Sexo
from app.models.arquivo import Arquivo
from app.models.atribuicao import AtribuicaoParceiro
from app.models.consentimento import Consentimento
from app.models.consulta import Consulta, Prescricao, TipoConsulta
from app.models.registro_acesso import RegistroAcesso
from app.models.documento import CategoriaDocumento, Documento, StatusDocumento
from app.models.exclusao_arquivo import ExclusaoArquivo
from app.models.financeiro import FormaPagamento, Procedimento, Recebimento, SituacaoRecebimento, StatusRecebimento
from app.models.solicitacao import Solicitacao, StatusSolicitacao, TipoSolicitacao
from app.models.usuario import TipoUsuario, Usuario

__all__ = [
    "Acompanhamento",
    "EtapaAcompanhamento",
    "Agendamento",
    "Anamnese",
    "Arquivo",
    "AtribuicaoParceiro",
    "CategoriaDocumento",
    "Consentimento",
    "Consulta",
    "Documento",
    "ExclusaoArquivo",
    "FormaPagamento",
    "PassoAcompanhamento",
    "Prescricao",
    "Procedimento",
    "Recebimento",
    "RegistroAcesso",
    "Sexo",
    "SituacaoRecebimento",
    "Solicitacao",
    "StatusAcompanhamento",
    "StatusAgendamento",
    "StatusDocumento",
    "StatusRecebimento",
    "StatusSolicitacao",
    "TipoConsulta",
    "TipoSolicitacao",
    "TipoUsuario",
    "Usuario",
]
