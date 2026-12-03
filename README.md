# LifeScan

Centraliza os dados do tratamento de saúde do paciente para ajudar o trabalho do médico:
consultas, prescrições, solicitações com prazo, documentos e uma linha do tempo unificada.
O paciente acompanha o que precisa fazer; parceiros (nutricionista, fisioterapeuta…)
colaboram com documentos da sua área. O médico também organiza a receita particular do
consultório, com tabela de preços, contas a receber e relatórios.

- **Backend:** Python + FastAPI, SQLAlchemy 2.0, Alembic, MySQL (`/backend`)
- **Frontend:** React 19 + Vite + React Router + Axios, Tailwind 4 + shadcn/Radix e ícones `lucide-react` (`/frontend`)
- **Especificação e decisões:** [`docs/projeto.md`](docs/projeto.md)
- **Arquitetura e operação:** [API](docs/api.md) · [autorização](docs/autorizacao.md) ·
  [arquivos](docs/arquivos.md) · [financeiro](docs/financeiro.md) · [decisões](docs/decisoes.md)
- **Componente de IA:** [`docs/ia-legibilidade.md`](docs/ia-legibilidade.md)
- **LGPD:** [`docs/lgpd.md`](docs/lgpd.md)
- **Diagramas:** [`docs/diagramas.md`](docs/diagramas.md)

> Todos os comandos abaixo são para o **PowerShell** no Windows.

## Como o acesso funciona

Não existe cadastro público.

1. O **médico** (único no sistema) é criado por um script, na instalação.
2. O médico cria as contas de **pacientes**, **parceiros** e **colaboradores**, informando nome e email
   (e a profissão, no caso do parceiro). O colaborador é a equipe do consultório, que cuida
   da agenda de consultas.
3. O sistema envia por email os dados de acesso, com uma **senha provisória** válida por 7 dias.
4. No primeiro login, a pessoa é levada a escolher a própria senha (a provisória não é pedida de novo).

Não existe uma opção de "alterar senha" dentro do sistema: quem quiser trocar usa
"Esqueci minha senha" na tela de login.

O sistema não depende de o paciente entrar: assim que a conta existe, o médico já pode abrir
o acompanhamento e registrar tudo.

> **Email:** com `EMAIL_MODE=console`, o email aparece apenas no terminal da API.
> Para envio real, configure `EMAIL_MODE=brevo` e as variáveis `BREVO_*` no `.env`.

## Pré-requisitos

- Python 3.11+ (testado com 3.13)
- Node.js 20+ (testado com 24)
- MySQL 8: instalado no Windows **ou** via Docker (`docker-compose.yml`)

