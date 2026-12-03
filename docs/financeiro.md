# LifeScan: financeiro do consultório

O financeiro cobre a **receita particular do médico**: a tabela de preços, os valores a receber de
cada paciente e os relatórios do período. Convênios, despesas e repasses a parceiros ficam fora
deste recorte.

A tela fica em `/financeiro` e é **exclusiva do médico**. Paciente, parceiro e colaborador recebem
**403**; sem token, **401**. O colaborador continua cuidando só da agenda.

## Conceitos

| Conceito | O que é |
|---|---|
| **Procedimento** | Item da tabela de preços: nome, descrição, valor padrão, duração e situação (ativo/inativo). O valor pode ser zero para cortesia. |
| **Recebimento** | Valor combinado com um paciente por um procedimento realizado. Guarda a competência, o vencimento, o valor e a situação. |
| **Competência** | Mês a que o recebimento pertence, sempre representado pelo primeiro dia do mês. É o que entra na visão geral e nos relatórios. |
| **Vencimento** | Dia em que o valor deveria ser pago. É o que define o atraso. |

O valor é **copiado no lançamento**. Mudar a tabela de preços depois não altera o que já foi
combinado, e o histórico continua com o valor da época.

## Situação e atraso

O banco grava só três situações:

- `pendente`
- `pago`
- `cancelado`

**Atrasado não é gravado.** É derivado: `pendente` com vencimento anterior a hoje. A API devolve
também `situacao`, que acrescenta `atrasado` para a tela, e os dias em atraso (`dias`) no relatório.
Assim não existe rotina noturna nem risco de o banco ficar com um atraso desatualizado.

## Regras

### Tabela de preços

- O nome é único por médico, sem diferenciar maiúsculas. Nome repetido responde **409**.
- O valor do procedimento pode ser zero (cortesia), mas um recebimento sempre tem valor maior que zero.
- Um procedimento já usado em algum recebimento **não pode ser excluído** (**409**). O caminho é
  desativá-lo: ele sai das novas cobranças e permanece no histórico.
- Procedimento inativo não pode ser usado em um novo lançamento (**422**). Recebimentos antigos
  continuam válidos.
- A lista mostra quantos lançamentos usaram cada procedimento (`usos`).

### Recebimentos

- O paciente precisa existir, ser do tipo `paciente` e estar ativo. Paciente inexistente ou de outro
  tipo responde **404**; conta desativada responde **422**.
- O procedimento precisa ser do médico e estar ativo. Inexistente responde **404**; inativo, **422**.
- A competência é normalizada para o primeiro dia do mês.
- Um lançamento pode nascer `pendente` ou já `pago`. Pago exige forma de pagamento; pendente não
  aceita forma.
- Lançamento já pago nasce com `pago_em` igual a hoje.
- **Só um recebimento pendente pode ser editado.** Pago e cancelado respondem **409**. O `PATCH` não
  muda status nem forma; para isso, use o pagamento ou o cancelamento.
- Registrar pagamento só vale para pendente: informa a forma e, opcionalmente, a data. A data não
  pode ser futura (**422**); sem data, vale hoje. Pagamento repetido ou em cancelado responde **409**.
- Cancelar só vale para pendente, com motivo opcional (até 255 caracteres). Pago e cancelado
  respondem **409**.
- O cancelamento não apaga a linha: o valor sai das cobranças e dos relatórios, mas o histórico
  permanece.

### Filtros e paginação

`GET /finance/receivables` aceita:

| Parâmetro | Efeito |
|---|---|
| `situacao` | `pendente` (vencimento hoje ou no futuro), `atrasado` (pendente e vencido), `pago` ou `cancelado` |
| `forma_pagamento` | filtra pela forma usada no pagamento |
| `busca` | parte do nome do paciente ou do procedimento |
| `competencia` | mês exato (a API normaliza para o primeiro dia) |
| `inicio` / `fim` | intervalo de competências |
| `ordem` | `desc` (padrão, vencimento mais recente) ou `asc` |
| `pagina` / `tamanho` | paginação opcional; sem `pagina`, devolve a lista completa |

A lista de pacientes cobráveis (`GET /finance/patients`) mostra só pacientes ativos, inclusive os
cadastrados sem email, e aceita busca por nome ou email (até 100 resultados).

## Visão geral

`GET /finance/overview?competencia=AAAA-MM-01` resume o mês escolhido (padrão: mês atual):

