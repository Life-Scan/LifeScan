import { CircleX, Pencil, Search, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'

import Paginacao from '../../../components/Paginacao'
import {
  Avatar,
  BlocoEsqueleto,
  ErroCarregamento,
  EstadoVazio,
  Etiqueta,
  estilos as ui,
} from '../../../components/ui'
import { cn } from '@/lib/utils'
import { useAtualizacaoPeriodica } from '../../../hooks/useAtualizacaoPeriodica'
import { listarRecebimentos } from '../../../services/data/financeiro'
import { formatarDataSemHora, formatarMesAno, formatarMoeda } from '../../../utils/formatacao'
import { estilos } from '../estilosFinanceiro'
import {
  FILTROS_RECEBIMENTOS,
  FORMAS_PAGAMENTO,
  intervaloDoPeriodo,
  ROTULOS_FORMA,
  SITUACOES,
} from '../utils'
import { ModalCancelamento } from './ModalCancelamento'
import { ModalPagamento } from './ModalPagamento'
import { ModalRecebimento } from './ModalRecebimento'

const PERIODOS = [
  { id: '', rotulo: 'Todos os períodos' },
  { id: 'mes', rotulo: 'Este mês' },
  { id: '3-meses', rotulo: 'Últimos 3 meses' },
  { id: 'ano', rotulo: 'Este ano' },
]

/** Contas a receber do consultório, com filtros no servidor e paginação. */
export function Recebimentos({ filtroInicial = '', versao = 0, aoAtualizar }) {
  const [textoBusca, setTextoBusca] = useState('')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState(filtroInicial)
  const [periodo, setPeriodo] = useState('')
  const [forma, setForma] = useState('')
  const [pagina, setPagina] = useState(1)
  const [pagamento, setPagamento] = useState(null)
  const [edicao, setEdicao] = useState(null)
  const [cancelamento, setCancelamento] = useState(null)

  useEffect(() => {
    const temporizador = setTimeout(() => {
      setBusca(textoBusca.trim())
      setPagina(1)
    }, 200)
    return () => clearTimeout(temporizador)
  }, [textoBusca])

  const intervalo = periodo ? intervaloDoPeriodo(periodo) : null

  const { dados, erro, carregando, atualizar } = useAtualizacaoPeriodica(
    () =>
      listarRecebimentos({
        pagina,
        ...(filtro ? { situacao: filtro } : {}),
        ...(forma ? { forma_pagamento: forma } : {}),
        ...(busca ? { busca } : {}),
        ...(intervalo ? intervalo : {}),
      }),
    undefined,
    [filtro, forma, busca, periodo, pagina, versao],
    true,
  )

  function limparFiltros() {
    setTextoBusca('')
    setBusca('')
    setFiltro('')
    setPeriodo('')
    setForma('')
    setPagina(1)
  }

  function aoConcluirAcao() {
    atualizar()
    aoAtualizar?.()
  }

  const temFiltro = Boolean(busca) || Boolean(filtro) || Boolean(periodo) || Boolean(forma)

  return (
    <section className={ui.cartao} aria-labelledby="titulo-recebimentos">
      <div className={ui.cartaoCabecalho}>
        <div>
          <h2 id="titulo-recebimentos">Recebimentos</h2>
          <p className={ui.ajuda}>
            {dados ? `${dados.total} ${dados.total === 1 ? 'lançamento' : 'lançamentos'}` : 'Carregando…'}
            {intervalo ? ` · ${formatarMesAno(intervalo.inicio)} a ${formatarMesAno(intervalo.fim)}` : ''}
          </p>
        </div>
        <div className={estilos.barraFiltros}>
          <label className="visualmente-oculto" htmlFor="forma-recebimentos">
            Forma de pagamento
          </label>
          <select
            id="forma-recebimentos"
            className={estilos.periodo}
            value={forma}
            onChange={(evento) => {
              setForma(evento.target.value)
              setPagina(1)
            }}
          >
            <option value="">Todas as formas</option>
            {FORMAS_PAGAMENTO.map((item) => (
              <option key={item} value={item}>
                {ROTULOS_FORMA[item]}
              </option>
            ))}
          </select>

          <label className="visualmente-oculto" htmlFor="periodo-recebimentos">
            Período
          </label>
          <select
            id="periodo-recebimentos"
            className={estilos.periodo}
            value={periodo}
            onChange={(evento) => {
              setPeriodo(evento.target.value)
              setPagina(1)
            }}
          >
            {PERIODOS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.rotulo}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-4 grid gap-3">
        <div className={estilos.busca}>
          <Search size={16} className={estilos.iconeBusca} aria-hidden="true" />
          <label className="visualmente-oculto" htmlFor="busca-recebimentos">
            Buscar recebimentos
          </label>
          <input
            id="busca-recebimentos"
            type="search"
            value={textoBusca}
            onChange={(evento) => setTextoBusca(evento.target.value)}
            placeholder="Buscar por paciente ou procedimento"
          />
        </div>

        <div className="flex flex-wrap items-center gap-[0.4rem]" role="group" aria-label="Filtrar por situação">
          {FILTROS_RECEBIMENTOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={filtro === item.id ? estilos.filtroAtivo : estilos.filtro}
              onClick={() => {
                setFiltro(item.id)
                setPagina(1)
              }}
              aria-pressed={filtro === item.id}
            >
              {item.rotulo}
            </button>
          ))}
          {temFiltro && (
            <button type="button" className={ui.botaoLink} onClick={limparFiltros}>
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {erro && !dados ? (
        <ErroCarregamento erro={erro} />
      ) : carregando && !dados ? (
        <TabelaCarregando />
      ) : dados?.itens.length === 0 ? (
        <EstadoVazio icone={temFiltro ? Search : Wallet} titulo="Nenhum recebimento encontrado">
          {temFiltro ? (
            <>Ajuste a busca, o período ou volte para <strong>Todos</strong>.</>
          ) : (
            <>Use <strong>Lançar receita</strong> para registrar o primeiro recebimento.</>
          )}
        </EstadoVazio>
      ) : (
        <>
          <div className={estilos.tabelaEnvoltorio}>
            <table className={estilos.tabela}>
              <thead>
                <tr>
                  <th scope="col" className={estilos.th}>Paciente</th>
                  <th scope="col" className={estilos.th}>Procedimento</th>
                  <th scope="col" className={estilos.th}>Vencimento</th>
                  <th scope="col" className={cn(estilos.th, 'text-right')}>Valor</th>
                  <th scope="col" className={estilos.th}>Situação</th>
                  <th scope="col" className={estilos.th}>Forma</th>
                  <th scope="col" className={cn(estilos.th, 'text-right')}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {dados.itens.map((item) => {
                  const situacao = SITUACOES[item.situacao]
                  const emAberto = item.status === 'pendente'
                  return (
                    <tr key={item.id} className={estilos.linha}>
                      <td className={estilos.td}>
                        <div className={estilos.paciente}>
                          <Avatar nome={item.paciente.nome} tipo="paciente" />
                          <span className={estilos.pacienteNome}>{item.paciente.nome}</span>
                        </div>
                      </td>
                      <td className={estilos.td}>
                        <span>{item.procedimento.nome}</span>
                        <span className="block text-[0.78rem] text-texto-suave">
                          {formatarMesAno(item.competencia)}
                        </span>
                      </td>
                      <td className={cn(estilos.td, 'tabular-nums')}>
                        {formatarDataSemHora(item.vencimento)}
                        {item.situacao === 'atrasado' && (
                          <span className="block text-[0.78rem] font-semibold text-perigo">em atraso</span>
                        )}
                      </td>
                      <td className={cn(estilos.td, 'text-right', estilos.valor)}>
                        {formatarMoeda(item.valor)}
                      </td>
                      <td className={estilos.td}>
                        <Etiqueta variante={situacao.variante}>{situacao.rotulo}</Etiqueta>
                        {item.situacao === 'cancelado' && item.motivo_cancelamento && (
                          <span className="mt-1 block max-w-[190px] text-[0.76rem] leading-[1.3] text-texto-suave">
                            {item.motivo_cancelamento}
                          </span>
                        )}
                      </td>
                      <td className={estilos.td}>
                        {item.forma_pagamento ? ROTULOS_FORMA[item.forma_pagamento] : '—'}
                      </td>
                      <td className={cn(estilos.td, 'text-right')}>
                        {emAberto ? (
                          <div className="flex flex-wrap justify-end gap-1">
                            <button
                              type="button"
                              className={cn(ui.botao, ui.botaoPequeno)}
                              onClick={() => setPagamento(item)}
                              title={`Registrar pagamento de ${item.paciente.nome}`}
                            >
                              Registrar
                            </button>
                            <button
                              type="button"
                              className={estilos.acaoIcone}
                              onClick={() => setEdicao(item)}
                              title={`Editar lançamento de ${item.paciente.nome}`}
                              aria-label={`Editar lançamento de ${item.paciente.nome}`}
                            >
                              <Pencil size={15} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={`${estilos.acaoIcone} hover:bg-perigo-clara hover:text-perigo`}
                              onClick={() => setCancelamento(item)}
                              title={`Cancelar lançamento de ${item.paciente.nome}`}
                              aria-label={`Cancelar lançamento de ${item.paciente.nome}`}
                            >
                              <CircleX size={16} aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[0.82rem] text-texto-suave">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className={estilos.rodapeTabela}>
            <p>
              Mostrando <strong className="text-texto">{dados.itens.length}</strong> de{' '}
              <strong className="text-texto">{dados.total}</strong>{' '}
              {dados.total === 1 ? 'lançamento' : 'lançamentos'}
            </p>
          </div>
          <Paginacao dados={dados} aoMudar={setPagina} carregando={carregando} />
        </>
      )}

      <ModalPagamento
        recebimento={pagamento}
        aoFechar={() => setPagamento(null)}
        aoSalvar={aoConcluirAcao}
      />

      <ModalRecebimento
        aberto={Boolean(edicao)}
        recebimento={edicao}
        aoFechar={() => setEdicao(null)}
        aoSalvar={aoConcluirAcao}
      />

      <ModalCancelamento
        recebimento={cancelamento}
        aoFechar={() => setCancelamento(null)}
        aoSalvar={aoConcluirAcao}
      />
    </section>
  )
}

function TabelaCarregando() {
  return (
    <div className="grid gap-2" role="status">
      <span className="visualmente-oculto">Carregando os recebimentos</span>
      {[0, 1, 2, 3, 4].map((linha) => (
        <div key={linha} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_90px_90px_80px] items-center gap-4 border-b border-borda py-3">
          <BlocoEsqueleto className="h-9 w-full rounded-full" />
          <BlocoEsqueleto className="h-4 w-3/4" />
          <BlocoEsqueleto className="h-4 w-16" />
          <BlocoEsqueleto className="h-4 w-16" />
          <BlocoEsqueleto className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  )
}
