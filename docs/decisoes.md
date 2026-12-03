# LifeScan: decisões de arquitetura

Registro curto das decisões que explicam **por que** o sistema é assim. Cada item tem o contexto, a
escolha e o custo que ela traz. O que está implementado aparece em [projeto.md](projeto.md); aqui
fica o raciocínio.

## 1. Monólito modular em camadas, com SPA separada

**Contexto:** um sistema pequeno, com equipe reduzida e prazo curto.

**Decisão:** um único backend FastAPI dividido em `routers → services → models`, com `schemas`
Pydantic como contrato e `core` para configuração e dependências. O frontend é uma SPA React que
consome a API por HTTP.

**Por quê:** microsserviços trariam rede, deploy e consistência distribuída para um problema que não
os pede. A separação dá o benefício que importa: o service não conhece HTTP, o schema é o contrato
único e o frontend consome a mesma API que o Swagger descreve. Foi isso que permitiu trocar a lógica
de IA sem tocar em rota nenhuma.

**Custo aceito:** um único processo e um único banco; escalar é vertical. Se o sistema crescer, o
corte natural é por área (documentos, agenda), não por camada.

## 2. Regras com limiares, não aprendizado de máquina

**Contexto:** verificar se a foto de um documento está legível, com dados sintéticos e sem GPU.

**Decisão:** seis indicadores de computação visual clássica (OpenCV) e regras de decisão ordenadas.

**Por quê:** com 200 imagens, um classificador treinado decoraria o conjunto. As regras são
auditáveis — cada resposta tem um motivo que se explica ao usuário e se discute no relatório. A
"confiança" é a distância normalizada ao limiar, não uma probabilidade: ela mede margem, não certeza
estatística.

**Custo aceito:** fronteiras lineares. Uma foto que falha em dois eixos ao mesmo tempo recebe só o
primeiro aviso (a ordem das regras decide). Documentado em [ia-legibilidade.md](ia-legibilidade.md).

## 3. Calibração offline, com o modelo versionado em JSON

**Contexto:** o componente precisa de limiares numéricos e o backend precisa ser previsível.

**Decisão:** `ai-model/scripts/calibrar.py` roda fora da aplicação, grava
`ai-model/models/limiares.json` (limiares + métricas + semente + data) e o backend **apenas lê** esse
arquivo. Nada é treinado em execução.

**Por quê:** o comportamento em produção fica reproduzível e auditável; a calibração pode ser
refeita sem reiniciar o servidor; o frontend nunca acessa o modelo.

**Custo aceito:** o arquivo é um artefato que pode divergir do código se alguém esquecer de
recalibrar. A mitigação é registrar as métricas dentro do próprio JSON e manter o `calibrar.py`
determinístico (semente 42).

## 4. 404 ou 403 conforme o que o usuário já sabe

**Contexto:** negar acesso sem revelar a existência de recursos de outros pacientes.

**Decisão:** acompanhamento inexistente → 404; existente sem vínculo → 403; recurso filtrado da visão
do usuário (documento de outra pessoa para o parceiro) → 404; ação proibida sobre recurso visível → 403.

**Por quê:** o código de status é uma decisão de privacidade. Quem não deveria saber que o recurso
existe recebe 404; quem já enxerga o recurso ou o acompanhamento recebe 403 com a explicação.

**Custo aceito:** a regra não é uniforme, então precisa estar escrita — está em
[autorizacao.md](autorizacao.md), com a matriz de acesso.

## 5. Paginação opcional

**Contexto:** as listas cresceram e os seletores do frontend esperavam arrays.

**Decisão:** `pagina` é opcional. Sem ela, a rota devolve a lista completa; com ela, devolve
`{itens, pagina, tamanho, total, paginas}` e limita a página pedida ao máximo existente.

**Por quê:** permitiu paginar as telas de trabalho sem quebrar os seletores que já existiam, e sem
versão nova de rota. O limite silencioso evita 404 por página fora do intervalo quando um registro é
apagado entre duas requisições.

**Custo aceito:** duas formas de resposta no mesmo `response_model`. O frontend precisa saber qual
espera — está resolvido na camada `api/`.

## 6. Linha do tempo com `UNION ALL` no banco

**Contexto:** eventos de três tabelas (consultas, solicitações, documentos) numa ordem só, paginada.

**Decisão:** um `UNION ALL` com `(data, ordem_do_tipo, id)` descobre **quais** registros caem na
página; só os objetos completos desses IDs são carregados, com `selectinload`; a ordenação final
repete a mesma chave em memória.

