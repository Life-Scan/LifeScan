# LifeScan: autenticação e autorização

Duas perguntas separadas: **quem é você** (autenticação) e **o que você alcança** (autorização).
Nenhuma das duas é decidida no frontend — o cliente esconde botões por conveniência, mas a regra
vive no backend.

## Identidade

- **Senha:** `bcrypt` com custo `BCRYPT_ROUNDS` (padrão 12). O banco guarda só o hash.
- **Sessão:** JWT **HS256** com validade de `JWT_EXPIRE_MINUTES` (padrão 480). Vai no header
  `Authorization: Bearer <token>`.
- **Sem cadastro público:** o médico é criado por script na instalação; ele cria as demais contas.
- **Senha provisória:** gerada pelo sistema, guardada como hash, com validade própria — 7 dias para
  conta nova (`ACCESS_PASSWORD_DAYS`) e 60 minutos para "esqueci minha senha"
  (`RESET_PASSWORD_MINUTES`). Enquanto `deve_trocar_senha` for verdadeiro, as rotas do sistema
  respondem **403**; só `/auth/me`, `/auth/set-password` e `/auth/consentimento` continuam
  acessíveis, porque existem justamente para esse momento.
- **Conta desativada** ou usuário do token que não existe mais: **401**.

Todas as recusas de identidade são **401** com `WWW-Authenticate: Bearer` e mensagem em português
("Não autenticado", "Sessão expirada", "Token de acesso inválido"). O frontend trata 401 como
"volte para o login".

## Autorização em duas camadas

1. **Tipo de usuário** — `exigir_tipo(...)` responde **403** ("Ação permitida apenas para: …").
   É a camada grossa: médico, paciente, parceiro ou colaborador.
2. **Vínculo com o acompanhamento** — `carregar_acompanhamento_com_acesso(...)` decide se aquele
   usuário pode ver aquele acompanhamento. É a camada fina, e é onde mora o risco real.

| Quem | Como o vínculo é resolvido |
|---|---|
| Médico | é o `medico_id` do acompanhamento |
| Paciente | é o `paciente_id` do acompanhamento |
| Parceiro | existe linha em `acompanhamento_parceiros` ligando o parceiro àquele acompanhamento |
| Colaborador | não tem vínculo nenhum — só a agenda |

O parceiro atribuído entra apenas nas rotas marcadas com `permitir_parceiro=True`: anamnese,
documentos e arquivos. Nas demais (consultas, solicitações, linha do tempo) ele recebe **403** com
"Parceiros têm acesso apenas à anamnese do paciente e aos próprios envios."

## Matriz de acesso

| Recurso | Médico | Paciente | Parceiro atribuído | Colaborador |
|---|---|---|---|---|
| Acompanhamento (ver) | sim | o próprio | sim (só o cabeçalho) | 403 |
| Passo e status do acompanhamento | sim | não | não | não |
| Parceiros do acompanhamento (ver) | sim | sim | não | não |
| Parceiros do acompanhamento (atribuir / remover) | sim | não | não | não |
| Anamnese (ver) | sim | a própria | sim | 403 |
| Anamnese (gravar) | sim (`PUT`) | só dados básicos (`PATCH`) | não | não |
| Consultas (ver / registrar) | sim / sim | sim / não | 403 | 403 |
| Solicitações (criar, concluir, cancelar) | sim | não | não | não |
| Solicitações (ver) | todas | todas do acompanhamento | só as destinadas a ele | 403 |
| Documentos (enviar) | sim | sim | sim | 403 |
| Documentos (ver) | todos | todos | só os próprios envios | 403 |
| Documentos (editar / excluir) | qualquer | não | só os próprios envios | não |
| Documentos (revisar) | sim | não | não | não |
| Arquivos (baixar) | sim | sim | só os próprios envios | 403 |
| Linha do tempo | sim | sim | 403 | 403 |
| Painel de pendências | o do médico | o do paciente | o do parceiro | vazio |
| Agenda (gerenciar) | sim | não | não | sim |
| Agenda (ver) | tudo | só as próprias consultas | não | tudo |
| Financeiro (preços, recebimentos, relatórios) | sim | 403 | 403 | 403 |
| Contas (criar, editar, excluir) | sim | não | não | não |
| Verificação de qualidade da foto | qualquer usuário com a senha já definida | | | |

O financeiro é exclusivo do médico: o colaborador cuida da agenda, não da receita. A regra fica em
`exigir_tipo(TipoUsuario.medico)`, no router do financeiro.

A anamnese é a exceção deliberada: continua editável com o acompanhamento encerrado, porque é o
registro clínico do paciente. As demais escritas em acompanhamento encerrado respondem **409**.

## 403 ou 404: a regra

A escolha não é decorativa — ela decide quanta informação vaza.

| Situação | Resposta | Por quê |
|---|---|---|
| Acompanhamento inexistente | **404** | não existe nada a esconder |
| Acompanhamento existente, sem vínculo | **403** | o usuário já sabe que ele existe (está na lista dele ou foi digitado) |
| Documento/solicitação/arquivo inexistente | **404** | o `id` não existe |
| Documento/solicitação/arquivo de acompanhamento sem vínculo | **403** | o recurso é carregado pelo `id`, mas o acesso é conferido no acompanhamento |
| Parceiro abrindo documento de outra pessoa | **404** | o recurso "não existe" para ele: a listagem já o filtra |
| Paciente tentando editar documento | **403** | ele vê o documento; o problema é a ação |
| Parceiro baixando arquivo de outra pessoa | **403** | ele já enxerga o acompanhamento; o limite é o arquivo |

O padrão é: **negar pelo motivo mais próximo do que o usuário já sabe**. Quando o recurso é filtrado
da visão da pessoa (o parceiro não vê documentos alheios), ele recebe 404 — para ele o recurso não
existe. Quando a pessoa já enxerga o recurso ou o acompanhamento, o limite é a ação, e a resposta é 403.

## Consentimento e LGPD

- O paciente aceita o termo no primeiro acesso (`aceite_lgpd` em `/auth/set-password`).
- Consentimento **revogado** bloqueia novas gravações clínicas com **403**; o que já está gravado
  continua visível (guarda legal, CFM 1.821/2007).
- `GET /follow-ups/{id}/anamnesis/portabilidade` devolve tudo o que o sistema guarda do titular
  (anamnese, consentimentos e acessos).
- Cada leitura ou escrita da anamnese gera um registro em `registros_acesso`, pseudônimo e sem FK:
  ele sobrevive à exclusão da conta.

## Onde isso está no código

| Peça                   | Arquivo                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Hash, JWT              | `backend/app/core/seguranca.py`                                                            |
| Dependências de acesso | `backend/app/core/deps.py`                                                                 |
| Consentimento          | `backend/app/services/consentimento.py`                                                    |
| Registro de acesso     | `backend/app/services/registro_acesso.py`                                                  |
| Testes                 | `backend/tests/test_auth.py`, `test_parceiros.py`, `test_colaborador.py`, `test_cripta.py`, `test_financeiro.py` |
