# LifeScan: verificação de legibilidade de fotos de documentos

Componente de Inteligência Artificial do LifeScan, no eixo **Computação Visual**. Este documento
descreve o que o componente faz, como funciona, de onde vêm os dados, os resultados obtidos, as
limitações e como reproduzir tudo. Ele serve de base para a seção de IA do relatório do projeto.

Além de avaliar a qualidade da captura, o componente **extrai o texto** dos documentos enviados —
texto nativo de TXT, DOCX e PDF digital, e OCR local de imagens e PDF escaneado (seção 8).

## 1. Problema e objetivo

No LifeScan, o paciente e os parceiros enviam fotos de documentos: exames, laudos, planos e
orientações. Muitas dessas fotos chegam borradas, escuras, pequenas ou tortas, e o médico só percebe
o problema ao abrir o arquivo. Nesse ponto, o paciente já saiu do consultório ou do laboratório e
precisa refazer o envio.

O componente avalia a foto **quando o texto do documento é lido**, no leitor de texto da aba de
documentos — não mais no momento em que o arquivo é escolhido. O aviso aparece só para quem tenta
extrair o texto, que é quando a qualidade da foto realmente importa. Exemplo:

> A foto está fora de foco. Segure o celular firme e tente novamente.

O aviso é **orientativo**: ele não bloqueia nada. O texto é devolvido mesmo com o aviso, porque um
falso positivo nunca deve impedir a leitura de um documento de saúde.

## 2. Classes

| Classe | Significado | Legível? | Como o aviso aparece |
|---|---|---|---|
| `boa` | Nítida, bem iluminada e com texto legível | Sim | Nenhum aviso |
| `torta` | Legível, mas o documento está inclinado | Sim | Dica, em azul (`info`) |
| `borrada` | Fora de foco | Não | Aviso, em amarelo (`alerta`) |
| `iluminacao` | Escura demais ou com brilho estourado | Não | Aviso, em amarelo |
| `baixa_resolucao` | Imagem pequena ou documento longe demais | Não | Aviso, em amarelo |

O backend define `legivel = classe in ("boa", "torta")`.

## 3. Como funciona

O componente não usa uma rede neural. Ele mede seis indicadores de qualidade da imagem com o OpenCV
e aplica regras de decisão cujos limiares foram **calibrados** num conjunto de treino. A escolha foi
deliberada: o problema é de qualidade de captura, e não de reconhecimento de conteúdo. Medidas
clássicas de visão computacional resolvem esse problema, são explicáveis (cada aviso aponta o
indicador responsável) e rodam no servidor sem GPU.

```mermaid
flowchart TD
    A["Usuário pede o texto<br/>de uma foto (JPG, PNG ou WEBP)"] --> B["GET /documents/{id}/text<br/>extrai o texto e mede a foto"]
    B --> C["Backend: decodifica e reduz a imagem"]
    C --> D["OpenCV mede 6 indicadores"]
    D --> E{"Regras com limiares calibrados<br/>(models/limiares.json)"}
    E -->|"1. brilho fora da faixa"| F1["iluminacao"]
    E -->|"2. resolução ou texto pequeno"| F2["baixa_resolucao"]
    E -->|"3. inclinação acima do máximo"| F3["torta"]
    E -->|"4. nitidez abaixo da mínima"| F4["borrada"]
    E -->|"5. nenhum problema"| F5["boa"]
    F1 & F2 & F3 & F4 & F5 --> G["Resposta: classe, motivo,<br/>confiança e indicadores"]
    G --> H["Frontend mostra o aviso<br/>junto do texto<br/>(leitura continua disponível)"]
```

### 3.1 Indicadores

| Indicador | Como é calculado | O que detecta |
|---|---|---|
| `nitidez` | Variância do operador Laplaciano | Foto fora de foco |
| `brilho` | Média dos tons de cinza (0 a 255) | Foto escura ou estourada |
| `contraste` | Desvio-padrão dos tons de cinza | Foto "apagada" (registrado, não decide classe) |
| `resolucao_px` | Menor lado da imagem original, em pixels | Imagem pequena |
| `altura_texto_relativa` | Altura mediana das faixas de texto ÷ altura da imagem | Documento longe demais |
| `angulo` | Inclinação mediana das faixas de texto, em graus | Documento torto |

As faixas de texto são encontradas por limiarização de Otsu, fechamento morfológico horizontal e
detecção de contornos. O script de calibração e o backend usam a **mesma fórmula**, para que o que
foi calibrado seja exatamente o que roda em produção.

