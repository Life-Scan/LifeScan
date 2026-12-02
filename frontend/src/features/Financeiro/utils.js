/** Constantes e pequenos utilitários da tela Financeiro. */
import { baixarBlob } from '../../utils/arquivos'

export const ROTULOS_FORMA = {
  pix: 'Pix',
  cartao: 'Cartão',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
  boleto: 'Boleto',
  outro: 'Outro',
}

export const FORMAS_PAGAMENTO = Object.keys(ROTULOS_FORMA)

/** Cores das formas de pagamento no gráfico de rosca e nas barras do relatório. */
export const CORES_FORMA = {
  pix: 'var(--cor-primaria)',
  cartao: 'var(--cor-info)',
  dinheiro: 'var(--cor-alerta)',
  transferencia: 'var(--cor-borda-forte)',
  boleto: 'var(--cor-primaria-borda)',
  outro: 'var(--cor-texto-suave)',
}

export const SITUACOES = {
  pendente: { rotulo: 'Pendente', variante: 'alerta' },
  pago: { rotulo: 'Pago', variante: 'sucesso' },
  atrasado: { rotulo: 'Atrasado', variante: 'perigo' },
  cancelado: { rotulo: 'Cancelado', variante: 'neutra' },
}

export const FILTROS_RECEBIMENTOS = [
  { id: '', rotulo: 'Todos' },
  { id: 'pendente', rotulo: 'Pendentes' },
  { id: 'atrasado', rotulo: 'Atrasados' },
  { id: 'pago', rotulo: 'Pagos' },
  { id: 'cancelado', rotulo: 'Cancelados' },
]

export const PERIODOS_RELATORIO = [
  { id: 'mes', rotulo: 'Este mês' },
  { id: '3-meses', rotulo: 'Últimos 3 meses' },
  { id: '6-meses', rotulo: 'Últimos 6 meses' },
  { id: 'ano', rotulo: 'Este ano' },
]

const DOIS_DIGITOS = (numero) => String(numero).padStart(2, '0')

/** Data local de hoje em "AAAA-MM-DD" (sem o deslocamento do toISOString). */
export function hojeIso() {
  const hoje = new Date()
  return `${hoje.getFullYear()}-${DOIS_DIGITOS(hoje.getMonth() + 1)}-${DOIS_DIGITOS(hoje.getDate())}`
}

/** Mês atual no formato do <input type="month">. */
export const mesAtualCampo = () => hojeIso().slice(0, 7)

/** Converte o texto digitado ("1.234,50" ou "1234.5") em número. */
export function paraNumero(texto) {
  const limpo = String(texto).replace(/[^\d,.-]/g, '')
  if (!limpo) return Number.NaN
  return Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo)
}

/** Número para o campo de valor, com vírgula decimal. */
export const paraCampoValor = (valor) => Number(valor || 0).toFixed(2).replace('.', ',')

/** "2026-12-05" -> { dia: "05", mes: "dez" }. Sem depender do fuso. */
export function diaEMes(iso) {
  if (!iso) return { dia: '', mes: '' }
  const [, mes, dia] = iso.split('-')
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  return { dia, mes: nomes[Number(mes) - 1] ?? '' }
}

/** Intervalo de competências do relatório, a partir da opção escolhida. */
export function intervaloDoPeriodo(periodo) {
  const hoje = new Date()
  const primeiroDiaDoMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  const iso = (data) =>
    `${data.getFullYear()}-${DOIS_DIGITOS(data.getMonth() + 1)}-${DOIS_DIGITOS(data.getDate())}`

  if (periodo === 'ano') {
    return { inicio: iso(new Date(hoje.getFullYear(), 0, 1)), fim: iso(hoje) }
  }
  const meses = periodo === 'mes' ? 1 : periodo === '3-meses' ? 3 : 6
  const inicio = new Date(primeiroDiaDoMes.getFullYear(), primeiroDiaDoMes.getMonth() - (meses - 1), 1)
  return { inicio: iso(inicio), fim: iso(hoje) }
}

/** "1,1%" com vírgula, sem casas quando o valor é inteiro. */
export const formatarPercentual = (valor) =>
  `${Number(valor || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

const escaparCelula = (valor) => `"${String(valor ?? '').replace(/"/g, '""')}"`

/**
 * Baixa uma planilha CSV (separador ";", padrão do Excel em português) com BOM para os acentos.
 * `linhas` são arrays de células já formatadas.
 */
export function baixarCsv(nomeArquivo, linhas) {
  const conteudo = linhas.map((linha) => linha.map(escaparCelula).join(';')).join('\r\n')
  baixarBlob(new Blob([`\ufeff${conteudo}`], { type: 'text/csv;charset=utf-8' }), nomeArquivo)
}
