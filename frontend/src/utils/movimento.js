/**
 * Movimento feito por JavaScript (Web Animations), para o que o CSS não alcança: altura da janela, itens
 * que mudam de lugar na lista. As curvas espelham os tokens de index.css (DESIGN.md, "Movimento").
 */
export const CURVA_SAIDA = 'cubic-bezier(0.23, 1, 0.32, 1)'
export const CURVA_JANELA = 'cubic-bezier(0.32, 0.72, 0, 1)'

/** A pessoa pediu menos movimento no sistema: o que é feito por JavaScript não anima. */
export function movimentoReduzido() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Tempo para o conteúdo novo chegar e a rolagem terminar antes de soltar a altura
const SEGURAR_MS = 700

/**
 * Chame ao trocar o conteúdo de uma área (página da lista, aba): ela fica com a altura de antes até o
 * conteúdo novo chegar, então a página não encolhe e pula. Se o começo da área estiver fora da tela,
 * rola até ele (suave, pelo scroll-behavior do html; direto com movimento reduzido).
 */
export function trocarConteudo(area) {
  if (!area) return
  area.style.minHeight = `${area.offsetHeight}px`
  setTimeout(() => {
    area.style.minHeight = ''
  }, SEGURAR_MS)
  if (area.getBoundingClientRect().top < 0) area.scrollIntoView({ block: 'start' })
}
