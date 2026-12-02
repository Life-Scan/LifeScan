"""Assistente do médico (IA). As regras ficam em services/assistente.py; aqui só entra e sai HTTP."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import exigir_tipo
from app.db.sessao import obter_sessao
from app.models.usuario import TipoUsuario, Usuario
from app.services import assistente as servico
from app.views.assistente import ConfirmacaoAcaoEntrada, MensagemAssistenteEntrada, RespostaAssistenteSaida

router = APIRouter(prefix="/assistant", tags=["Assistente do médico"])

# Por enquanto, só o médico usa o assistente
exigir_medico = exigir_tipo(TipoUsuario.medico)


@router.post("/messages", response_model=RespostaAssistenteSaida)
def enviar_mensagem(
    dados: MensagemAssistenteEntrada,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> RespostaAssistenteSaida:
    """Mensagem do médico. Ações que alteram a agenda voltam em `acao_pendente`, para confirmação."""
    return servico.conversar(sessao, medico, dados)


@router.post("/actions", response_model=RespostaAssistenteSaida)
def confirmar_acao(
    dados: ConfirmacaoAcaoEntrada,
    medico: Usuario = Depends(exigir_medico),
    sessao: Session = Depends(obter_sessao),
) -> RespostaAssistenteSaida:
    """Confirma ou recusa a ação proposta pela IA; a conversa continua com o resultado."""
    return servico.responder_confirmacao(sessao, medico, dados)