### 3.2 Ordem das regras

1. Brilho fora da faixa → `iluminacao`.
2. Resolução baixa ou texto pequeno → `baixa_resolucao`.
3. Inclinação acima do máximo → `torta`.
4. Nitidez abaixo da mínima → `borrada`.
5. Nenhuma das anteriores → `boa`.

A ordem importa. A iluminação vem primeiro porque uma foto estourada também perde nitidez, e seria
classificada como borrada pelo motivo errado. A resolução vem antes da nitidez porque uma imagem
pequena não tem bordas suficientes para medir o foco.

A **confiança** (0 a 1) vem da distância entre o indicador decisivo e o seu limiar: quanto mais
longe do limite, maior a confiança.

### 3.3 Calibração

Os seis limiares (`nitidez_minima`, `brilho_minimo`, `brilho_maximo`, `resolucao_minima_px`,
`altura_texto_relativa_minima` e `angulo_maximo`) são calibrados por **busca coordenada** no conjunto
de treino. O script ajusta um limiar de cada vez, com os outros fixos, e mantém o que maximiza o
**F1 macro** das cinco classes. Faz isso em algumas passadas. A busca em grade completa foi
descartada porque seis limiares geram mais de 500 mil combinações.

Os candidatos de cada limiar são os **pontos médios entre valores vizinhos** observados no conjunto
de treino. Para uma regra de um limiar só, o ponto médio entre dois valores é a única escolha que
separa exatamente aqueles dois; o conjunto de pontos médios, portanto, cobre todas as partições
possíveis. Uma grade por quantis deixava buracos: no brilho, os quantis saltavam de 231,8 para 242,6
e nenhum candidato caía no vão onde estão as fotos estouradas (241 a 247), o que derrubava a
acurácia de teste para 83,3%.

O resultado fica em `ai-model/models/limiares.json`. O backend apenas lê esse arquivo: o modelo não
é treinado em execução, e o frontend nunca acessa o modelo.

## 4. Integração no sistema

| Camada | Onde | O que faz |
|---|---|---|
| Modelo | `ai-model/models/limiares.json` | Limiares calibrados e métricas da última calibração |
| Backend | `backend/app/services/qualidade_imagem.py` | Mede os indicadores e classifica |
| Backend | `POST /ai/verificar-qualidade` (`backend/app/controllers/ia.py`) | Recebe a foto (`multipart/form-data`, campo `arquivo`), exige login, respeita o limite de upload |
| Backend | `backend/app/services/extracao_texto.py` | Extrai texto nativo (TXT, DOCX, PDF digital) e faz OCR de imagens e PDF escaneado (seção 8) |
| Backend | `GET /documents/{id}/text` (`backend/app/controllers/documentos.py`) | Extrai o texto sob demanda e, para imagens, devolve também a `qualidade` da foto, com as mesmas regras de acesso dos documentos |
| Frontend | `lerTextoDocumento()` em `frontend/src/services/data/documentos.js` | Chama a rota na janela "Ver texto" |
| Frontend | `LeitorTexto` em `frontend/src/features/Acompanhamento/components/AbaDocumentos.jsx` | Mostra o texto, a qualidade da foto e o botão de copiar |

A rota `POST /ai/verificar-qualidade` continua disponível para avaliar uma foto isolada, mas o
formulário de envio não a chama mais: o aviso de legibilidade aparece só na extração de texto.

Exemplo de resposta:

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

Comportamento no frontend:

- **Tipo de arquivo:** só arquivos `image/*` têm a qualidade medida. PDF, DOCX e TXT não passam pela
  IA de qualidade, mesmo quando o texto vem de OCR de um PDF escaneado.
- **Momento:** a medida acontece na mesma leitura que extrai o texto, dentro do leitor "Ver texto".
  Escolher o arquivo no formulário de envio não dispara mais a análise.
- **Falha da análise:** se a medida falhar (rede, componente indisponível, imagem inválida), a janela
  mostra o texto sem aviso; a leitura nunca depende da qualidade.
- **Enquanto a leitura roda:** a janela mostra "Lendo o documento…", porque o OCR pode levar alguns
  segundos. O resultado fica em cache cifrado no backend, então reabrir a janela não repete o OCR.
- **Botão de copiar:** o texto completo pode ser copiado para a área de transferência, mesmo quando a
  janela exibe só os primeiros 20 mil caracteres.

## 5. Dados

