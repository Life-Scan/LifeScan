# LifeScan: contrato da API

API REST em JSON, servida pelo FastAPI em `http://localhost:8000`. A especificação viva (com todos
os schemas, exemplos e o botão "Try it out") fica em **`/docs`**; o JSON do OpenAPI, em
**`/openapi.json`**. Este documento é o resumo que se lê antes de abrir o `/docs`.

## Convenções

- **Autenticação:** `Authorization: Bearer <token>`, obtido em `POST /auth/login`. Sem token, token
  expirado ou conta desativada → **401** com `WWW-Authenticate: Bearer`.
- **Corpo:** JSON em `application/json`, exceto o envio de documento e a verificação de qualidade,
  que são `multipart/form-data`.
- **Datas:** entram e saem em ISO 8601. A saída vem em **UTC com fuso explícito**
  (`2026-11-28T18:30:00Z`); a entrada com fuso é convertida para UTC antes de gravar.
- **Nomes:** os campos são em `snake_case` e em português (`passo_atual`, `observacao_revisao`);
  caminhos e variáveis de ambiente ficam em inglês.
- **Paginação:** opcional. Sem `pagina`, a rota devolve a lista completa. Com `pagina`, devolve
  `{itens, pagina, tamanho, total, paginas}`, com `tamanho` padrão 20 (máximo 100). Página acima do
  total é limitada à última, em vez de dar erro.

## Formato dos erros

Erro de regra de negócio: `{"detail": "mensagem em português"}`.

Erro de validação (422) vem estruturado por campo:

```json
{
  "detail": "Dados inválidos.",
  "erros": [{ "campo": "email", "mensagem": "Email inválido." }]
}
```

| Código | Quando |
|---|---|
| **401** | sem token, token inválido/expirado, conta desativada, credenciais erradas |
| **403** | perfil sem permissão, sem vínculo com o acompanhamento, senha provisória não trocada, consentimento revogado |
| **404** | recurso inexistente ou filtrado da visão do usuário (ver [autorizacao.md](autorizacao.md)) |
| **409** | conflito: email já cadastrado, acompanhamento encerrado, solicitação fora de `pendente`, recebimento pago/cancelado, procedimento já usado |
| **413** | upload acima de `MAX_UPLOAD_MB` |
| **415** | extensão não permitida ou imagem inválida na verificação de qualidade |
| **422** | corpo fora do contrato (campos, tipos, tamanhos), procedimento inativo, paciente desativado ou data de pagamento futura |
| **502** | falha ao enviar email (o cadastro ou o reenvio não se completa) |
| **503** | componente de IA indisponível |

## Rotas

### Autenticação

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| POST | `/auth/login` | público | `email` + `senha` (definitiva ou provisória) → `{token_acesso, tipo_token, usuario}` |
| GET | `/auth/me` | autenticado | usuário do token (funciona com a senha provisória ainda pendente) |
| POST | `/auth/set-password` | autenticado | `nova_senha` + `aceite_lgpd`; encerra a senha provisória |
| POST | `/auth/forgot-password` | público | envia senha provisória por email; responde igual exista ou não a conta |
| GET | `/auth/consentimento` | autenticado | estado do consentimento LGPD do titular |
| POST | `/auth/consentimento/revogar` | paciente | revoga o consentimento (409 se não houver aceite vigente) |

### Contas (médico)

| Método | Rota | O que faz |
|---|---|---|
| POST | `/users` | cria paciente, parceiro ou colaborador (`tipo_usuario`, `nome`, `email`, `profissao`) |
| GET | `/users?tipo=` | lista contas, com paginação |
| PATCH | `/users/{id}` | altera `nome`, `email`, `profissao`, `ativo` |
| DELETE | `/users/{id}` | exclui paciente desativado e sem histórico |
| POST | `/users/{id}/resend-access` | gera nova senha provisória e reenvia por email |

