/**
 * Menções de paciente no chat do assistente. Na tela o médico vê "@Nome"; para o backend vai
 * "{{paciente:ID}}", e o backend repassa à IA só "paciente #ID" (o nome não sai do LifeScan).
 */

// "@" seguido de até 40 caracteres sem quebra de linha, logo antes do cursor
const GATILHO = /(^|\s)@([^\s@][^@\n]{0,40}|)$/u
const MAXIMO_PALAVRAS = 3

const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Trecho "@busca" sendo digitado antes do cursor, ou null quando não há menção em andamento. */
export function trechoDeMencao(texto, cursor) {
  const achado = GATILHO.exec(texto.slice(0, cursor))
  if (!achado) return null
  const digitado = achado[2]
  if (digitado.trim().split(/\s+/).length > MAXIMO_PALAVRAS) return null
  return { inicio: cursor - digitado.length - 1, busca: digitado.trim() }
}

/** Troca o "@busca" pelo nome escolhido e devolve o texto novo e a posição do cursor. */
export function inserirMencao(texto, trecho, cursor, nome) {
  const inserido = `@${nome} `
  return {
    texto: texto.slice(0, trecho.inicio) + inserido + texto.slice(cursor).replace(/^ /, ''),
    cursor: trecho.inicio + inserido.length,
  }
}

/** Menções escolhidas que ainda estão no texto (o médico pode ter apagado alguma). */
export const mencoesNoTexto = (texto, mencoes) => mencoes.filter((m) => texto.includes(`@${m.nome}`))

// Nomes maiores primeiro: "@Maria Alves Souza" antes de "@Maria Alves"
const porTamanho = (mencoes) => [...mencoes].sort((a, b) => b.nome.length - a.nome.length)

/** Texto enviado ao backend: cada "@Nome" vira "{{paciente:ID}}". */
export function textoParaEnvio(texto, mencoes) {
  return porTamanho(mencoes).reduce(
    (resultado, m) => resultado.replaceAll(`@${m.nome}`, `{{paciente:${m.id}}}`),
    texto,
  )
}

/** Divide o texto em pedaços de texto comum e menções, para desenhar os chips. */
export function partesComMencoes(texto, mencoes) {
  if (!mencoes?.length) return [{ texto }]
  const padrao = new RegExp(`(${porTamanho(mencoes).map((m) => escapar(`@${m.nome}`)).join('|')})`, 'g')
  return texto
    .split(padrao)
    .filter(Boolean)
    .map((pedaco) => (mencoes.some((m) => `@${m.nome}` === pedaco) ? { mencao: pedaco.slice(1) } : { texto: pedaco }))
}
