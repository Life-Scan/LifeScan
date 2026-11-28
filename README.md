# LifeScan

Centraliza os dados do tratamento de saúde do paciente para ajudar o trabalho do médico:
consultas, prescrições, solicitações com prazo, documentos e uma linha do tempo unificada.
O paciente acompanha o que precisa fazer; parceiros (nutricionista, fisioterapeuta…)
colaboram com documentos da sua área.

- **Backend:** Python + FastAPI, SQLAlchemy 2.0, Alembic, MySQL (`/backend`)
- **Frontend:** React 19 + Vite + React Router + Axios, Tailwind 4 + shadcn/Radix e ícones `lucide-react` (`/frontend`)
- **Especificação e decisões:** [`docs/projeto.md`](docs/projeto.md)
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
> Para envio real, configure `EMAIL_MODE=smtp` e as variáveis SMTP no `.env`.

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
| `EMAIL_MODE` | Modo de envio de email: `console` (padrão em dev) ou `smtp` (envio real) |
| `EMAIL_FROM` | Remetente mostrado nos emails (ex: `LifeScan <contato@clinica.com>`) |
| `SMTP_HOST` | Host do servidor SMTP (ex: `smtp.gmail.com`, `smtp.office365.com`) |
| `SMTP_PORT` | Porta do servidor SMTP (padrão `587` para STARTTLS ou `465` para SSL) |
| `SMTP_USER` | Usuário/email de autenticação SMTP |
| `SMTP_PASSWORD` | Senha ou senha de app do servidor SMTP |
| `SMTP_TLS` | Habilita STARTTLS (`true`/`false`, padrão `true`) |
| `SMTP_SSL` | Habilita SSL direto (`true`/`false`, padrão `false`) |
| `SMTP_TIMEOUT` | Tempo limite da conexão em segundos (padrão `15`) |
| `FRONTEND_URL` | Endereço do frontend, usado nos emails (padrão `http://localhost:5173`) |
| `ACCESS_PASSWORD_DAYS` | Validade da senha provisória de uma conta nova (padrão 7 dias) |
| `RESET_PASSWORD_MINUTES` | Validade da senha provisória do "esqueci minha senha" (padrão 60 min) |

### Testar envio de email / SMTP

Para verificar se as credenciais de SMTP e a conexão estão funcionando:

```powershell
python -m scripts.testar_smtp --para seu-email@exemplo.com
```

### Dados de exemplo (opcional)

Cria um paciente e um parceiro já com senha definida e um acompanhamento com anamnese preenchida,
parceiro atribuído, consulta, solicitações (uma vencida e uma destinada ao parceiro) e um
documento aguardando revisão. Se ainda não houver médico,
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
- **Pacientes e parceiros** (médico): uma tela só. No formulário, o médico escolhe se está
  cadastrando um paciente ou um parceiro; abaixo, uma seção lista os pacientes e outra os
  parceiros, com reenviar acesso e desativar/reativar.
- **Acompanhamentos**: lista (médico), o acompanhamento do paciente, ou os pacientes atribuídos (parceiro);
  abertura de novo acompanhamento (médico).
- **Página do acompanhamento**: passo atual (o médico altera clicando), encerrar/reabrir, e abas de
  linha do tempo (com filtros), anamnese do paciente, consultas e prescrições, solicitações (para o
  paciente ou para um parceiro), documentos por categoria (envio, revisão, visualizar/baixar) e
  parceiros atribuídos.
- **Visão do parceiro**: só a anamnese do paciente, as solicitações destinadas a ele e os próprios envios.
- **Colaboradores** (médico): lista, busca, edição, reenviar acesso e desativar/reativar.
- **Agenda de consultas** (no painel do médico, abaixo do cadastro de usuários, e no painel do colaborador):
  agendar consulta para um paciente que já passou pela primeira consulta, remarcar, cancelar e, depois do
  horário, marcar como realizada ou falta. Abas: próximas, a registrar, realizadas, faltas e canceladas.
- **Visão do colaborador**: só o painel, com a agenda de consultas.
- **Visão do paciente**: o painel mostra também as próximas consultas agendadas.

As listas e a página do acompanhamento se atualizam a cada 30 segundos; a atualização pausa quando a
aba do navegador fica oculta.