### Acompanhamentos

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| POST | `/follow-ups` | médico | `paciente_id`, `titulo`, `descricao` |
| GET | `/follow-ups` | médico, paciente, parceiro | lista conforme o vínculo |
| GET | `/follow-ups/{id}` | médico, paciente, parceiro atribuído | detalhe |
| GET | `/follow-ups/{id}/summary` | médico, paciente, parceiro | contadores para o cabeçalho |
| PATCH | `/follow-ups/{id}/step` | médico | `passo_atual`: `consulta`, `exame`, `retorno` |
| PATCH | `/follow-ups/{id}/status` | médico | `status`: `ativo`, `encerrado` |
| GET | `/follow-ups/{id}/partners` | médico, paciente | parceiros atribuídos ao acompanhamento |
| POST | `/follow-ups/{id}/partners` | médico | atribui um parceiro (`parceiro_id`) |
| DELETE | `/follow-ups/{id}/partners/{parceiro_id}` | médico | remove o parceiro do acompanhamento |
| GET | `/follow-ups/{id}/timeline?tipos=&recentes=&pagina=` | médico, paciente | eventos unificados |

### Anamnese

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| GET | `/follow-ups/{id}/anamnesis` | médico, paciente, parceiro | anamnese (textos clínicos decifrados) |
| PUT | `/follow-ups/{id}/anamnesis` | médico | cria ou substitui a anamnese inteira |
| PATCH | `/follow-ups/{id}/anamnesis/dados-basicos` | médico, paciente | corrige nascimento, sexo, altura e peso |
| GET | `/follow-ups/{id}/anamnesis/acessos` | médico, paciente | histórico de leituras e escritas |
| GET | `/follow-ups/{id}/anamnesis/portabilidade` | médico, paciente | exporta tudo o que o sistema guarda do titular |

### Consultas e solicitações

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| POST | `/follow-ups/{id}/consultations` | médico | registra consulta ou retorno, com prescrições |
| GET | `/follow-ups/{id}/consultations` | médico, paciente | lista consultas |
| POST | `/follow-ups/{id}/requests` | médico | cria solicitação (`tipo`, `descricao`, `prazo`, `destinatario_id`) |
| GET | `/follow-ups/{id}/requests?status=` | médico, paciente, parceiro | lista conforme o vínculo |
| PATCH | `/requests/{id}/complete` | médico | marca como atendida |
| PATCH | `/requests/{id}/cancel` | médico | cancela |

### Documentos, arquivos e IA

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| POST | `/follow-ups/{id}/documents` | médico, paciente, parceiro | `multipart`: `titulo`, `categoria`, `arquivo`, `solicitacao_id` opcional |
| GET | `/follow-ups/{id}/documents?categoria=&busca=` | médico, paciente, parceiro | lista conforme o vínculo; `busca` procura no título e no texto extraído |
| GET | `/documents/{id}/text` | médico, paciente, parceiro (próprios) | devolve o texto (`nativo`, `ocr` ou `misto`) e, para imagens, a legibilidade da foto |
| PATCH | `/documents/{id}` | médico, parceiro (próprios) | altera `titulo` e `categoria` |
| DELETE | `/documents/{id}` | médico, parceiro (próprios) | exclui documento e arquivo; reabre a solicitação atendida |
| PATCH | `/documents/{id}/review` | médico | `observacao_revisao`; pode revisar de novo |
| GET | `/files/{id}/download?inline=` | médico, paciente, parceiro (próprios) | download autenticado |
| POST | `/ai/verificar-qualidade` | autenticado | `multipart` com `arquivo` (imagem) → classe, motivo e confiança |

### Agenda e painel

| Método | Rota | Quem | O que faz |
|---|---|---|---|
| GET | `/appointments?inicio=&fim=&status=&ordem=` | médico, colaborador, paciente | agenda inteira ou só as consultas do paciente |
| POST | `/appointments` | médico, colaborador | marca consulta |
| PATCH | `/appointments/{id}` | médico, colaborador | remarca |
| PATCH | `/appointments/{id}/status` | médico, colaborador | realizada, faltou, cancelada |
| GET | `/appointments/patients` | médico, colaborador | pacientes que podem ser agendados |
| GET | `/dashboard/pending` | autenticado | painel de pendências do perfil |
| GET | `/health` | público | `{"status": "ok"}` |

