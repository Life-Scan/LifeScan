"""Entrada e saída do assistente do médico."""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints

Texto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
IdConversa = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Fuso = Annotated[str, StringConstraints(strip_whitespace=True, max_length=64)]


class MensagemAssistenteEntrada(BaseModel):
    """Mensagem do médico. Paciente escolhido no seletor chega como `{{paciente:ID}}`."""

    mensagem: Texto
    conversa_id: IdConversa | None = None
    fuso: Fuso | None = Field(None, description="Fuso do navegador (ex.: America/Sao_Paulo)")


class ChamadaPendente(BaseModel):
    """Ação de alteração proposta pela IA, à espera da confirmação do médico."""

    id: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    nome: Literal["agendar_consulta", "remarcar_consulta", "cancelar_consulta"]
    argumentos: dict[str, Any]


class AcaoPendenteSaida(ChamadaPendente):
    # Texto para o médico, já com o nome do paciente (nunca vai para a IA)
    descricao: str


class ConfirmacaoAcaoEntrada(BaseModel):
    conversa_id: IdConversa
    chamada: ChamadaPendente
    confirmar: bool
    fuso: Fuso | None = None


class RespostaAssistenteSaida(BaseModel):
    conversa_id: str
    resposta: str
    acao_pendente: AcaoPendenteSaida | None = None
    # A agenda mudou nesta rodada: o frontend recarrega o que estiver mostrando
    agenda_alterada: bool = False
