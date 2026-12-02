/** Classes do Financeiro. Os tokens e as peças vêm de components/ui.jsx. */

const FILTRO =
  'inline-flex cursor-pointer items-center gap-[0.35rem] rounded-full border px-3 py-[0.3rem] ' +
  'text-[0.84rem] font-semibold transition-[background-color,border-color,color] duration-150 hover:text-texto'

export const estilos = {
  pagina: 'mx-auto max-w-[1040px] animate-entrar',
  cabecalho: 'flex flex-wrap items-end justify-between gap-4',
  acoesCabecalho: 'flex flex-wrap items-center gap-2',
  conteudo: 'mt-5 grid gap-5 animate-entrar',

  gradeKpis: 'grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-4',
  kpi: 'rounded-raio border border-borda bg-superficie p-4 shadow-sombra',
  kpiRotulo: 'text-[0.82rem] font-semibold text-texto-suave',
  kpiValor: 'mt-1 text-[1.55rem] leading-none font-[750] tracking-[-0.03em] tabular-nums',
  kpiDetalhe: 'mt-2 flex items-center gap-1 text-[0.8rem] text-texto-suave',
  kpiIcone: 'grid size-9 shrink-0 place-items-center rounded-raio-pequeno',
  variacaoAlta: 'inline-flex items-center gap-[0.15rem] font-semibold text-sucesso',
  variacaoBaixa: 'inline-flex items-center gap-[0.15rem] font-semibold text-perigo',

  aviso:
    'flex flex-wrap items-center gap-3 rounded-raio border border-perigo-borda bg-perigo-clara px-4 py-3 ' +
    'text-[0.9rem] text-perigo',
  avisoAcao:
    'inline-flex cursor-pointer items-center gap-[0.2rem] border-0 bg-transparent p-0 text-[0.88rem] ' +
    'font-semibold text-perigo hover:underline hover:underline-offset-2',

  // Gráfico de barras (só CSS, sem biblioteca)
  grafico: 'mt-1 grid h-[190px] grid-cols-6 items-end gap-2 border-b border-borda px-1',
  barraAtual: 'w-full max-w-[46px] rounded-t-[6px] bg-primaria transition-[height] duration-300',
  barraAnterior: 'w-full max-w-[46px] rounded-t-[6px] bg-primaria-borda transition-[height] duration-300',
  rotulosGrafico: 'mt-2 grid grid-cols-6 gap-2 text-center text-[0.78rem] text-texto-suave',
  rotuloAtual: 'font-bold text-primaria-escura',

  listaCartao: 'm-0 grid list-none gap-0 p-0',
  itemCartao: 'flex items-center gap-3 py-[0.65rem] [border-top:1px_solid_var(--cor-borda)] first:[border-top:0]',
  dataBadge:
    'grid size-10 shrink-0 place-items-center rounded-raio-pequeno border border-borda bg-superficie-suave ' +
    'text-[0.7rem] font-bold uppercase leading-[1.1] text-texto-suave',
  diaBadge: 'block text-[0.92rem] font-bold text-texto',
  valorItem: 'ml-auto shrink-0 text-right tabular-nums',
  valorForte: 'block font-[750]',
  metaItem: 'block text-[0.78rem] text-texto-suave',

  barraFiltros: 'flex flex-wrap items-center gap-2',
  periodo: 'w-auto bg-superficie font-semibold tabular-nums',
  filtrosPeriodo: 'flex flex-wrap gap-[0.35rem]',
  busca: 'relative min-w-[220px] flex-1 [&_input]:w-full [&_input]:pl-9',
  iconeBusca: 'pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-texto-suave',
  filtro: `${FILTRO} border-borda-forte bg-superficie text-texto-suave`,
  filtroAtivo: `${FILTRO} border-primaria bg-primaria-clara text-primaria-escura`,

  tabelaEnvoltorio: 'overflow-x-auto',
  tabela: 'w-full min-w-[860px] border-collapse text-left text-[0.9rem]',
  th: 'border-b border-borda py-2.5 pr-3 text-[0.72rem] font-bold uppercase tracking-[0.08em] text-texto-suave',
  td: 'border-b border-borda py-3 pr-3 align-middle',
  linha: 'transition-[background-color] duration-150 hover:bg-superficie-suave',
  paciente: 'flex min-w-0 items-center gap-[0.6rem]',
  pacienteNome: 'truncate font-semibold',
  valor: 'tabular-nums font-semibold',
  acaoIcone:
    'inline-grid size-8 place-items-center rounded-raio-pequeno border border-transparent bg-transparent ' +
    'text-texto-suave transition-[background-color,color] duration-150 hover:bg-primaria-clara hover:text-primaria',
  rodapeTabela: 'mt-4 flex flex-wrap items-center justify-between gap-3 text-[0.84rem] text-texto-suave',

  gradePrecos: 'grid grid-cols-[minmax(0,1.65fr)_minmax(260px,1fr)] items-start gap-5 ate-860:grid-cols-1',
  itemPreco:
    'flex flex-wrap items-center gap-3 px-1 py-[0.85rem] [border-top:1px_dashed_var(--cor-borda)] first:[border-top:0]',
  preco: 'min-w-[92px] text-right text-[1.02rem] font-[750] tabular-nums',
  etapa: 'flex gap-[0.7rem] [&+&]:mt-[0.8rem]',
  etapaNumero:
    'grid size-6 shrink-0 place-items-center rounded-full bg-primaria-clara text-[0.74rem] font-bold text-primaria-escura',

  gradeRelatorios: 'grid grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)] items-start gap-5 ate-860:grid-cols-1',
  trilho: 'h-2 overflow-hidden rounded-full bg-superficie-suave',
  barra: 'h-full rounded-full bg-primaria',
  linhaRelatorio: 'grid gap-[0.35rem] py-[0.55rem] [border-top:1px_solid_var(--cor-borda)] first:[border-top:0]',
  legendaBarra: 'flex items-baseline justify-between gap-3 text-[0.88rem]',

  rotuloCampo: 'text-[0.86rem] font-semibold',
  ajudaCampo: 'text-[0.78rem] text-texto-suave',
  // Mesmo visual do alternador calendário/lista da agenda: trilho suave e opção ativa em "cartão" branco.
  // Colunas iguais: ocupa a largura do campo sem deixar espaço morto à direita
  segmentado:
    'grid auto-cols-fr grid-flow-col gap-[0.15rem] rounded-raio-pequeno border border-borda bg-superficie-suave p-[0.2rem]',
  segmento:
    'cursor-pointer rounded-[6px] border-0 bg-transparent px-[0.8rem] py-[0.45rem] text-center text-[0.86rem] font-semibold ' +
    'text-texto-suave transition-[background-color,color,box-shadow] duration-150 hover:text-texto ' +
    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primaria ' +
    'aria-pressed:bg-superficie aria-pressed:text-primaria-escura aria-pressed:shadow-sombra',
}