> **Windows 11 e "Controle Inteligente de Aplicativos":** se ele estiver ativado, o Windows
> bloqueia os executáveis e as DLLs do `.venv` ("Uma política de Controle de Aplicativo bloqueou
> este arquivo"). Não há lista de exceções: é preciso desativá-lo em Segurança do Windows →
> Controle de aplicativos e navegador, ou desenvolver dentro do WSL2.

## 1. Banco de dados

### Opção A: MySQL instalado no Windows

Com o serviço `MySQL80` rodando, crie o banco e um usuário da aplicação
(entre no cliente com `mysql -u root -p` ou use o MySQL Workbench):

```sql
CREATE DATABASE lifescan CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'lifescan'@'localhost' IDENTIFIED BY 'lifescan123';
GRANT ALL PRIVILEGES ON lifescan.* TO 'lifescan'@'localhost';
FLUSH PRIVILEGES;
```

### Opção B: Docker

```powershell
docker compose up -d
```

O container expõe o MySQL na porta **3307**. Ajuste o `DATABASE_URL` conforme o
comentário no `docker-compose.yml`.

## 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

Copy-Item .env.example .env   # depois edite DATABASE_URL e JWT_SECRET
alembic upgrade head

# Cria o médico (a senha é pedida no terminal)
python -m scripts.criar_medico --nome "Dra. Ana Souza" --email ana@clinica.com

uvicorn app.main:app --reload
```

- API: <http://localhost:8000>
- Documentação interativa (Swagger): <http://localhost:8000/docs>

> Se o PowerShell bloquear o `Activate.ps1`, rode uma vez:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

> Se o venv já existe e está ativo (o prompt mostra `(.venv)`), não rode `python -m venv` de novo.

### O médico esqueceu a senha?

```powershell
python -m scripts.criar_medico --email ana@clinica.com --redefinir-senha
```

Pacientes, parceiros e colaboradores usam "Esqueci minha senha" na tela de login, ou o médico
reenvia o acesso pela tela de cada um (**Pacientes**, **Parceiros** ou **Colaboradores**).

### Variáveis do `.env`

| Variável | Descrição |
|---|---|
| `DATABASE_URL` | URL do MySQL (`mysql+pymysql://usuario:senha@host:porta/banco?charset=utf8mb4`) |
| `JWT_SECRET` | Segredo do JWT HS256. Gere com `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `JWT_EXPIRE_MINUTES` | Validade do token (padrão 480) |
| `BCRYPT_ROUNDS` | Custo do hash bcrypt (padrão 12; opcional) |
| `CORS_ORIGINS` | Origens permitidas, separadas por vírgula |
| `UPLOAD_DIR` | Pasta dos arquivos enviados (relativa a `backend/`) |
| `MAX_UPLOAD_MB` | Tamanho máximo de upload (padrão 30) |
| `DUE_SOON_DAYS` | Dias para uma solicitação ser considerada "próxima do prazo" (padrão 3) |
| `APPOINTMENT_MIN_GAP_MINUTES` | Distância mínima, em minutos, entre duas consultas agendadas (padrão 30) |
| `EMAIL_MODE` | Modo de envio de email: `console` (padrão em dev) ou `brevo` (envio real) |
| `EMAIL_FROM` | Remetente mostrado nos emails (ex: `LifeScan <contato@clinica.com>`) |
| `BREVO_API_KEY` | Chave da API transacional do Brevo (obrigatória quando `EMAIL_MODE=brevo`) |
| `BREVO_API_URL` | Endpoint do Brevo (padrão `https://api.brevo.com/v3/smtp/email`) |
| `BREVO_TIMEOUT` | Tempo limite das requisições ao Brevo, em segundos (padrão `15`) |
| `FRONTEND_URL` | Endereço do frontend, usado nos emails (padrão `http://localhost:5173`) |
| `ACCESS_PASSWORD_DAYS` | Validade da senha provisória de uma conta nova (padrão 7 dias) |
| `RESET_PASSWORD_MINUTES` | Validade da senha provisória do "esqueci minha senha" (padrão 60 min) |
| `FERNET_KEY` | Chave dos textos clínicos da anamnese (urlsafe base64). Sem ela, deriva do `JWT_SECRET` — defina em produção |
| `AI_LIMIARES_PATH` | Arquivo com os limiares da IA, relativo à raiz do repositório (padrão `ai-model/models/limiares.json`) |

O frontend tem duas variáveis próprias, em `frontend/.env`:

| Variável | Descrição |
|---|---|
| `VITE_API_URL` | Endereço do backend (padrão `http://localhost:8000`) |
| `VITE_MAX_UPLOAD_MB` | Deve ser igual ao `MAX_UPLOAD_MB`; evita enviar um arquivo que será recusado |

### Testar envio de email

Para verificar se as credenciais do Brevo e a conexão estão funcionando:

```powershell
python -m scripts.testar_smtp --para seu-email@exemplo.com
```

### Dados de exemplo (opcional)

Cria um paciente, um parceiro e um colaborador já com senha definida e um acompanhamento com
anamnese preenchida, parceiro atribuído, consulta, solicitações (uma vencida e uma destinada ao
parceiro) e um documento aguardando revisão. Se ainda não houver médico,
cria também o médico de exemplo.

```powershell
python -m scripts.seed
```

| Tipo | Email | Senha |
|---|---|---|
| Médico | `medico@lifescan.com` | `lifescan123` |
| Paciente | `paciente@lifescan.com` | `lifescan123` |
| Parceiro | `parceiro@lifescan.com` | `lifescan123` |
| Colaborador | `colaborador@lifescan.com` | `lifescan123` |

Rodar de novo não duplica nada.

### Testes

Os testes usam SQLite em memória e não tocam no MySQL:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest
```

### Nova migração (depois de alterar modelos)

```powershell
alembic revision --autogenerate -m "descricao da mudanca"
alembic upgrade head
```

## 3. Frontend

Com o backend rodando, em outro terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env   # ajuste VITE_API_URL se a API não estiver em http://localhost:8000
npm run dev
```

Acesse <http://localhost:5173> e entre com a conta do médico.

| Variável | Descrição |
|---|---|
| `VITE_API_URL` | Endereço da API (padrão `http://localhost:8000`) |
| `VITE_MAX_UPLOAD_MB` | Limite de upload validado no navegador; use o mesmo valor do backend |

Build de produção: `npm run build` (gera `frontend/dist`).

### Telas

- **Login**, **Esqueci minha senha** e **Defina sua senha** (só no primeiro acesso ou depois de
  pedir uma senha provisória).
- **Painel de pendências**: o médico vê documentos para revisar e solicitações vencidas ou perto
  do prazo; o paciente vê o que precisa fazer (vencidas em destaque) e as consultas extras
  marcadas; o parceiro vê as solicitações destinadas a ele.
- **Pacientes, parceiros e colaboradores** (médico): uma tela para cada tipo (`/pacientes`,
  `/parceiros`, `/colaboradores`), com busca, abas de ativos e desativados, edição, reenviar
  acesso e desativar/reativar. A conta nova é criada no Painel, no formulário "Novo usuário".
- **Acompanhamentos**: duas abas, Ativos e Inativos, com paginação e contagem por situação.
  A busca filtra pelo nome do paciente ou pelo título do acompanhamento (doença/tratamento),
  mantendo o termo ao alternar abas e voltando à primeira página ao trocar a busca.
  O médico pode abrir vários acompanhamentos para o mesmo paciente. Em cada item da lista ficam
  o lápis para editar título e descrição, Ativar/Inativar e a lixeira para excluir.
  Inativar preserva os dados e deixa o tratamento somente para consulta; ativar libera novos registros.
  As ações de gestão ficam na lista, e não no cabeçalho do detalhe.
- **Página do acompanhamento**: passo atual (o médico altera clicando), indicação Ativo/Inativo, e abas de
  linha do tempo (com filtros), anamnese do paciente, consultas e prescrições, solicitações (para o
  paciente ou para um parceiro), documentos por categoria (envio, revisão, visualizar/baixar) e
  parceiros atribuídos.
- **Excluir acompanhamento**: o médico responsável pode excluir um acompanhamento ativo ou
  inativo pela lixeira na lista. A confirmação de perigo identifica o paciente e avisa que
  documentos e arquivos, consultas e prescrições, solicitações, agendamentos, vínculos com parceiros
  serão apagados definitivamente. A anamnese é uma ficha compartilhada do paciente: só é apagada
  ao excluir o último acompanhamento, para não prejudicar outros tratamentos.
  As contas, os consentimentos e a trilha pseudônima
  de auditoria permanecem; outros acompanhamentos não são afetados. Depois da exclusão, o paciente
  pode receber um novo acompanhamento.
  Execute `alembic upgrade head` no backend antes de usar a funcionalidade. Os arquivos são
  removidos do disco somente após a transação do banco ser confirmada. Se houver falha de disco,
  a API retorna 202 e a interface informa a pendência; o administrador pode repetir a limpeza
  com `python -m scripts.limpar_arquivos_excluidos` na pasta `backend`. A fila é persistente,
  sem dados clínicos, para que uma falha ou reinicialização não perca os nomes dos arquivos.
- **Visão do parceiro**: só a anamnese do paciente, as solicitações destinadas a ele e os próprios envios.
- **Colaboradores** (médico): lista, busca, edição, reenviar acesso e desativar/reativar.
- **Agenda de consultas** (no painel do médico, abaixo do cadastro de usuários, e no painel do colaborador):
  agendar consulta para um paciente que já passou pela primeira consulta, remarcar, cancelar e, depois do
  horário, marcar como realizada ou falta. Abas: próximas, a registrar, realizadas, faltas e canceladas.
  Ao agendar, selecione também o acompanhamento; só aparecem tratamentos ativos com uma consulta
  registrada. Se houver uma única opção, ela já vem selecionada. Na API, `acompanhamento_id` é
  obrigatório quando houver mais de uma opção elegível para o paciente.
- **Financeiro** (médico, `/financeiro`): receita particular do consultório, com visão geral do mês,
  contas a receber (busca, filtros, pagamento, edição e cancelamento), tabela de preços e relatórios
  por período com exportação CSV e impressão/PDF.
- **Visão do colaborador**: só o painel, com a agenda de consultas.
- **Visão do paciente**: o painel mostra também as próximas consultas agendadas.

As listas e a página do acompanhamento se atualizam a cada 30 segundos; a atualização pausa quando a
aba do navegador fica oculta.

As listas principais exibem 20 registros por página. A jornada carrega o cabeçalho primeiro e
busca o conteúdo somente da aba aberta. Veja [paginação e carregamento](docs/paginacao.md).

## Endpoints disponíveis

A lista completa, com payloads e códigos de erro, está em [`docs/api.md`](docs/api.md). Com o backend
rodando, o contrato executável fica em `/docs` (Swagger).

| Grupo | Rotas |
|---|---|
| Autenticação | `/auth/login`, `/auth/me`, `/auth/set-password`, `/auth/forgot-password`, `/auth/consentimento` |
| Contas | `/users`, `/users/{id}`, `/users/{id}/resend-access` |
| Acompanhamentos | `/follow-ups`, `/follow-ups/{id}`, `.../summary`, `.../step`, `.../status`, `.../timeline` |
| Parceiros do acompanhamento | `/follow-ups/{id}/partners`, `/follow-ups/{id}/partners/{parceiro_id}` |
| Anamnese | `/follow-ups/{id}/anamnesis`, `.../dados-basicos`, `.../acessos`, `.../portabilidade` |
| Consultas e solicitações | `/follow-ups/{id}/consultations`, `/follow-ups/{id}/requests`, `/requests/{id}/complete`, `/requests/{id}/cancel` |
| Documentos e arquivos | `/follow-ups/{id}/documents`, `/documents/{id}`, `/documents/{id}/review`, `/files/{id}/download` |
| IA | `/ai/verificar-qualidade` |
| Agenda | `/appointments`, `/appointments/{id}`, `/appointments/{id}/status`, `/appointments/patients` |
| Financeiro | `/finance/overview`, `/finance/reports`, `/finance/patients`, `/finance/procedures`, `/finance/receivables`, `.../payment`, `.../cancellation` |
| Painel e sistema | `/dashboard/pending`, `/health` |

Categorias de documento: `exame`, `laudo`, `plano_alimentar`, `plano_treino`, `orientacao`, `outro`.

Uploads aceitam `pdf, png, jpg, jpeg, webp, dcm, txt, docx` com até 30 MB (415 para formato
não permitido, 413 para arquivo grande). Os arquivos ficam em `backend/uploads/` com nome
gerado (UUID) e só são acessíveis pela rota de download.
