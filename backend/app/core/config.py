"""Configurações da aplicação, lidas do arquivo .env e de variáveis de ambiente."""

import base64
import hashlib
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

PASTA_BACKEND = Path(__file__).resolve().parents[2]


class Configuracoes(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PASTA_BACKEND / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    url_banco: str = Field(validation_alias="DATABASE_URL")
    segredo_jwt: str = Field(validation_alias="JWT_SECRET")
    minutos_expiracao_jwt: int = Field(480, validation_alias="JWT_EXPIRE_MINUTES")
    # Custo do bcrypt; os testes usam o mínimo (4) para rodarem rápido
    rodadas_bcrypt: int = Field(12, ge=4, le=31, validation_alias="BCRYPT_ROUNDS")
    origens_cors_texto: str = Field("http://localhost:5173", validation_alias="CORS_ORIGINS")
    pasta_uploads_texto: str = Field("uploads", validation_alias="UPLOAD_DIR")
    tamanho_maximo_upload_mb: int = Field(30, validation_alias="MAX_UPLOAD_MB")
    dias_prazo_proximo: int = Field(3, validation_alias="DUE_SOON_DAYS")
    # Distância mínima, em horas, entre duas consultas agendadas
    # Distância mínima entre duas consultas agendadas. A antiga APPOINTMENT_MIN_GAP_HOURS é ignorada.
    minutos_entre_agendamentos: int = Field(30, ge=0, validation_alias="APPOINTMENT_MIN_GAP_MINUTES")

    # Email: suporta modo "console" (terminal) e "brevo" (envio real via API Brevo)
    modo_email: str = Field("console", validation_alias="EMAIL_MODE")
    remetente_email: str = Field("LifeScan <nao-responda@lifescan.local>", validation_alias="EMAIL_FROM")
    # Configurações da API Brevo (quando EMAIL_MODE=brevo)
    brevo_api_key: str = Field("", validation_alias="BREVO_API_KEY")
    brevo_api_url: str = Field("https://api.brevo.com/v3/smtp/email", validation_alias="BREVO_API_URL")
    brevo_timeout: int = Field(15, validation_alias="BREVO_TIMEOUT")

    # Endereço do frontend, usado nos links dos emails
    url_frontend: str = Field("http://localhost:5173", validation_alias="FRONTEND_URL")
    # Arquivo com os limiares do componente de IA (relativo à raiz do repositório).
    # O backend apenas lê o resultado da calibração; o modelo não é treinado em execução.
    caminho_limiares_ia_texto: str = Field(
        "ai-model/models/limiares.json", validation_alias="AI_LIMIARES_PATH"
    )

    # Validade da senha provisória de uma conta nova e da enviada pelo "esqueci minha senha"
    dias_senha_provisoria: int = Field(7, validation_alias="ACCESS_PASSWORD_DAYS")
    minutos_redefinicao_senha: int = Field(60, validation_alias="RESET_PASSWORD_MINUTES")

    # Chave de criptografia dos textos clínicos da anamnese (Fernet, formato urlsafe base64).
    # Na ausência, deriva do segredo JWT — garantido dev/testes; em produção defina
    # FERNET_KEY com chave própria (`python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`)
    # para poder rodará-la/rotacioná-la sem trocar o segredo do JWT.
    chave_fernet_texto: str | None = Field(None, validation_alias="FERNET_KEY")

    # Assistente do médico (Gemini). Sem chave, a rota do assistente responde 503.
    chave_gemini: str = Field("", validation_alias="GEMINI_API_KEY")
    modelo_assistente: str = Field("gemini-4-hydrogen", validation_alias="GEMINI_MODEL")
    # Modelos tentados, na ordem, quando o principal está sobrecarregado ou no limite (separados por vírgula)
    modelos_reserva_texto: str = Field("", validation_alias="GEMINI_FALLBACK_MODELS")
    # Fuso usado quando o navegador não informa o dele
    fuso_padrao: str = Field("America/Sao_Paulo", validation_alias="APP_TIMEZONE")

    @property
    def chave_fernet(self) -> bytes:
        if self.chave_fernet_texto:
            return self.chave_fernet_texto.encode()
        derivada = hashlib.sha256(self.segredo_jwt.encode("utf-8")).digest()
        return base64.urlsafe_b64encode(derivada)

    @property
    def modelos_assistente(self) -> list[str]:
        """Modelo principal seguido dos reservas, sem repetir."""
        reservas = [m.strip() for m in self.modelos_reserva_texto.split(",") if m.strip()]
        return list(dict.fromkeys([self.modelo_assistente, *reservas]))

    @property
    def origens_cors(self) -> list[str]:
        """Lista de origens do CORS (o .env traz os valores separados por vírgula)."""
        return [origem.strip() for origem in self.origens_cors_texto.split(",") if origem.strip()]

    @property
    def pasta_uploads(self) -> Path:
        """Pasta de uploads; caminhos relativos partem da pasta backend."""
        pasta = Path(self.pasta_uploads_texto)
        return pasta if pasta.is_absolute() else PASTA_BACKEND / pasta

    @property
    def tamanho_maximo_upload_bytes(self) -> int:
        return self.tamanho_maximo_upload_mb * 1024 * 1024

    @property
    def caminho_limiares_ia(self) -> Path:
        """Arquivo de limiares da IA; caminhos relativos partem da raiz do repositório."""
        caminho = Path(self.caminho_limiares_ia_texto)
        return caminho if caminho.is_absolute() else PASTA_BACKEND.parent / caminho


@lru_cache
def obter_configuracoes() -> Configuracoes:
    return Configuracoes()
