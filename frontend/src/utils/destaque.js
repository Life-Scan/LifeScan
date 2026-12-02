/** Destaque dos termos da busca no texto do documento, sem diferenciar acentos nem maiúsculas. */

const MARCAS = /\p{M}/gu

/** Mesma ideia da busca do backend: minúsculas e sem acentos. */
function normalizar(texto) {
  return texto.normalize('NFKD').replace(MARCAS, '').toLowerCase()
}

/**
 * Divide `texto` em trechos normais e trechos que casam com `busca`.
 *
 * A normalização muda o comprimento (acento vira dois caracteres, por exemplo),
 * então montamos um mapa de cada posição normalizada para a posição original.
 * Assim o destaque usa sempre o texto como ele foi escrito.
 *
 * Devolve `[{ texto, destaque }]`; sem termos, um único trecho normal.
 */
export function destacarTermos(texto, busca) {
  const termos = normalizar(busca ?? '')
    .split(/\s+/)
    .filter(Boolean)
  if (!texto || termos.length === 0) return [{ texto, destaque: false }]

  let normalizado = ''
  const mapa = []
  let origem = 0
  for (const caractere of texto) {
    for (const letra of normalizar(caractere)) {
      normalizado += letra
      mapa.push(origem)
    }
    origem += caractere.length
  }

  const faixas = []
  for (const termo of termos) {
    let inicio = normalizado.indexOf(termo)
    while (inicio !== -1) {
      faixas.push([mapa[inicio], mapa[inicio + termo.length - 1] + 1])
      inicio = normalizado.indexOf(termo, inicio + 1)
    }
  }
  if (faixas.length === 0) return [{ texto, destaque: false }]

  faixas.sort((a, b) => a[0] - b[0])
  const mescladas = []
  for (const faixa of faixas) {
    const ultima = mescladas[mescladas.length - 1]
    if (ultima && faixa[0] <= ultima[1]) {
      ultima[1] = Math.max(ultima[1], faixa[1])
    } else {
      mescladas.push([...faixa])
    }
  }

  const partes = []
  let cursor = 0
  for (const [inicio, fim] of mescladas) {
    if (inicio > cursor) partes.push({ texto: texto.slice(cursor, inicio), destaque: false })
    partes.push({ texto: texto.slice(inicio, fim), destaque: true })
    cursor = fim
  }
  if (cursor < texto.length) partes.push({ texto: texto.slice(cursor), destaque: false })
  return partes
}
