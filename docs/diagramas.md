# LifeScan: diagramas

Diagramas em [Mermaid](https://mermaid.js.org), refletindo o sistema como está implementado.
O GitHub mostra os diagramas desenhados; as mesmas figuras estão em imagem na pasta
[`diagramas/`](diagramas/).

## Diagrama de classes

No modelo conceitual, Médico, Paciente, Parceiro e Colaborador são especializações de Usuário. No
banco, as quatro ficam em uma única tabela (`usuarios`), diferenciadas por `tipo_usuario`.

- `senha_hash` fica vazio até o primeiro acesso; até lá vale a senha provisória enviada por email.
- `definirSenha` só existe logo depois de entrar com a senha provisória.
- `excluirPaciente` só vale para paciente desativado e sem histórico; com histórico, a conta fica desativada.

![Diagrama de classes](diagramas/classes.png)

```mermaid
classDiagram
    direction LR

    class Usuario {
        +int id
        +TipoUsuario tipo_usuario
        +str nome
        +str email
        +str profissao
        +str senha_hash
        +str senha_provisoria_hash
        +datetime senha_provisoria_expira_em
        +bool deve_trocar_senha
        +bool ativo
        +datetime ultimo_login_em
        +datetime criado_em
        +entrar(email, senha)
        +definirSenha(nova_senha)
        +pedirSenhaProvisoria()
    }
    note for Usuario "profissao é obrigatória para médico e parceiro"

    class Medico {
        +criarConta(tipo, nome, email, profissao)
        +editarConta(usuario, nome, email, profissao)
        +reenviarAcesso(usuario)
        +ativarOuDesativar(usuario)
        +excluirPaciente(paciente)
        +abrirAcompanhamento(paciente)
        +alterarPasso(acompanhamento, passo)
        +encerrarOuReabrir(acompanhamento)
        +manterAnamnese(paciente)
        +atribuirParceiro(acompanhamento, parceiro)
        +removerParceiro(acompanhamento, parceiro)
        +registrarConsulta(acompanhamento, dados)
        +criarSolicitacao(acompanhamento, destinatario)
        +concluirOuCancelar(solicitacao)
        +revisarDocumento(documento, observacao)
        +agendarConsulta(acompanhamento, data_hora)
        +remarcarConsulta(agendamento, data_hora)
        +cancelarConsulta(agendamento)
        +registrarSituacao(agendamento, situacao)
    }
    class Paciente {
        +verAcompanhamento()
        +verAnamnese()
        +verLinhaDoTempo()
        +verPendencias()
        +enviarDocumento(acompanhamento, arquivo)
    }
    class Parceiro {
        +listarPacientesAtribuidos()
        +verAnamnese(paciente)
        +verSolicitacoesParaMim()
        +enviarDocumento(acompanhamento, arquivo)
    }
    class Colaborador {
        +verAgenda()
        +agendarConsulta(acompanhamento, data_hora)
        +remarcarConsulta(agendamento, data_hora)
        +cancelarConsulta(agendamento)
        +registrarSituacao(agendamento, situacao)
    }

    class Anamnese {
        +int id
        +date data_nascimento
        +Sexo sexo
        +int altura_cm
        +decimal peso_kg
        +str diagnosticos
        +str alergias
        +str medicamentos_em_uso
        +str restricoes
        +str objetivos
        +str observacoes
        +datetime atualizado_em
        +idade() int
    }
    class Acompanhamento {
        +int id
        +str titulo
        +str descricao
        +PassoAcompanhamento passo_atual
        +StatusAcompanhamento status
        +datetime criado_em
        +datetime atualizado_em
        +encerrado() bool
        +resumoPendencias(usuario)
    }
    class AtribuicaoParceiro {
        +int id
        +datetime criado_em
    }
    class Consulta {
        +int id
        +TipoConsulta tipo
        +datetime data
        +str anotacoes
        +datetime criado_em
    }
    class Prescricao {
        +int id
        +str descricao
        +str dosagem
        +str instrucoes
    }
    class Solicitacao {
        +int id
        +TipoSolicitacao tipo
        +str descricao
        +datetime prazo
        +StatusSolicitacao status
        +datetime atendida_em
        +datetime criado_em
        +vencida() bool
    }
    class Documento {
        +int id
        +CategoriaDocumento categoria
        +str titulo
        +StatusDocumento status
        +str observacao_revisao
        +datetime revisado_em
        +datetime criado_em
    }
    class Arquivo {
        +int id
        +str nome_original
        +str nome_armazenado
        +str tipo_mime
        +int tamanho_bytes
        +datetime criado_em
    }
    class Agendamento {
        +int id
        +datetime data_hora
        +StatusAgendamento status
        +str observacao
        +datetime criado_em
        +datetime atualizado_em
    }
    class Consentimento {
        +int id
        +str finalidade
        +str versao_termo
        +datetime concedido_em
        +datetime revogado_em
        +str ip_aceite
    }
    class RegistroAcesso {
        +int id
        +int usuario_id
        +str tipo_usuario
        +int acompanhamento_id
        +str acao
        +datetime ocorreu_em
    }
    note for RegistroAcesso "pseudônimo: sem FK para usuarios"

    Usuario <|-- Medico
    Usuario <|-- Paciente
    Usuario <|-- Parceiro
    Usuario <|-- Colaborador

    Medico "1" --> "0..*" Usuario : cria a conta
    Paciente "1" --> "0..1" Anamnese : tem
    Medico "1" --> "0..*" Acompanhamento : conduz
    Paciente "1" --> "0..1" Acompanhamento : acompanhado em
    Acompanhamento "1" *-- "0..*" AtribuicaoParceiro
    Parceiro "1" --> "0..*" AtribuicaoParceiro : atua em
    Acompanhamento "1" *-- "0..*" Consulta
    Consulta "1" *-- "0..*" Prescricao
    Acompanhamento "1" *-- "0..*" Solicitacao
    Acompanhamento "1" *-- "0..*" Documento
    Solicitacao "0..*" --> "1" Usuario : destinatário
    Documento "0..*" --> "0..1" Solicitacao : atende
    Documento "1" --> "1" Arquivo
    Documento "0..*" --> "1" Usuario : enviado por
    Acompanhamento "1" *-- "0..*" Arquivo
    Arquivo "0..*" --> "1" Usuario : enviado por
    Acompanhamento "1" *-- "0..*" Agendamento
    Usuario "1" --> "0..*" Agendamento : cria
    Usuario "1" --> "0..*" Consentimento : aceita (paciente)
    Acompanhamento "1" ..> "0..*" RegistroAcesso : audita
```

Enumerações usadas nos atributos:

| Enumeração | Valores |
|---|---|
| `TipoUsuario` | `medico`, `paciente`, `parceiro`, `colaborador` |
| `PassoAcompanhamento` | `consulta`, `exame`, `retorno` |
| `StatusAcompanhamento` | `ativo`, `encerrado` |
| `Sexo` | `masculino`, `feminino`, `outro` |
| `TipoConsulta` | `consulta`, `retorno` |
| `StatusSolicitacao` | `pendente`, `atendida`, `cancelada` |
| `StatusDocumento` | `enviado`, `revisado` |
| `StatusAgendamento` | `agendada`, `realizada`, `cancelada`, `faltou` |
| `TipoSolicitacao` | `exame`, `consulta_extra`, `orientacao_profissional`, `outro` |
| `CategoriaDocumento` | `exame`, `laudo`, `plano_alimentar`, `plano_treino`, `orientacao`, `outro` |

## Diagrama ER

Corresponde às tabelas criadas pelas migrações do Alembic.

![Diagrama ER](diagramas/er.png)

```mermaid
erDiagram
    USUARIOS {
        int id PK
        enum tipo_usuario "medico | paciente | parceiro | colaborador"
        varchar nome
        varchar email UK
        varchar profissao "NULL para paciente e colaborador (CHECK)"
        varchar senha_hash "NULL até o primeiro acesso"
        varchar senha_provisoria_hash "NULL"
        datetime senha_provisoria_expira_em "NULL"
        boolean deve_trocar_senha
        boolean ativo
        datetime ultimo_login_em "NULL"
        datetime criado_em
    }
    ANAMNESES {
        int id PK
        int paciente_id FK,UK "uma anamnese por paciente"
        date data_nascimento "NULL"
        enum sexo "masculino | feminino | outro"
        int altura_cm "NULL"
        decimal peso_kg "NULL"
        text diagnosticos "NULL"
        text alergias "NULL"
        text medicamentos_em_uso "NULL"
        text restricoes "NULL"
        text objetivos "NULL"
        text observacoes "NULL"
        datetime atualizado_em
    }
    ACOMPANHAMENTOS {
        int id PK
        int medico_id FK
        int paciente_id FK,UK "um acompanhamento por paciente"
        varchar titulo
        text descricao "NULL"
        enum passo_atual "consulta | exame | retorno"
        enum status "ativo | encerrado"
        datetime criado_em
        datetime atualizado_em
    }
    ACOMPANHAMENTO_PARCEIROS {
        int id PK
        int acompanhamento_id FK "único junto com parceiro_id"
        int parceiro_id FK
        datetime criado_em
    }
    CONSULTAS {
        int id PK
        int acompanhamento_id FK
        enum tipo "consulta | retorno"
        datetime data
        text anotacoes "NULL"
        datetime criado_em
    }
    PRESCRICOES {
        int id PK
        int consulta_id FK
        varchar descricao
        varchar dosagem "NULL"
        text instrucoes "NULL"
    }
    SOLICITACOES {
        int id PK
        int acompanhamento_id FK
        int destinatario_id FK "paciente ou parceiro atribuído"
        enum tipo "exame | consulta_extra | orientacao_profissional | outro"
        text descricao
        datetime prazo
        enum status "pendente | atendida | cancelada"
        datetime atendida_em "NULL"
        datetime criado_em
    }
    DOCUMENTOS {
        int id PK
        int acompanhamento_id FK
        int solicitacao_id FK "NULL"
        int enviado_por_id FK
        int arquivo_id FK
        enum categoria "exame | laudo | plano_alimentar | plano_treino | orientacao | outro"
        varchar titulo
        enum status "enviado | revisado"
        text observacao_revisao "NULL"
        datetime revisado_em "NULL"
        datetime criado_em
    }
    ARQUIVOS {
        int id PK
        int acompanhamento_id FK
        varchar nome_original
        varchar nome_armazenado UK
        varchar tipo_mime
        bigint tamanho_bytes
        int enviado_por_id FK
        datetime criado_em
    }
    AGENDAMENTOS {
        int id PK
        int acompanhamento_id FK
        datetime data_hora
        enum status "agendada | realizada | cancelada | faltou"
        varchar observacao "NULL"
        int criado_por_id FK
        datetime criado_em
        datetime atualizado_em
    }
    CONSENTIMENTOS {
        int id PK
        int usuario_id FK
        varchar finalidade
        varchar versao_termo
        datetime concedido_em
        datetime revogado_em "NULL"
        varchar ip_aceite "NULL"
    }
    REGISTROS_ACESSO {
        int id PK
        int usuario_id "sem FK"
        varchar tipo_usuario
        int acompanhamento_id "sem FK"
        varchar acao "leitura | escrita"
        datetime ocorreu_em
    }

    USUARIOS ||--o| ANAMNESES : "tem (paciente)"
    USUARIOS ||--o{ ACOMPANHAMENTOS : "conduz (médico)"
    USUARIOS ||--o| ACOMPANHAMENTOS : "é acompanhado (paciente)"
    ACOMPANHAMENTOS ||--o{ ACOMPANHAMENTO_PARCEIROS : "tem"
    USUARIOS ||--o{ ACOMPANHAMENTO_PARCEIROS : "atua (parceiro)"
    ACOMPANHAMENTOS ||--o{ CONSULTAS : "tem"
    CONSULTAS ||--o{ PRESCRICOES : "tem"
    ACOMPANHAMENTOS ||--o{ SOLICITACOES : "tem"
    USUARIOS ||--o{ SOLICITACOES : "é destinatário"
    ACOMPANHAMENTOS ||--o{ DOCUMENTOS : "tem"
    SOLICITACOES |o--o{ DOCUMENTOS : "é atendida por"
    USUARIOS ||--o{ DOCUMENTOS : "envia"
    ARQUIVOS ||--|| DOCUMENTOS : "conteúdo"
    ACOMPANHAMENTOS ||--o{ ARQUIVOS : "guarda"
    USUARIOS ||--o{ ARQUIVOS : "envia (arquivo)"
    ACOMPANHAMENTOS ||--o{ AGENDAMENTOS : "tem"
    USUARIOS ||--o{ AGENDAMENTOS : "cria"
    USUARIOS ||--o{ CONSENTIMENTOS : "aceita (paciente)"
```

`registros_acesso` não tem chave estrangeira: guarda só o id e o tipo do usuário, para a trilha
sobreviver à exclusão da conta.

## Diagrama de casos de uso

O Mermaid não tem um tipo próprio para casos de uso; o fluxograma abaixo segue o mesmo formato.
O médico fica à esquerda; paciente, parceiro e colaborador, à direita. O paciente não tem o UC20,
e o parceiro não tem o UC15 (ele não vê a linha do tempo, as consultas nem os documentos de outras
pessoas). No UC24, o parceiro só visualiza e baixa os documentos que ele mesmo enviou. O UC23 só
vale para paciente desativado e sem histórico. O colaborador só tem a agenda (UC25 a UC29) e não
acessa acompanhamentos.

![Diagrama de casos de uso](diagramas/casos-de-uso.png)

```mermaid
flowchart LR
    M["👤 Médico"]

        subgraph Senha["Primeiro acesso e senha"]
            direction TB
            UC02(["UC02 Definir senha no primeiro acesso"])
            UC03(["UC03 Recuperar senha esquecida"])
        end

        subgraph Gestao["Gestão (só o médico)"]
            direction TB
            UC04(["UC04 Criar conta de paciente, parceiro ou colaborador"])
            UC05(["UC05 Reenviar acesso"])
            UC06(["UC06 Ativar / desativar conta"])
            UC22(["UC22 Editar conta (nome, email, profissão)"])
            UC23(["UC23 Excluir paciente desativado"])
            UC07(["UC07 Abrir acompanhamento"])
            UC08(["UC08 Alterar passo / encerrar ou reabrir acompanhamento"])
            UC09(["UC09 Manter anamnese do paciente"])
            UC10(["UC10 Atribuir ou remover parceiro"])
            UC11(["UC11 Registrar consulta e prescrições"])
            UC12(["UC12 Criar solicitação com prazo"])
            UC13(["UC13 Concluir / cancelar solicitação"])
            UC14(["UC14 Revisar documento"])
        end

        subgraph Agenda["Agenda (médico e colaborador)"]
            direction TB
            UC25(["UC25 Ver agenda de consultas"])
            UC26(["UC26 Agendar consulta"])
            UC27(["UC27 Remarcar consulta"])
            UC28(["UC28 Cancelar consulta"])
            UC29(["UC29 Registrar consulta realizada ou falta"])
        end

        subgraph Comum["Uso do dia a dia"]
            direction TB
            UC01(["UC01 Entrar no sistema"])
            UC15(["UC15 Ver acompanhamento e linha do tempo"])
            UC16(["UC16 Ver anamnese do paciente"])
            UC17(["UC17 Enviar documento"])
            UC24(["UC24 Visualizar e baixar documento"])
            UC18(["UC18 Atender solicitação com um envio"])
            UC19(["UC19 Ver painel de pendências"])
            UC20(["UC20 Ver pacientes atribuídos"])
        end

        UC21(["Enviar email com a senha provisória"])

    P["👤 Paciente"]
    R["👤 Parceiro"]
    C["👤 Colaborador"]
    E["✉️ Serviço de email (Brevo)"]

    M --- UC04 & UC05 & UC06 & UC22 & UC23 & UC07 & UC08 & UC09 & UC10 & UC11 & UC12 & UC13 & UC14
    M --- UC01 & UC15 & UC16 & UC17 & UC24 & UC18 & UC19
    M --- UC25 & UC26 & UC27 & UC28 & UC29

    UC01 & UC15 & UC16 & UC17 & UC24 & UC18 & UC19 --- P
    UC01 & UC16 & UC17 & UC24 & UC18 & UC19 & UC20 --- R
    UC01 & UC25 & UC26 & UC27 & UC28 & UC29 --- C
    UC02 & UC03 --- P
    UC02 & UC03 --- R
    UC02 & UC03 --- C

    UC04 -.->|include| UC21
    UC05 -.->|include| UC21
    UC03 -.->|include| UC21
    UC21 --- E
```
