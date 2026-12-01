# Evidências — Modelo 2.0 (28/11/2026)

Resultado da execução de `scripts/calibrar.py` sobre o dataset sintético
atual (200 imagens, 40 por classe, 60 no conjunto de teste), com as 5 classes do
contrato e os 6 indicadores idênticos ao backend:

| Métrica | Componente | Baseline ("sempre boa") |
|---|---|---|
| Acurácia | **91,7%** | 20,0% |
| F1 macro (5 classes) | **0,913** | 0,067 |

| Classe | Precisão | Recall | F1 | Suporte |
|---|---|---|---|---|
| boa | 1,00 | 1,00 | 1,00 | 12 |
| torta | 1,00 | 1,00 | 1,00 | 12 |
| borrada | 0,71 | 1,00 | 0,83 | 12 |
| iluminação | 1,00 | 1,00 | 1,00 | 12 |
| baixa resolução | 1,00 | 0,58 | 0,74 | 12 |

Matriz de confusão 5×5 (linhas = real, colunas = previsto):

```
                 previsto
real              boa  torta  borrada  iluminação  baixa_resolucao
boa                12      0        0           0                0
torta               0     12        0           0                0
borrada             0      0       12           0                0
iluminação          0      0        0          12                0
baixa_resolucao     0      0        5           0                7
```

Limiares calibrados: `nitidez_minima = 310,48`, `brilho_minimo = 132,08`,
`brilho_maximo = 236,84`, `resolucao_minima_px = 600`,
`altura_texto_relativa_minima = 0,0040`, `angulo_maximo = 8,00`.

## Figuras

| Arquivo | O que mostra |
|---|---|
| `matriz_confusao.png` | matriz de confusão 5×5 no conjunto de teste |
| `dispersao_indicadores.png` | separação das classes por nitidez × brilho |
| `histograma_nitidez.png` | distribuição da nitidez e o limiar calibrado |
| `exemplos_lado_a_lado.png` | entrada e saída do componente por classe |

## Leitura dos resultados

- O componente acerta **55 das 60 fotos** de teste: 91,7% de acurácia e F1 macro
  de 0,913 (+0,846 sobre o baseline de 0,067).
- `boa`, `torta` e `iluminação` fecham com F1 = 1,00: nenhuma foto boa foi
  marcada como ilegível e nenhuma foto estourada passou como boa.
- Todos os 5 erros são do mesmo tipo: foto de **documento distante** rotulada
  `baixa_resolucao` que o componente chama de `borrada`. Nela a tabela funde as
  faixas de texto, a altura relativa sai `1,0` e a nitidez cai, então a regra de
  foco age antes da regra de tamanho do texto.
- Como `borrada` também é ilegível, **nenhuma foto ilegível foi classificada
  como legível**: na decisão binária (`boa` ou `torta` = legível), o componente
  acertou 60 de 60.