### Financeiro (médico)

Todas as rotas exigem `tipo_usuario = medico`; os demais perfis recebem **403**.

| Método | Rota | O que faz |
|---|---|---|
| GET | `/finance/overview?competencia=` | visão do mês (padrão: mês atual) |
| GET | `/finance/reports?inicio=&fim=` | relatório por competência (padrão: últimos 6 meses) |
| GET | `/finance/patients?busca=` | pacientes ativos que podem receber lançamento |
| GET | `/finance/procedures?ativo=&busca=` | tabela de preços |
| POST | `/finance/procedures` | cria procedimento |
| PATCH | `/finance/procedures/{id}` | edita nome, descrição, valor, duração ou `ativo` |
| DELETE | `/finance/procedures/{id}` | exclui procedimento nunca usado (**409** se houver recebimento) |
| GET | `/finance/receivables?situacao=&forma_pagamento=&busca=&competencia=&inicio=&fim=&ordem=&pagina=` | contas a receber, com paginação opcional |
| POST | `/finance/receivables` | lança receita |
| PATCH | `/finance/receivables/{id}` | edita lançamento pendente |
| POST | `/finance/receivables/{id}/payment` | registra pagamento |
| POST | `/finance/receivables/{id}/cancellation` | cancela lançamento pendente, com motivo opcional |

Em `receivables`, `situacao` aceita `pendente`, `atrasado`, `pago` e `cancelado`. `atrasado` é
derivado (pendente com vencimento no passado), não uma situação gravada. A resposta traz `status`
(gravado) e `situacao` (com o atraso calculado).

## Payloads principais

**Login**

```json
{ "email": "ana@clinica.com", "senha": "senha123" }
```

**Documento** (`multipart/form-data`; o arquivo é obrigatório)

| Campo | Tipo | Regra |
|---|---|---|
| `titulo` | texto | 3 a 150 caracteres |
| `categoria` | texto | `exame`, `laudo`, `plano_alimentar`, `plano_treino`, `orientacao`, `outro` |
| `solicitacao_id` | inteiro | opcional; precisa ser do mesmo acompanhamento, estar pendente, ser de `exame` ou `orientacao_profissional` e estar destinada a quem envia (o médico atende qualquer uma) |
| `arquivo` | arquivo | whitelist e limite de tamanho (ver [arquivos.md](arquivos.md)) |

**Solicitação**

| Campo | Tipo | Regra |
|---|---|---|
| `tipo` | texto | `exame`, `consulta_extra`, `orientacao_profissional`, `outro` |
| `descricao` | texto | obrigatória |
| `prazo` | data/hora | precisa estar no futuro |
| `destinatario_id` | inteiro | opcional; padrão é o paciente. `consulta_extra` só admite o paciente |

**Procedimento**

| Campo | Tipo | Regra |
|---|---|---|
| `nome` | texto | 2 a 120 caracteres; único por médico, sem diferenciar maiúsculas (**409** se repetir) |
| `descricao` | texto | opcional, até 255 caracteres |
| `valor` | decimal | padrão sugerido; aceita zero para cortesia, até 999.999,99 |
| `duracao_minutos` | inteiro | 5 a 600; padrão 30 |
| `ativo` | booleano | só no `PATCH`; procedimento inativo não entra em novo lançamento |

**Recebimento**

| Campo | Tipo | Regra |
|---|---|---|
| `paciente_id` | inteiro | paciente ativo, do tipo `paciente` |
| `procedimento_id` | inteiro | procedimento do médico e ativo |
| `competencia` | data | normalizada para o primeiro dia do mês |
| `vencimento` | data | data em que o valor deveria ser pago |
| `valor` | decimal | maior que zero, até 999.999,99 |
| `status` | texto | `pendente` (padrão) ou `pago` |
| `forma_pagamento` | texto | obrigatória quando `status = pago`; ignorada quando pendente |
| `observacao` | texto | opcional, até 255 caracteres |