- **Origem:** dados **sintéticos**, gerados pela própria equipe com `ai-model/scripts/gerar_dataset.py`.
  São páginas de documento desenhadas por código (texto simulado, tabela e margens, sem conteúdo
  real), com degradações aplicadas de forma controlada.
- **Privacidade:** não há dados pessoais, dados de saúde reais nem imagens de terceiros. Isso é
  importante num sistema de saúde sujeito à LGPD.
- **Tamanho:** 200 imagens, 40 por classe.
- **Divisão:** 70% para treino (calibração, 28 por classe) e 30% para teste (12 por classe),
  estratificada por classe.
- **Reprodutibilidade:** semente fixa `42`. Rodar o gerador de novo recria exatamente as mesmas
  imagens e o mesmo `rotulos.csv`.

| Classe | Como a degradação é gerada |
|---|---|
| `boa` | Página nítida, com variações leves de brilho e contraste |
| `borrada` | Desfoque gaussiano de raio variável |
| `iluminacao` | Subexposição ou superexposição |
| `baixa_resolucao` | Página reduzida para 300×400 px, ou página de 560×747 px no centro de uma foto de 1600×2133 px (documento longe) |
| `torta` | Página girada entre 10° e 25°, nos dois sentidos |

O fundo do caso "documento longe" e as bordas da classe `torta` usam cinza-claro (intensidade 205).
Com fundo escuro, essas imagens cairiam primeiro na regra de iluminação e o rótulo ficaria errado.

## 6. Resultados

### 6.1 Última calibração registrada (modelo 2.0)

Números de `ai-model/models/limiares.json` e `ai-model/README.md`, da execução de `calibrar.py` em
28/11/2026, com o dataset completo de cinco classes (200 imagens, 60 no teste):

| Métrica | Componente | Baseline ("sempre `boa`") |
|---|---|---|
| Acurácia (teste, 60 fotos) | 91,7% | 20,0% |
| F1 macro (5 classes) | 0,913 | 0,067 |

| Classe | Precisão | Recall | F1 |
|---|---|---|---|
| `boa` | 1,00 | 1,00 | 1,00 |
| `torta` | 1,00 | 1,00 | 1,00 |
| `borrada` | 0,71 | 1,00 | 0,83 |
| `iluminacao` | 1,00 | 1,00 | 1,00 |
| `baixa_resolucao` | 1,00 | 0,58 | 0,74 |

Limiares calibrados: `nitidez_minima = 310,48`, `brilho_minimo = 132,08`,
`brilho_maximo = 236,84`, `resolucao_minima_px = 600`,
`altura_texto_relativa_minima = 0,0040`, `angulo_maximo = 8,00`.

Figuras da calibração (em `ai-model/resultados/`):

- `matriz_confusao.png`: matriz de confusão 5×5 no conjunto de teste;
- `dispersao_indicadores.png`: separação das classes pelos indicadores;
- `histograma_nitidez.png`: distribuição da nitidez por classe;
- `exemplos_lado_a_lado.png`: exemplos de entrada e classe prevista.

### 6.2 Validação da integração ponta a ponta

Para conferir que o backend reproduz a calibração, as 60 fotos de teste foram enviadas, uma a uma,
para a rota `POST /ai/verificar-qualidade`, autenticadas como médico. O resultado bateu com o do
script de calibração: **55 acertos em 60** (91,7% de acurácia, F1 macro 0,913).

| Real \ Previsto | boa | torta | borrada | iluminacao | baixa_resolucao |
|---|---|---|---|---|---|
| **boa** | 12 | 0 | 0 | 0 | 0 |
| **torta** | 0 | 12 | 0 | 0 | 0 |
| **borrada** | 0 | 0 | 12 | 0 | 0 |
| **iluminacao** | 0 | 0 | 0 | 12 | 0 |
| **baixa_resolucao** | 0 | 0 | 5 | 0 | 7 |

Os cinco erros são todos do mesmo tipo: foto de **documento distante**, rotulada `baixa_resolucao`,
que o componente chama de `borrada`. Nela a tabela da página funde as faixas de texto num bloco só, a
altura relativa sai `1,0` (acima do limiar, então não dispara a regra de tamanho do texto) e a nitidez
cai, então a regra de foco age primeiro. O motivo exibido ("fora de foco") fica errado, mas a foto
continua sinalizada como ilegível.