As listas principais exibem 20 registros por página. A jornada carrega o cabeçalho primeiro e
busca o conteúdo somente da aba aberta. Veja [paginação e carregamento](docs/paginacao.md).

## Endpoints disponíveis

| Método | Rota | Descrição |
|---|---|---|
| POST | `/auth/login` | Login (`email`, `senha`), com a senha definitiva ou a provisória |
| GET | `/auth/me` | Usuário autenticado |
| POST | `/auth/set-password` | Define a senha (`nova_senha`) depois de entrar com a provisória |
| POST | `/auth/forgot-password` | Envia uma senha provisória por email (`email`) |
| POST | `/users` | Médico cria conta de paciente ou parceiro (`tipo_usuario`, `nome`, `email`, `profissao`) |
| GET | `/users?tipo=` | Médico lista as contas (`paciente` / `parceiro`) |
| PATCH | `/users/{id}` | Médico altera `nome`, `email`, `profissao` ou `ativo` |
| POST | `/users/{id}/resend-access` | Médico reenvia os dados de acesso (nova senha provisória) |
| POST | `/follow-ups` | Médico abre o acompanhamento de um paciente (`paciente_id`, `titulo`, `descricao`) |
| GET | `/follow-ups` | Acompanhamentos do usuário (o parceiro vê os que lhe foram atribuídos) |
| GET | `/follow-ups/{id}` | Detalhe do acompanhamento |
| PATCH | `/follow-ups/{id}/step` | Médico altera o passo (`passo_atual`: `consulta`/`exame`/`retorno`) |
| PATCH | `/follow-ups/{id}/status` | Médico encerra/reabre (`status`: `ativo`/`encerrado`) |
| GET | `/follow-ups/{id}/anamnesis` | Anamnese do paciente (médico, paciente e parceiros atribuídos) |
| PUT | `/follow-ups/{id}/anamnesis` | Médico cria ou substitui a anamnese |
| GET | `/follow-ups/{id}/partners` | Parceiros atribuídos ao acompanhamento |
| POST | `/follow-ups/{id}/partners` | Médico atribui um parceiro (`parceiro_id`) |
| DELETE | `/follow-ups/{id}/partners/{parceiro_id}` | Médico remove o parceiro do acompanhamento |
| POST | `/follow-ups/{id}/consultations` | Médico registra consulta/retorno com prescrições aninhadas |
| GET | `/follow-ups/{id}/consultations` | Consultas do acompanhamento |
| POST | `/follow-ups/{id}/requests` | Médico cria solicitação com prazo (`tipo`, `descricao`, `prazo`, `destinatario_id` opcional: paciente ou parceiro atribuído) |
| GET | `/follow-ups/{id}/requests?status=` | Solicitações do acompanhamento (o parceiro vê só as destinadas a ele) |
| PATCH | `/requests/{id}/complete` | Médico marca a solicitação como atendida |
| PATCH | `/requests/{id}/cancel` | Médico cancela a solicitação |
| POST | `/follow-ups/{id}/documents` | Envio de documento (multipart: `titulo`, `categoria`, `arquivo`, `solicitacao_id` opcional) |
| GET | `/follow-ups/{id}/documents?categoria=` | Documentos do acompanhamento (o parceiro vê só os próprios envios) |
| PATCH | `/documents/{id}/review` | Médico revisa o documento (`observacao_revisao`) |
| GET | `/files/{id}/download?inline=` | Download autenticado do arquivo |
| GET | `/follow-ups/{id}/timeline?tipos=` | Linha do tempo unificada `{tipo, id, data, resumo, dados}` (filtro: `consulta,documento,solicitacao`) |
| GET | `/dashboard/pending` | Painel de pendências (conteúdo por tipo de usuário) |
| GET | `/health` | Verificação de saúde da API |

Categorias de documento: `exame`, `laudo`, `plano_alimentar`, `plano_treino`, `orientacao`, `outro`.

Uploads aceitam `pdf, png, jpg, jpeg, webp, dcm, txt` com até 30 MB (415 para formato
não permitido, 413 para arquivo grande). Os arquivos ficam em `backend/uploads/` com nome
gerado (UUID) e só são acessíveis pela rota de download.