No `PATCH`, só recebimentos pendentes podem ser alterados. Pago ou cancelado responde **409**; os
campos `paciente_id`, `procedimento_id`, `competencia`, `vencimento` e `valor` não aceitam `null`.
O `PATCH` também não muda `status` nem `forma_pagamento`: para pagar, use `/payment`; para cancelar,
use `/cancellation`.

**Pagamento**

| Campo | Tipo | Regra |
|---|---|---|
| `forma_pagamento` | texto | `pix`, `cartao`, `dinheiro`, `transferencia`, `boleto` ou `outro` |
| `pago_em` | data | opcional; padrão hoje; não pode ser futura |

**Cancelamento**

| Campo | Tipo | Regra |
|---|---|---|
| `motivo` | texto | opcional, até 255 caracteres; fica visível na lista |

**Verificação de qualidade**

```json
{
  "legivel": false,
  "classe": "borrada",
  "motivo": "A foto está fora de foco. Segure o celular firme e tente novamente.",
  "confianca": 0.87,
  "indicadores": {
    "nitidez": 41.2, "brilho": 182.0, "contraste": 60.1,
    "resolucao_px": 1200, "altura_texto_relativa": 0.011, "angulo": 1.2
  }
}
```

`classe` ∈ `boa`, `torta`, `borrada`, `iluminacao`, `baixa_resolucao`. `legivel` é verdadeiro para
`boa` e `torta`. A rota **não bloqueia nada** e pode ser usada para avaliar uma foto isolada. No app,
a legibilidade é medida junto da leitura do texto (`GET /documents/{id}/text`), não no envio.

**Busca nos documentos**

`GET /follow-ups/{id}/documents?busca=hemoglobina` procura no título e no texto extraído do arquivo,
sem diferenciar maiúsculas nem acentos. Todos os termos precisam aparecer (em qualquer linha). Cada
item traz `trecho` com o trecho que casou:

```json
{
  "itens": [
    { "id": 12, "titulo": "Hemograma", "trecho": "Hemoglobina: 13,8 g/dL", "...": "demais campos do documento" }
  ],
  "pagina": 1, "tamanho": 20, "total": 1, "paginas": 1
}
```

Na primeira busca, os documentos ainda não lidos são extraídos e guardados cifrados no banco
(`extracao_texto`); as buscas seguintes reutilizam o cache. DICOM e arquivos ilegíveis não entram no
resultado pelo conteúdo, mas continuam sendo encontrados pelo título. `busca` exige de 2 a 80 caracteres.

**Texto do documento**

`GET /documents/{id}/text` devolve `texto`, `metodo` (`nativo`, `ocr` ou `misto`), `paginas`,
`confianca_media` e `aviso`. Para imagens, devolve também `qualidade` (o mesmo objeto de
`POST /ai/verificar-qualidade`), medida na mesma leitura do texto. Linhas de tabela vêm com as
células na mesma linha, separadas por `|`. Responde `415` para DICOM ou formato sem extração e `503`
quando as bibliotecas de OCR/PDF não estão instaladas. Limites: 20 páginas por PDF e 200 mil
caracteres.

Na interface, o botão **Ver texto** de cada documento abre o texto extraído, com o método, as
páginas, a confiança do OCR e um botão para copiar. Se houver busca ativa, os termos aparecem
destacados. A legibilidade da foto só é avaliada nessa hora — escolher a imagem no formulário de
envio não dispara mais o aviso.

## Exemplo

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://localhost:8000/auth/login `
  -ContentType 'application/json' -Body '{"email":"ana@clinica.com","senha":"senha123"}'
Invoke-RestMethod -Method Get -Uri http://localhost:8000/dashboard/pending `
  -Headers @{ Authorization = "Bearer $($login.token_acesso)" }
```

## Onde isso está no código

| Peça | Arquivo |
|---|---|
| Rotas | `backend/app/controllers/*.py` (um módulo por área) |
| Contratos | `backend/app/views/*.py` |
| Paginação | `backend/app/views/paginacao.py` |
| Datas | `backend/app/views/base.py` |
| Erros de validação | `backend/app/core/erros.py` |
