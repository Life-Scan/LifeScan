# LifeScan: envio, download e exclusão de arquivos

O arquivo enviado por um usuário é a entrada mais hostil do sistema: pode vir com caminho no nome,
extensão trocada, tamanho mentido no `Content-Length` ou corpo vazio. O fluxo em
`backend/app/services/armazenamento.py` responde a cada um desses casos.

## O caminho de um upload

1. **Nome original** — `PurePath(nome.replace("\\", "/")).name.strip()[:255]`. Qualquer caminho que
   o navegador tenha enviado (`../../etc/passwd`, `C:\fotos\x.jpg`) é descartado; fica só o nome.
2. **Extensão** — em minúsculas, comparada com a whitelist. Fora dela: **415**.
3. **Tamanho** — três barreiras, nesta ordem:
   - o frontend recusa antes de enviar, com `VITE_MAX_UPLOAD_MB` (feedback rápido, não é segurança);
   - um middleware lê o `Content-Length` e recusa com **413** antes de ler o corpo, com
     `MAX_UPLOAD_MB` + 1 MB de folga para os campos do `multipart`;
   - o conteúdo é gravado **em blocos de 1 MB**, somando o tamanho real. Se passar do limite, o
     arquivo parcial é apagado e a resposta é **413** — o `Content-Length` pode mentir, a soma não.
4. **Vazio** — zero byte: **422**.
5. **Nome em disco** — `uuid4().hex` + extensão. O nome do usuário nunca vira nome de arquivo, então
   não há colisão nem caminho previsível.
6. **Metadados** — a tabela `arquivos` guarda `acompanhamento_id`, `nome_original`,
   `nome_armazenado`, `tipo_mime`, `tamanho_bytes`, `enviado_por_id` e `criado_em`. O
   `acompanhamento_id` fica ali de propósito: o download verifica o acesso sem passar pelo documento.

## Formatos aceitos

| Extensão | MIME gravado |
|---|---|
| `pdf` | `application/pdf` |
| `png` | `image/png` |
| `jpg`, `jpeg` | `image/jpeg` |
| `webp` | `image/webp` |
| `dcm` | `application/dicom` |
| `txt` | `text/plain` |
| `docx` | `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |

A extensão define o MIME; o conteúdo **não é inspecionado**. Um `.pdf` que não é PDF é gravado como
PDF e falha ao abrir no navegador — o sistema não tenta adivinhar nem converter.

## Disco e banco não divergem

`salvar_upload` grava o arquivo e devolve o objeto **sem commit**. Quem chamou adiciona à sessão,
faz `flush` (para o documento ter `arquivo_id`) e chama `confirmar_ou_remover(sessao, arquivo)`:

- commit OK → arquivo e registro ficam;
- commit falhou → `rollback` **e** `remover_do_disco`, e o erro sobe.

Na exclusão a ordem é a inversa: o registro sai no commit e **só depois** o arquivo é apagado. Se o
commit falhar, o arquivo continua em disco junto com o registro — o par nunca fica pela metade.

## Download

`GET /files/{id}/download` é autenticado e não é um link público:

1. carrega o arquivo (404 se não existe);
2. verifica o acesso ao acompanhamento (403 se não tem vínculo);
3. o parceiro só baixa os arquivos que ele mesmo enviou (403);
4. se o registro existe mas o arquivo sumiu do disco: 404 "no servidor".

A resposta é um `FileResponse` com o `nome_original` no `Content-Disposition` (o CORS expõe esse
header para o frontend conseguir salvar com o nome certo). `?inline=true` troca `attachment` por
`inline`, para visualizar PDF e imagem no navegador em vez de baixar.

## Exclusão de documento

`DELETE /documents/{id}` remove o documento, o arquivo e, se aquele era o último envio que atendia
uma solicitação, reabre a solicitação (`pendente`). Só vale em acompanhamento ativo — encerrado
responde **409**.

## O que o sistema não faz

- **Não varre conteúdo** (antivírus, macro, PDF malicioso). A defesa é a whitelist, o tamanho e o
  download autenticado; um antivírus é evolução, não parte do escopo.
- **Não converte nem redimensiona** imagens: o arquivo é gravado como chegou. A verificação de
  qualidade da foto (componente de IA) lê a imagem em memória e não altera o arquivo.
- **Não serve arquivos por caminho**: não existe rota que receba nome de arquivo, só `id` numérico.

## Onde isso está no código

| Peça | Arquivo |
|---|---|
| Validação e gravação | `backend/app/services/armazenamento.py` |
| Middleware de tamanho e CORS | `backend/app/main.py` |
| Envio e exclusão de documento | `backend/app/controllers/documentos.py` |
| Download | `backend/app/controllers/arquivos.py` |
| Modelo | `backend/app/models/arquivo.py` |
| Testes | `backend/tests/test_documentos.py`, `test_documentos_edicao.py` |