O efeito para o usuário é sempre um aviso, nunca um bloqueio. E, como `borrada` também é ilegível,
**nenhuma foto ilegível foi classificada como legível**: na decisão binária (`boa` ou `torta` =
legível), o componente acertou as 60 fotos.

## 7. Limitações

- **Dados sintéticos.** Os limiares foram calibrados com páginas desenhadas por código. Fotos reais
  têm sombras, reflexos, papel amassado e fundos variados. Os limiares devem ser recalibrados com
  fotos reais de documentos genéricos (sem rostos e sem dados pessoais), usando o mesmo script.
- **Qualidade de captura, não conteúdo.** A classificação de legibilidade não lê o documento: uma
  foto nítida de um documento errado passa como `boa`. A leitura do conteúdo é feita à parte, pela
  extração de texto (seção 8), que também não valida se o documento é o correto.
- **Prints de tela** podem parecer nítidos mesmo com baixa qualidade real.
- **Papel muito claro ou sem textura** reduz o contraste das faixas de texto e a confiança da medida
  de altura e inclinação.
- **Documento longe** é o caso mais difícil (seção 6.2): a imagem tem resolução alta e só o tamanho
  relativo do texto denuncia o problema. A tabela da página funde as faixas de texto, a altura
  relativa chega a `1,0` e a foto cai em `borrada`. O aviso continua correto (a foto é ilegível), mas
  o motivo exibido é o errado.
- **Um problema por vez.** A resposta traz uma única classe, a primeira na ordem das regras. Uma foto
  escura e torta recebe só o aviso de iluminação.
- **Formatos.** A rota aceita JPG, PNG e WEBP. Outros formatos de imagem (como GIF) não são
  analisados: a leitura do texto segue normalmente, só sem o aviso de qualidade.

## 8. Extração de texto dos documentos (OCR)

### 8.1 Problema e objetivo

O médico precisa ler o conteúdo dos documentos que chegam ao acompanhamento. Boa parte chega como
foto ou PDF escaneado, sem texto selecionável. A extração devolve o texto para consulta pela API, sem
alterar o arquivo original; o resultado fica em cache cifrado para a busca.

### 8.2 Formatos

| Formato | Como o texto é obtido | Método |
|---|---|---|
| `txt` | Decodificação UTF-8 (com/sem BOM), com fallback `cp1252`/`latin-1` | `nativo` |
| `docx` | Parágrafos e tabelas via `python-docx` | `nativo` |
| `pdf` digital | Texto nativo de cada página | `nativo` |
| `pdf` escaneado | Página renderizada a 200 DPI e enviada ao OCR | `ocr` |
| `png`, `jpg`, `jpeg`, `webp` | OCR | `ocr` |
| `dcm` | Sem extração (a rota responde `415`) | — |

Em PDFs com páginas mistas (umas com texto, outras escaneadas), o método é `misto`.

### 8.3 Como funciona

- O OCR é **local**: RapidOCR + ONNX Runtime, modelos PP-OCRv6 small no idioma português, que já vêm
  no pacote. Nenhum arquivo sai do servidor — requisito de LGPD e de funcionamento offline.
- O motor é carregado uma vez por processo e a inferência é serializada (o RapidOCR não garante uso
  concorrente).
- Uma página de PDF só vai para o OCR quando o texto nativo tem menos de 40 caracteres. Isso evita
  OCR desnecessário em PDFs digitais e cobre páginas escaneadas.
- **Tabelas:** o OCR e o PDF digital entregam cada célula como um bloco separado. A extração agrupa
  os blocos que dividem a mesma linha e junta as células com `|`, igual à leitura de tabelas do DOCX.
  Sem isso, a tabela sairia como uma coluna de células soltas.
- **Cache:** o texto gravado tem uma versão. Quando o formato da extração muda, a versão sobe e o
  documento é lido de novo na próxima consulta, sem precisar limpar o banco.
- Limites: 20 páginas por PDF e 200 mil caracteres por resposta. O excedente é informado no campo
  `aviso`.

```mermaid
flowchart TD
    A["GET /documents/{id}/text"] --> B{"Extensão"}
    B -->|"txt / docx"| C["Leitura nativa"]
    B -->|"pdf"| D["PyMuPDF: texto por página"]
    D --> E{"Página tem texto?"}
    E -->|"sim"| F["Texto nativo"]
    E -->|"não"| G["Renderiza a 200 DPI"]
    G --> H["RapidOCR (local)"]
    B -->|"imagem"| H
    C & F & H --> I["Reconstrói linhas, limpa e responde"]
```

### 8.4 Integração