- **Recebido**: soma dos pagos com competência no mês.
- **A receber**: soma de todos os pendentes, de qualquer competência.
- **Em atraso**: pendentes com vencimento no passado.
- **Ticket médio**: recebido dividido pela quantidade de pagos no mês.
- **Variação**: comparação percentual com o mês anterior; nula quando não há base.
- **Série**: os últimos seis meses de recebimentos pagos.
- **Formas**: participação de cada forma no recebido do mês.
- **Próximos vencimentos**: até quatro pendentes com vencimento a partir de hoje.
- **Últimos recebimentos**: até quatro pagos, do pagamento mais recente para o mais antigo.

## Relatórios

`GET /finance/reports?inicio=&fim=` usa competências. Sem parâmetros, cobre os **últimos seis
meses** terminando no mês atual; início depois do fim responde **422**.

- **Receita total**: recebimentos pagos no período.
- **Receita anterior**: período anterior de mesmo tamanho, para a variação percentual.
- **Atendimentos**: quantidade de recebimentos pagos.
- **Ticket médio**: receita dividida pelos atendimentos.
- **Receita por procedimento** e **por paciente**: somente pagos, em ordem decrescente de valor.
- **Formas de pagamento**: participação de cada forma na receita do período.
- **Inadimplência**: soma de **todos** os pendentes vencidos, não só os do período. O percentual é
  essa soma dividida pela receita do período. A lista de inadimplentes traz paciente, procedimento,
  vencimento, valor e dias em atraso.

A tela oferece períodos prontos (este mês, últimos 3 meses, últimos 6 meses, este ano), exportação
CSV da receita por procedimento e impressão/PDF pelo navegador. O cabeçalho da tela também exporta
**todos os recebimentos** em CSV.

## Telas

A página tem quatro abas, e a aba ativa fica na URL (`/financeiro?aba=recebimentos`), para abrir e
recarregar direto:

| Aba | Conteúdo |
|---|---|
| **Visão geral** | Indicadores do mês, aviso de atraso com atalho para a lista filtrada, gráfico dos últimos seis meses, formas de pagamento, próximos vencimentos e últimos recebimentos |
| **Recebimentos** | Tabela paginada com busca, filtros por situação, forma e período; ações de registrar pagamento, editar e cancelar nos pendentes |
| **Tabela de preços** | Procedimentos ativos e inativos, valor, duração, usos, criação, edição, ativação e exclusão |
| **Relatórios** | Indicadores, receita por procedimento, formas, receita por paciente e inadimplência |

As ações abrem janelas próprias: **Lançar receita** (criar ou editar), **Registrar pagamento** e
**Cancelar recebimento**. A tela usa os componentes e tokens de [DESIGN.md](../frontend/DESIGN.md);
as abas seguem o padrão de módulo, com o mesmo dado visto de ângulos diferentes. As abas se
atualizam por polling de 30 s, e concluir uma ação atualiza todas.

## API

Todas as rotas exigem o médico e ficam sob `/finance`. O contrato completo está em
[api.md](api.md#financeiro-médico).

| Método | Rota | O que faz |
|---|---|---|
| GET | `/finance/overview` | visão do mês |
| GET | `/finance/reports` | relatório do período |
| GET | `/finance/patients` | pacientes que podem receber lançamento |
| GET | `/finance/procedures` | tabela de preços |
| POST | `/finance/procedures` | cria procedimento |
| PATCH | `/finance/procedures/{id}` | edita ou ativa/desativa |
| DELETE | `/finance/procedures/{id}` | exclui procedimento nunca usado |
| GET | `/finance/receivables` | contas a receber, com filtros e paginação |
| POST | `/finance/receivables` | lança receita |
| PATCH | `/finance/receivables/{id}` | edita lançamento pendente |
| POST | `/finance/receivables/{id}/payment` | registra pagamento |
| POST | `/finance/receivables/{id}/cancellation` | cancela lançamento pendente |

## Onde isso está no código

| Peça | Arquivo |
|---|---|
| Modelos | `backend/app/models/financeiro.py` |
| Regras e agregações | `backend/app/services/financeiro.py` |
| Rotas | `backend/app/controllers/financeiro.py` |
| Contratos | `backend/app/views/financeiro.py` |
| Migrações | `backend/alembic/versions/2026_12_01_2240-e5f1a7c2b9d4_financeiro.py` (tabelas) e `2026_12_02_1600-a9c4e2f1b8d3_motivo_cancelamento_recebimento.py` (motivo) |
| Testes | `backend/tests/test_financeiro.py` |
| Página | `frontend/src/features/Financeiro/pages/Financeiro.jsx` |
| Abas e janelas | `frontend/src/features/Financeiro/components/` |
| Acesso à API | `frontend/src/services/data/financeiro.js` |
| Estilos da área | `frontend/src/features/Financeiro/estilosFinanceiro.js` |

O head atual do Alembic é `a9c4e2f1b8d3`; rode `alembic upgrade head` na pasta `backend` antes de
usar o módulo.
