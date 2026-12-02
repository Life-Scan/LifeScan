import { ArrowDownRight, ArrowUpRight, CircleAlert, Download, Printer, Receipt, TrendingUp, Users } from 'lucide-react'
import { useState } from 'react'

import {
  Avatar,
  BlocoEsqueleto,
  ErroCarregamento,
  Etiqueta,
  estilos as ui,
} from '../../../components/ui'
import { cn } from '@/lib/utils'
import { useAtualizacaoPeriodica } from '../../../hooks/useAtualizacaoPeriodica'
import { obterRelatorio } from '../../../services/data/financeiro'
import {
  formatarDataSemHora,
  formatarMesAno,
  formatarMoeda,
} from '../../../utils/formatacao'
import { estilos } from '../estilosFinanceiro'
import {
  baixarCsv,
  CORES_FORMA,
  formatarPercentual,
  intervaloDoPeriodo,
  PERIODOS_RELATORIO,
} from '../utils'

const TONS = {
  sucesso: 'bg-sucesso-clara text-sucesso',
  info: 'bg-info-clara text-info',
  perigo: 'bg-perigo-clara text-perigo',
  primaria: 'bg-primaria-clara text-primaria-escura',
}

/** Receita, atendimentos, formas de pagamento e inadimplência do período. */
export function Relatorios({ versao = 0 }) {
  const [periodo, setPeriodo] = useState('6-meses')
  const intervalo = intervaloDoPeriodo(periodo)

  const { dados: relatorio, erro, carregando } = useAtualizacaoPeriodica(
    () => obterRelatorio(intervalo),
    undefined,
    [periodo, versao],
  )

  if (erro && !relatorio) return <ErroCarregamento erro={erro} />
  if (carregando && !relatorio) return <EsqueletoRelatorio />

  const variacao = relatorio.variacao_receita
  const detalheReceita =
    variacao === null || variacao === undefined
      ? 'Sem base no período anterior'
      : `${variacao > 0 ? '+' : ''}${formatarPercentual(variacao)} sobre período anterior (${formatarMoeda(relatorio.receita_anterior)})`

  const indicadores = [
    {
      rotulo: 'Receita total',
      valor: formatarMoeda(relatorio.receita_total),
      detalhe: detalheReceita,
      tom: 'sucesso',
      icone: TrendingUp,
      variacao,
    },
    {
      rotulo: 'Atendimentos',
      valor: String(relatorio.atendimentos),
      detalhe: 'recebimentos confirmados',
      tom: 'info',
      icone: Users,
    },
    {
      rotulo: 'Ticket médio',
      valor: formatarMoeda(relatorio.ticket_medio),
      detalhe: 'por atendimento realizado',
      tom: 'primaria',
      icone: Receipt,
    },
    {
      rotulo: 'Inadimplência',
      valor: formatarPercentual(relatorio.percentual_inadimplencia),
      detalhe: `${formatarMoeda(relatorio.inadimplencia)} em ${relatorio.inadimplentes.length} ${relatorio.inadimplentes.length === 1 ? 'lançamento' : 'lançamentos'}`,
      tom: 'perigo',
      icone: CircleAlert,
    },
  ]

  const maiorProcedimento = Math.max(
    ...relatorio.por_procedimento.map((item) => item.valor),
    1,
  )
  const porPaciente = relatorio.por_paciente ?? []
  const maiorPaciente = Math.max(...porPaciente.map((item) => item.valor), 1)

  function exportar() {
    const linhas = [
      ['Procedimento', 'Atendimentos', 'Receita (R$)'],
      ...relatorio.por_procedimento.map((item) => [
        item.procedimento,
        item.quantidade,
        item.valor.toFixed(2).replace('.', ','),
      ]),
      ['Total', relatorio.atendimentos, relatorio.receita_total.toFixed(2).replace('.', ',')],
    ]
    baixarCsv(
      `relatorio-financeiro-${relatorio.inicio}-a-${relatorio.fim}.csv`,
      linhas,
    )
  }

  return (
    <div className="grid gap-5">
      <section className={ui.cartao} aria-labelledby="titulo-relatorios">
        <div className={ui.cartaoCabecalho}>
          <div>
            <h2 id="titulo-relatorios">Relatórios</h2>
            <p className={ui.ajuda}>
              {formatarMesAno(relatorio.inicio)} a {formatarMesAno(relatorio.fim)}
            </p>
          </div>
          <div className={`${estilos.barraFiltros} print:hidden`}>
            <div className={estilos.filtrosPeriodo} role="group" aria-label="Período do relatório">
              {PERIODOS_RELATORIO.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={periodo === item.id ? estilos.filtroAtivo : estilos.filtro}
                  onClick={() => setPeriodo(item.id)}
                  aria-pressed={periodo === item.id}
                >
                  {item.rotulo}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={cn(ui.botaoSecundario, ui.botaoPequeno)}
              onClick={exportar}
              disabled={relatorio.por_procedimento.length === 0}
              title="Baixar a receita por procedimento em CSV"
            >
              <Download size={14} aria-hidden="true" />
              CSV
            </button>
            <button
              type="button"
              className={cn(ui.botaoSecundario, ui.botaoPequeno)}
              onClick={() => window.print()}
              title="Imprimir ou salvar relatório em PDF"
            >
              <Printer size={14} aria-hidden="true" />
              PDF
            </button>
          </div>
        </div>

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
                  {item.variacao !== undefined && item.variacao !== null && item.variacao > 0 && (
                    <span className={estilos.variacaoAlta}>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </span>
                  )}
                  {item.variacao !== undefined && item.variacao !== null && item.variacao < 0 && (
                    <span className={estilos.variacaoBaixa}>
                      <ArrowDownRight size={14} aria-hidden="true" />
                    </span>
                  )}
                  <span>{item.detalhe}</span>
                </p>
              </article>
            )
          })}
        </div>
      </section>

      <div className={estilos.gradeRelatorios}>
        <section className={ui.cartao} aria-labelledby="titulo-receita-procedimento">
          <div className={ui.cartaoCabecalho}>
            <div>
              <h2 id="titulo-receita-procedimento">Receita por procedimento</h2>
              <p className={ui.ajuda}>Somente recebimentos pagos</p>
            </div>
          </div>

          {relatorio.por_procedimento.length === 0 ? (
            <p className={ui.ajuda}>Nenhum recebimento pago neste período.</p>
          ) : (
            <ul className="m-0 grid list-none gap-0 p-0">
              {relatorio.por_procedimento.map((item) => (
                <li key={item.procedimento} className={estilos.linhaRelatorio}>
                  <div className={estilos.legendaBarra}>
                    <span className="font-semibold">{item.procedimento}</span>
                    <span className="tabular-nums text-texto-suave">
                      <strong className="text-texto">{formatarMoeda(item.valor)}</strong> ·{' '}
                      {item.quantidade}
                    </span>
                  </div>
                  <div className={estilos.trilho}>
                    <div
                      className={estilos.barra}
                      style={{ width: `${Math.max((item.valor / maiorProcedimento) * 100, 2)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={ui.cartao} aria-labelledby="titulo-formas-relatorio">
          <div className={ui.cartaoCabecalho}>
            <div>
              <h2 id="titulo-formas-relatorio">Formas de pagamento</h2>
              <p className={ui.ajuda}>Participação na receita</p>
            </div>
          </div>

          {relatorio.formas.length === 0 ? (
            <p className={ui.ajuda}>Nenhum pagamento registrado neste período.</p>
          ) : (
            <ul className="m-0 grid list-none gap-0 p-0">
              {relatorio.formas.map((forma) => (
                <li key={forma.forma} className={estilos.linhaRelatorio}>
                  <div className={estilos.legendaBarra}>
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ background: CORES_FORMA[forma.forma] }}
                        aria-hidden="true"
                      />
                      {forma.rotulo}
                    </span>
                    <span className="tabular-nums text-texto-suave">
                      <strong className="text-texto">{formatarPercentual(forma.percentual)}</strong> ·{' '}
                      {formatarMoeda(forma.valor)}
                    </span>
                  </div>
                  <div className={estilos.trilho}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${forma.percentual}%`,
                        background: CORES_FORMA[forma.forma],
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={ui.cartao} aria-labelledby="titulo-receita-paciente">
        <div className={ui.cartaoCabecalho}>
          <div>
            <h2 id="titulo-receita-paciente">Receita por paciente</h2>
            <p className={ui.ajuda}>Somente recebimentos pagos no período</p>
          </div>
        </div>

        {porPaciente.length === 0 ? (
          <p className={ui.ajuda}>Nenhum recebimento pago neste período.</p>
        ) : (
          <ul className="m-0 grid list-none gap-0 p-0">
            {porPaciente.map((item) => (
              <li key={item.paciente.id} className={estilos.linhaRelatorio}>
                <div className={estilos.legendaBarra}>
                  <span className="inline-flex min-w-0 items-center gap-2 font-semibold">
                    <Avatar nome={item.paciente.nome} tipo="paciente" />
                    <span className="truncate">{item.paciente.nome}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-texto-suave">
                    <strong className="text-texto">{formatarMoeda(item.valor)}</strong> ·{' '}
                    {item.quantidade} {item.quantidade === 1 ? 'atendimento' : 'atendimentos'}
                  </span>
                </div>
                <div className={estilos.trilho}>
                  <div
                    className={estilos.barra}
                    style={{ width: `${Math.max((item.valor / maiorPaciente) * 100, 2)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={ui.cartao} aria-labelledby="titulo-inadimplencia">
        <div className={ui.cartaoCabecalho}>
          <div>
            <h2 id="titulo-inadimplencia">Inadimplência</h2>
            <p className={ui.ajuda}>
              {relatorio.inadimplentes.length}{' '}
              {relatorio.inadimplentes.length === 1 ? 'recebimento vencido' : 'recebimentos vencidos'} ·{' '}
              {formatarMoeda(relatorio.inadimplencia)} em aberto
            </p>
          </div>
          <Etiqueta variante={relatorio.inadimplentes.length > 0 ? 'perigo' : 'sucesso'}>
            {formatarPercentual(relatorio.percentual_inadimplencia)} da receita
          </Etiqueta>
        </div>

        {relatorio.inadimplentes.length === 0 ? (
          <p className={ui.ajuda}>Nenhum recebimento vencido. Tudo em dia.</p>
        ) : (
          <ul className={ui.lista}>
            {relatorio.inadimplentes.map((item) => (
              <li key={item.id} className={ui.itemListaDestaque}>
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar nome={item.paciente.nome} tipo="paciente" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{item.paciente.nome}</p>
                    <p className="text-[0.84rem] text-texto-suave">
                      {item.procedimento} · venceu em {formatarDataSemHora(item.vencimento)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-[750] tabular-nums">{formatarMoeda(item.valor)}</p>
                    <p className="text-[0.78rem] text-perigo">
                      {item.dias} {item.dias === 1 ? 'dia' : 'dias'} em atraso
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function EsqueletoRelatorio() {
  return (
    <div className="grid gap-5" aria-busy="true" aria-label="Carregando o relatório">
      <div className={estilos.gradeKpis}>
        {[0, 1, 2, 3].map((item) => (
          <BlocoEsqueleto key={item} className="h-[104px] rounded-raio" />
        ))}
      </div>
      <div className={estilos.gradeRelatorios}>
        <BlocoEsqueleto className="h-[260px] rounded-raio" />
        <BlocoEsqueleto className="h-[260px] rounded-raio" />
      </div>
    </div>
  )
}