| Camada | Onde |
|---|---|
| Backend | `backend/app/services/extracao_texto.py` |
| Busca | `backend/app/services/busca_documentos.py` |
| Rota | `GET /documents/{id}/text` e `GET /follow-ups/{id}/documents?busca=` em `backend/app/controllers/documentos.py` |
| Schema | `TextoDocumentoSaida` e `DocumentoBuscaSaida` em `backend/app/views/documento.py` |

A rota usa as mesmas regras de acesso da listagem: médico e paciente leem todos os documentos do
acompanhamento; o parceiro atribuído lê apenas os que ele mesmo enviou; colaborador não tem acesso.

A extração é **sob demanda**, mas o resultado é guardado em cache cifrado: a primeira leitura (ou a
primeira busca que precisa do documento) grava um JSON em `documentos.extracao_texto`, cifrado com
Fernet como os textos clínicos da anamnese. As chamadas seguintes reutilizam o cache e não releem o
arquivo. O cache só existe para a busca; a rota de texto continua devolvendo o mesmo contrato.

A busca no texto (`?busca=`) ignora maiúsculas e acentos, exige todos os termos e devolve o `trecho`
que casou em cada documento. Como o texto é cifrado em repouso, o filtro roda em Python, não no SQL.

Exemplo de resposta:

```json
{
  "documento_id": 12,
  "texto": "Laudo de exames\nPaciente: Maria da Conceição Oliveira\nHemoglobina: 13,8 g/dL",
  "metodo": "ocr",
  "paginas": 1,
  "confianca_media": 0.997,
  "aviso": null
}
```

Erros: `415` para DICOM, arquivo corrompido ou formato sem extração; `503` quando as bibliotecas de
OCR/PDF não estão instaladas; `404`/`403` conforme o acesso ao documento.

### 8.5 Limitações

- **Manuscrito** não é reconhecido com confiabilidade; o modelo é treinado em texto impresso.
- **Tabelas e colunas** podem perder o alinhamento: o texto sai na ordem de leitura do OCR, não como
  tabela.
- **Qualidade da captura** importa: fotos borradas ou escuras reduzem a confiança e podem gerar texto
  incompleto. A verificação de qualidade (seções 1 a 6) mostra o mesmo problema no leitor de texto,
  junto do texto lido.
- **PDF protegido por senha** é recusado com `415`.
- **DICOM** não tem extração de texto nesta versão.
- **Custo:** o OCR é a parte mais lenta da rota; por isso os limites de páginas e a serialização do
  motor.

## 9. Como reproduzir

Requisitos: Python 3.11 ou superior.

```powershell
# 1. Ambiente virtual próprio da IA
python -m venv ai-model/.venv
ai-model\.venv\Scripts\python -m pip install -r ai-model/requirements.txt

# 2. Gerar o dataset sintético (200 imagens, semente 42)
ai-model\.venv\Scripts\python ai-model\scripts\gerar_dataset.py

# 3. Calibrar os limiares e avaliar (gera models/limiares.json e as figuras em resultados/)
ai-model\.venv\Scripts\python ai-model\scripts\calibrar.py
```

Para ver o componente funcionando no sistema:

1. Suba o backend (com as dependências de `backend/requirements.txt`, que incluem `numpy` e
   `opencv-python-headless`) e o frontend.
2. Entre no sistema e abra um acompanhamento, aba **Documentos**, botão **Enviar documento**.
3. Escolha uma foto do conjunto de teste (`ai-model/datasets/fotos/teste/<classe>/`) e envie. O envio
   não analisa a foto, então nenhum aviso aparece aqui.
4. No card do documento, clique em **Ver texto**. Uma foto borrada mostra o aviso amarelo dentro da
   janela, junto do texto reconhecido; uma foto boa mostra o texto sem aviso.
5. O botão **Copiar texto** funciona nos dois casos.

A extração de texto usa as dependências de `backend/requirements.txt` (`rapidocr`, `onnxruntime`,
`pymupdf` e `python-docx`). Os modelos PP-OCRv6 small vêm no pacote `rapidocr`; não há download em
tempo de execução.

Os testes automatizados da rota ficam em `backend/tests/test_ia.py`:

```powershell
cd backend
.venv\Scripts\python -m pytest tests/test_ia.py
```

Os testes da extração de texto ficam em `backend/tests/test_extracao_texto.py`:

```powershell
cd backend
.venv\Scripts\python -m pytest tests/test_extracao_texto.py
```
