import { ArrowUpRight, CalendarClock, ChevronRight, CircleAlert, Receipt, TrendingUp } from 'lucide-react'

import { Avatar, BlocoEsqueleto, ErroCarregamento, Etiqueta, estilos as ui } from '../../../components/ui'
import { useAtualizacaoPeriodica } from '../../../hooks/useAtualizacaoPeriodica'
import { obterVisao } from '../../../services/data/financeiro'
import {
  formatarMesAno,
  formatarMoeda,
  formatarMoedaCompacta,
} from '../../../utils/formatacao'
import { estilos } from '../estilosFinanceiro'
import { CORES_FORMA, diaEMes, formatarPercentual, SITUACOES } from '../utils'

const TONS = {
  sucesso: 'bg-sucesso-clara text-sucesso',
  info: 'bg-info-clara text-info',
  perigo: 'bg-perigo-clara text-perigo',
  primaria: 'bg-primaria-clara text-primaria-escura',
}

export function VisaoGeral({ aoVerRecebimentos, aoVerRelatorios, aoVerAtrasados, versao }) {
  const { dados: visao, erro, carregando } = useAtualizacaoPeriodica(
    () => obterVisao(),
    undefined,
    [versao],
  )

  if (carregando && !visao) return <EsqueletoVisao />
  if (erro && !visao) return <ErroCarregamento erro={erro} />

  const serie = visao.serie
  const maiorMes = Math.max(...serie.map((mes) => mes.valor), 1)
  const mesAtual = serie[serie.length - 1]
  const mesAnterior = serie[serie.length - 2]
  const variacao = visao.variacao_recebido

  const indicadores = [
    {
      rotulo: 'Recebido no mês',
      valor: formatarMoeda(visao.recebido),
      detalhe:
        variacao === null
          ? 'Sem base de comparação'
          : `${variacao > 0 ? '+' : ''}${formatarPercentual(variacao)} sobre ${mesAnterior.rotulo.toLowerCase()}`,
      tom: 'sucesso',
      icone: TrendingUp,
      alta: variacao !== null && variacao > 0,
    },
    {
      rotulo: 'A receber',
      valor: formatarMoeda(visao.a_receber),
      detalhe: `${visao.pendentes} ${visao.pendentes === 1 ? 'lançamento em aberto' : 'lançamentos em aberto'}`,
      tom: 'info',
      icone: CalendarClock,
    },
    {
      rotulo: 'Em atraso',
      valor: formatarMoeda(visao.em_atraso),
      detalhe: `${visao.atrasados} ${visao.atrasados === 1 ? 'lançamento vencido' : 'lançamentos vencidos'}`,
      tom: 'perigo',
      icone: CircleAlert,
      baixa: visao.atrasados > 0,
    },
    {
      rotulo: 'Ticket médio',
      valor: formatarMoeda(visao.ticket_medio),
      detalhe: 'por recebimento pago no mês',
      tom: 'primaria',
      icone: Receipt,
    },
  ]

  const fundoRosca = (() => {
    let acumulado = 0
    const partes = []
    for (const forma of visao.formas) {
      const inicio = acumulado
      acumulado += forma.percentual
      partes.push(`${CORES_FORMA[forma.forma] ?? 'var(--cor-primaria)'} ${inicio}% ${acumulado}%`)
    }
    return `conic-gradient(${partes.join(', ')})`
  })()

  return (
    <div className="grid gap-5">
      {visao.atrasados > 0 && (
        <div className={estilos.aviso} role="status">
          <CircleAlert size={18} aria-hidden="true" />
          <p className="min-w-0 flex-1">
            <strong>
              {visao.atrasados} {visao.atrasados === 1 ? 'recebimento está' : 'recebimentos estão'} em
              atraso.
            </strong>{' '}
            {formatarMoeda(visao.em_atraso)} em aberto.
          </p>
          <button type="button" className={estilos.avisoAcao} onClick={aoVerAtrasados ?? aoVerRecebimentos}>
            Ver atrasados
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className={estilos.gradeKpis}>
        {indicadores.map((item) => {
          const Icone = item.icone
          return (
            <article key={item.rotulo} className={estilos.kpi}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={estilos.kpiRotulo}>{item.rotulo}</p>
                  <p className={estilos.kpiValor}>{item.valor}</p>
                </div>
                <span className={`${estilos.kpiIcone} ${TONS[item.tom]}`} aria-hidden="true">
                  <Icone size={17} />
                </span>
              </div>
              <p className={estilos.kpiDetalhe}>
                {item.alta && (
                  <span className={estilos.variacaoAlta}>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </span>
                )}
                {item.baixa && (
                  <span className={estilos.variacaoBaixa}>
                    <CircleAlert size={14} aria-hidden="true" />
                  </span>
                )}
                <span>{item.detalhe}</span>
              </p>
            </article>
          )
        })}
      </div>

      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(260px,1fr)] items-stretch gap-5 ate-860:grid-cols-1">
        <section className={ui.cartao} aria-labelledby="titulo-grafico">
          <div className={ui.cartaoCabecalho}>
            <div>
              <h2 id="titulo-grafico">Recebimentos</h2>
              <p className={ui.ajuda}>Últimos 6 meses</p>
            </div>
            <button type="button" className={ui.botaoLink} onClick={aoVerRelatorios}>
              Ver relatório
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </div>

          <div
            className={estilos.grafico}
            role="img"
            aria-label={`Recebimentos por mês: ${serie
              .map((mes) => `${mes.rotulo}, ${formatarMoeda(mes.valor)}`)
              .join('; ')}.`}
          >
            {serie.map((mes) => (
              <div
                key={mes.competencia}
                className="flex h-full items-end justify-center"
                title={`${mes.rotulo}: ${formatarMoeda(mes.valor)}`}
              >
                <div
                  className={mes === mesAtual ? estilos.barraAtual : estilos.barraAnterior}
                  style={{ height: `${Math.max((mes.valor / maiorMes) * 100, 2)}%` }}
                />
              </div>
            ))}
          </div>
          <div className={estilos.rotulosGrafico} aria-hidden="true">
            {serie.map((mes) => (
              <span key={mes.competencia} className={mes === mesAtual ? estilos.rotuloAtual : undefined}>
                {mes.rotulo}
              </span>
            ))}
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.84rem] text-texto-suave">
            <span className="font-bold text-texto">{formatarMoeda(visao.recebido)}</span>
            em {formatarMesAno(mesAtual.competencia)}
            {variacao !== null && (
              <span className={variacao >= 0 ? 'font-semibold text-sucesso' : 'font-semibold text-perigo'}>
                {variacao > 0 ? '+' : ''}
                {formatarPercentual(variacao)}
              </span>
            )}
            {variacao !== null && <span>sobre {mesAnterior.rotulo.toLowerCase()}</span>}
          </p>
        </section>

        <section className={ui.cartao} aria-labelledby="titulo-formas">
          <div className={ui.cartaoCabecalho}>
            <div>
              <h2 id="titulo-formas">Formas de pagamento</h2>
              <p className={ui.ajuda}>{formatarMesAno(visao.competencia)}</p>
            </div>
          </div>

          {visao.formas.length === 0 ? (
            <p className={ui.ajuda}>Nenhum recebimento pago neste mês.</p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-5">
              <div
                className="relative size-[132px] shrink-0 rounded-full"
                style={{ background: fundoRosca }}
                role="img"
                aria-label={visao.formas
                  .map((forma) => `${forma.rotulo} ${formatarPercentual(forma.percentual)}`)
                  .join(', ')}
              >
                <div className="absolute inset-[19px] grid place-content-center rounded-full bg-superficie text-center">
                  <span className="text-[0.72rem] text-texto-suave">Recebido</span>
                  <strong className="text-[1.02rem] font-[750] tabular-nums">
                    {formatarMoedaCompacta(visao.recebido)}
                  </strong>
                </div>
              </div>

              <ul className="m-0 grid min-w-[150px] flex-1 list-none gap-[0.55rem] p-0">
                {visao.formas.map((forma) => (
                  <li key={forma.forma} className="flex items-center gap-2 text-[0.84rem]">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: CORES_FORMA[forma.forma] }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">{forma.rotulo}</span>
                    <span className="font-semibold tabular-nums">{formatarPercentual(forma.percentual)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-5 ate-860:grid-cols-1">
        <section className={ui.cartao} aria-labelledby="titulo-vencimentos">
          <div className={ui.cartaoCabecalho}>
            <div>
              <h2 id="titulo-vencimentos">Próximos vencimentos</h2>
              <p className={ui.ajuda}>A receber a partir de hoje</p>
            </div>
            <span className="inline-flex items-center gap-1 text-[0.8rem] font-semibold text-texto-suave">
              <CalendarClock size={15} aria-hidden="true" />
              {visao.proximos_vencimentos.length} em aberto
            </span>
          </div>

          {visao.proximos_vencimentos.length === 0 ? (
            <p className={ui.ajuda}>Nenhum vencimento futuro em aberto.</p>
          ) : (
            <ul className={estilos.listaCartao}>
              {visao.proximos_vencimentos.map((item) => {
                const data = diaEMes(item.vencimento)
                return (
                  <li key={item.id} className={estilos.itemCartao}>
                    <span className={estilos.dataBadge} aria-hidden="true">
                      <span className={estilos.diaBadge}>{data.dia}</span>
                      {data.mes}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{item.paciente.nome}</p>
                      <p className={estilos.metaItem}>{item.procedimento_nome}</p>
                    </div>
                    <div className={estilos.valorItem}>
                      <span className={estilos.valorForte}>{formatarMoeda(item.valor)}</span>
                      <Etiqueta variante={SITUACOES[item.situacao].variante}>
                        {SITUACOES[item.situacao].rotulo}
                      </Etiqueta>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <button type="button" className={`${ui.botaoLink} mt-3`} onClick={aoVerRecebimentos}>
            Ver todos os recebimentos
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </section>

        <section className={ui.cartao} aria-labelledby="titulo-ultimos">
          <div className={ui.cartaoCabecalho}>
            <div>
              <h2 id="titulo-ultimos">Últimos recebimentos</h2>
              <p className={ui.ajuda}>Pagamentos confirmados</p>
            </div>
          </div>

          {visao.ultimos_recebimentos.length === 0 ? (
            <p className={ui.ajuda}>Nenhum pagamento registrado ainda.</p>
          ) : (
            <ul className={estilos.listaCartao}>
              {visao.ultimos_recebimentos.map((item) => (
                <li key={item.id} className={estilos.itemCartao}>
                  <Avatar nome={item.paciente.nome} tipo="paciente" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{item.paciente.nome}</p>
                    <p className={estilos.metaItem}>{item.procedimento_nome}</p>
                  </div>
                  <div className={estilos.valorItem}>
                    <span className={estilos.valorForte}>{formatarMoeda(item.valor)}</span>
                    <span className={estilos.metaItem}>Pago</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <button type="button" className={`${ui.botaoLink} mt-3`} onClick={aoVerRecebimentos}>
            Ver tabela completa
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </section>
      </div>
    </div>
  )
}

function EsqueletoVisao() {
  return (
    <div className="grid gap-5" aria-busy="true" aria-label="Carregando a visão geral do financeiro">
      <div className={estilos.gradeKpis}>
        {[0, 1, 2, 3].map((item) => (
          <BlocoEsqueleto key={item} className="h-[104px] rounded-raio" />
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(260px,1fr)] gap-5 ate-860:grid-cols-1">
        <BlocoEsqueleto className="h-[320px] rounded-raio" />
        <BlocoEsqueleto className="h-[320px] rounded-raio" />
      </div>
    </div>
  )
}
