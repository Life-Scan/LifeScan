# ai-model — verificação de qualidade e legibilidade de fotos de documentos

Componente de Inteligência Artificial do LifeScan (etapa de IA do Projeto
Integrador). Eixo: **Computação Visual**.

## O que ele faz

Antes de o paciente enviar a foto de um documento, o componente avalia a
imagem e responde com uma das 5 classes do contrato:

| Classe | Significado |
|---|---|
| `boa` | nítida, iluminação adequada e texto legível |
| `torta` | legível, mas o documento está inclinado |
| `borrada` | fora de foco (desfoque) |
| `iluminacao` | escura ou estourada de brilho |
| `baixa_resolucao` | foto pequena ou documento longe demais |

O aviso é **orientativo** — não bloqueia o envio.

## Extração de texto (OCR)

O componente também lê o conteúdo dos documentos enviados. A extração roda no backend, com
RapidOCR + ONNX Runtime (modelos PP-OCRv6 small em português), sem serviço externo:

- **TXT, DOCX e PDF digital:** texto nativo;
- **imagens (PNG, JPG, WEBP) e PDF escaneado:** OCR local;
- **DICOM:** sem extração nesta versão.

A rota `GET /documents/{id}/text` devolve o texto sob demanda, sem gravar no banco. Formatos, limites
e limitações estão em [`docs/ia-legibilidade.md`](../docs/ia-legibilidade.md#8-extração-de-texto-dos-documentos-ocr);
as dependências ficam em `backend/requirements.txt`.

## Como funciona

Para cada foto o OpenCV calcula seis indicadores (com a mesma fórmula do backend):

| Indicador | Como é calculado | O que detecta |
|---|---|---|
| **nitidez** | variância do operador Laplaciano | foto fora de foco |
| **brilho** | média dos tons de cinza | foto escura/estourada |
| **contraste** | desvio-padrão dos tons de cinza | foto "apagada" |
| **resolucao_px** | menor lado da imagem original em pixels | foto de baixa resolução |
| **altura_texto_relativa** | mediana da altura das faixas de texto / altura | documento longe demais |
| **angulo** | mediana da inclinação das faixas de texto (graus) | documento inclinado |

As regras de decisão comparam esses valores com **6 limiares calibrados** por
busca coordenada no conjunto de treino, maximizando o F1 macro das 5 classes.
Cada limiar é testado em todos os pontos médios entre valores vizinhos do
indicador, o que cobre todas as partições possíveis do conjunto de treino.
A confiança de cada resposta vem da distância entre o indicador e o limiar.

O resultado da calibração fica em `models/limiares.json` (`"versao": "2.0"`) —
é esse arquivo que o backend carrega em produção (o frontend nunca acessa o modelo).

## Dados

- **Origem:** dados sintéticos gerados pela própria equipe (não há dados de
  terceiros nem dados pessoais/sensíveis).
- **Como são gerados:** `scripts/gerar_dataset.py` desenha páginas de
  documento sintéticas (texto simulado, tabela, margem) e aplica degradações
  controladas com semente fixa (`SEMENTE = 42`).
- **Divisão:** 70% treino (calibração, 28 por classe) e 30% teste (12 por classe),
  estratificadas por classe.
- **Tamanho:** 200 imagens, 40 por classe (`boa`, `torta`, `borrada`,
  `iluminacao`, `baixa_resolucao`).
- **Licença:** geradas pelo projeto; uso livre dentro do PI.
- **Fotos reais:** a equipe pode adicionar fotos próprias de documentos
  genéricos (sem rostos e sem dados pessoais) para enriquecer o conjunto;
  o método de geração e a divisão continuam documentados aqui.

## Como executar

Requisitos: Python 3.11+.

```powershell
# 1. ambiente virtual próprio da IA
python -m venv ai-model/.venv
ai-model\.venv\Scripts\python -m pip install -r ai-model/requirements.txt

# 2. gerar o dataset sintético (reprodutível pela semente)
ai-model\.venv\Scripts\python ai-model\scripts\gerar_dataset.py

# 3. calibrar os limiares e avaliar o componente
ai-model\.venv\Scripts\python ai-model\scripts\calibrar.py
```

Saídas:

- `models/limiares.json` — limiares (`versao: "2.0"`) + métricas da execução
- `resultados/matriz_confusao.png` — matriz de confusão 5×5 no teste
- `resultados/dispersao_indicadores.png` — separação das classes
- `resultados/histograma_nitidez.png` — distribuição da nitidez
- `resultados/exemplos_lado_a_lado.png` — entrada e saída por classe

## Avaliação

O script `calibrar.py` imprime no terminal:

- acurácia e F1 por classe no conjunto de teste;
- matriz de confusão 5×5;
- comparação com o **baseline** que responde sempre a classe mais frequente.

Os números obtidos na última execução ficam registrados em
`models/limiares.json` (campo `metricas`).

### Resultados obtidos (execução de 28/11/2026 — modelo 2.0, 5 classes)

| Métrica | Componente | Baseline ("sempre boa") |
|---|---|---|
| Acurácia (teste, 60 fotos) | **91,7%** | 20,0% |
| F1 macro (5 classes) | **0,913** | 0,067 |
| F1 `boa` | 1,00 | — |
| F1 `torta` | 1,00 | — |
| F1 `borrada` | 0,83 | — |
| F1 `iluminação` | 1,00 | — |
| F1 `baixa_resolucao` | 0,74 | — |

Limiares calibrados: `nitidez_minima = 310,48`, `brilho_minimo = 132,08`,
`brilho_maximo = 236,84`, `resolucao_minima_px = 600`,
`altura_texto_relativa_minima = 0,0040`, `angulo_maximo = 8,00`.

**Interpretação:** 55 das 60 fotos de teste receberam a classe certa. Os 5 erros
são todos do mesmo tipo: fotos de **documento distante** rotuladas
`baixa_resolucao` que o componente chama de `borrada`. Nessas fotos a tabela da
página funde as faixas de texto numa só, a altura relativa sai `1,0` e a nitidez
cai, então a regra de foco age antes. Como `borrada` também é uma classe
ilegível, **nenhuma foto ilegível foi classificada como legível**: na decisão
binária legível/não legível (`boa` ou `torta`), o componente acertou 60 de 60.

A acurácia por classe mostra o efeito: `boa`, `torta` e `iluminação` fecham em
F1 = 1,00; `baixa_resolucao` fica em 0,74 (recall 0,58) e `borrada` em 0,83
(precisão 0,71), exatamente por causa dessa confusão.

## Limitações

- Fotos de tela (prints) podem parecer nítidas mesmo com baixa qualidade real.
- Documento muito distante: a tabela da página funde as faixas de texto, a
  altura relativa chega a `1,0` e a foto cai em `borrada` em vez de
  `baixa_resolucao`. O aviso continua correto (a foto é ilegível), mas o motivo
  exibido é o errado.
- Papel sem textura e documentos muito claros reduzem a confiança.
- O componente avalia a **qualidade da captura** e extrai o **texto** do documento;
  ele não valida se o conteúdo é o documento certo nem interpreta valores clínicos.
- A calibração atual usa dados sintéticos; com fotos reais da equipe os
  limiares devem ser recalibrados (mesmo comando).