**Por quê:** paginar em Python exigiria carregar o histórico inteiro. O desempate por tipo torna a
ordem determinística quando dois eventos têm o mesmo instante.

**Custo aceito:** uma consulta a mais e a necessidade de manter a chave de ordenação idêntica nos
dois lugares. Detalhes em [paginacao.md](paginacao.md).

## 7. Criptografia na aplicação, não no banco

**Contexto:** textos clínicos da anamnese são dados sensíveis (LGPD, art. 46).

**Decisão:** um tipo de coluna próprio (`backend/app/db/cripta.py`) cifra com **Fernet** antes de
gravar e decifra na leitura. O banco só vê tokens.

**Por quê:** a chave fica no `.env`, separada do banco e do backup. Quem tiver um dump do MySQL não
lê diagnósticos. O código de negócio continua lidando com strings normais.

**Custo aceito:** não dá para filtrar ou ordenar por esses campos no SQL, e a rotação da chave exige
re-gravar os registros. Detalhes em [lgpd.md](lgpd.md).

## 8. Senha provisória em vez de convite por token

**Contexto:** não há cadastro público; o médico cria as contas.

**Decisão:** o sistema gera uma senha provisória, guarda só o hash com validade (7 dias para conta
nova, 60 minutos para redefinição) e envia por email. O primeiro acesso obriga a troca.

**Por quê:** uma tabela de convites seria mais uma entidade, mais um estado e mais um link para
expirar. A senha provisória reutiliza o mesmo fluxo de login e o mesmo hash.

**Custo aceito:** a senha trafega por email (canal externo) e o sistema depende do envio funcionar.
O modo `console` resolve o desenvolvimento; o Brevo, a produção.

## 9. Documento e solicitação na mesma transação

**Contexto:** enviar um exame atende a solicitação que o pediu.

**Decisão:** validar a solicitação, gravar o arquivo, criar o documento e marcar a solicitação como
atendida no mesmo commit; se o commit falhar, o arquivo é apagado do disco.

**Por quê:** evita o estado em que a solicitação aparece atendida sem documento, ou o documento
existe sem baixar a pendência.

**Custo aceito:** a validação da solicitação precisa acontecer antes do upload, e a exclusão do
documento precisa saber reabrir a solicitação — as duas regras estão no router de documentos.

## 10. Polling de 30 s, não WebSocket

**Contexto:** médico e paciente olham a mesma tela em momentos diferentes.

**Decisão:** `useAtualizacaoPeriodica(buscar, 30000)` atualiza só o conteúdo aberto e pausa quando a
aba está oculta.

**Por quê:** atualização percebida sem infraestrutura de conexão persistente, reconexão e estado no
servidor. O custo por requisição é baixo (consultas paginadas).

**Custo aceito:** até 30 s de defasagem, e uma requisição periódica por aba aberta. Para tempo real
de verdade, WebSocket ou SSE seria o próximo passo.

## 11. A IA avisa, não bloqueia

**Contexto:** o componente erra em casos documentados (documento distante, prints).

**Decisão:** a rota devolve classe, motivo e confiança; o frontend mostra o aviso e mantém o botão de
envio habilitado.

**Por quê:** bloquear com um modelo calibrado em dados sintéticos trocaria um problema (foto ruim) por
outro pior (envio impossível). O usuário continua no controle, e a falha do componente não impede o
trabalho.

**Custo aceito:** fotos ruins ainda entram no sistema. O ganho é orientação, não garantia — e o
médico continua revisando todo documento.

## 12. Financeiro com valor copiado e atraso derivado

**Contexto:** a receita particular precisa de histórico estável e de uma tela que mostre atraso sem
depender de rotina agendada.

**Decisão:** o recebimento copia o valor combinado no lançamento; a tabela de preços só sugere o
padrão. O banco grava apenas `pendente`, `pago` e `cancelado`, e o atraso é calculado como pendente
com vencimento no passado. Recebimento pago ou cancelado não é editado, e procedimento já usado não
é excluído — só desativado.

**Por quê:** relatórios passados continuam reproduzíveis, uma mudança de preço não reescreve a
receita já registrada e não existe estado de atraso para ficar desatualizado. As ações finais também
impedem que um pagamento confirmado seja alterado por engano.

**Custo aceito:** corrigir um recebimento pago exige cancelar e lançar de novo (quando aplicável);
procedimentos antigos ficam cadastrados como inativos; e a inadimplência do relatório soma todos os
vencidos, não só os do período, com a receita do período como denominador.
