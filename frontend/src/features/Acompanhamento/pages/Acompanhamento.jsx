import { useEffect, useRef, useState } from 'react'
import Paginacao from '@/components/Paginacao'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { mensagemDeErro, obterPagina } from '@/services/api/cliente'
import * as servicos from '@/services/data/acompanhamentos'
import { listarSolicitacoes } from '@/services/data/solicitacoes'
import { cn } from '@/lib/utils'
import { Alerta, BlocoEsqueleto, ErroCarregamento, EsqueletoLista, Faixa, estilos as ui } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useAtualizacaoPeriodica } from '@/hooks/useAtualizacaoPeriodica'
import { trocarConteudo } from '@/utils/movimento'
import AbaConsultas from '../components/AbaConsultas'
import AbaDocumentos from '../components/AbaDocumentos'
import AbaAnamnese from '../components/AbaAnamnese'
import AbaLinhaDoTempo from '../components/AbaLinhaDoTempo'
import AbaParceiros from '../components/AbaParceiros'
import AbaSolicitacoes from '../components/AbaSolicitacoes'
import CabecalhoAcompanhamento from '../components/CabecalhoAcompanhamento'
import { estilos } from '../components/estilosAcompanhamento'

const ABAS = [
  { id: 'linha', rotulo: 'Linha do tempo' },
  { id: 'anamnese', rotulo: 'Anamnese' },
  { id: 'consultas', rotulo: 'Consultas' },
  { id: 'solicitacoes', rotulo: 'Solicitações' },
  { id: 'documentos', rotulo: 'Documentos' },
  { id: 'parceiros', rotulo: 'Parceiros' },
]

// O parceiro só tem acesso à anamnese do paciente, às solicitações destinadas a ele e aos próprios envios
const ABAS_PARCEIRO = [
  { id: 'anamnese', rotulo: 'Anamnese' },
  { id: 'solicitacoes', rotulo: 'Solicitações' },
  { id: 'documentos', rotulo: 'Meus envios' },
]

export default function Acompanhamento() {
  const { id } = useParams()
  const { usuario, ehMedico, ehParceiro } = useAuth()
  const [parametros, setParametros] = useSearchParams()

  const abas = ehParceiro ? ABAS_PARCEIRO : ABAS
  const abaAtual = abas.some((aba) => aba.id === parametros.get('aba')) ? parametros.get('aba') : abas[0].id

  const { dados: acompanhamento, erro, carregando, atualizar } = useAtualizacaoPeriodica(
    () => servicos.obterAcompanhamento(id), undefined, [id],
  )
  const { dados: contagens, atualizar: atualizarResumo } = useAtualizacaoPeriodica(
    () => servicos.obterResumoAcompanhamento(id), undefined, [id],
  )

  // Troca de aba mantendo o histórico do navegador; `extras` vira parâmetro da URL. O painel segura a altura até
  // o conteúdo novo chegar e, se o topo dele estiver fora da tela (ex.: um item da linha do tempo), rola até lá.
  const painel = useRef(null)
  function irParaAba(aba, extras = {}) {
    if (aba !== abaAtual) trocarConteudo(painel.current)
    setParametros({ aba, ...extras })
  }

  if (carregando && !acompanhamento) return <EsqueletoAcompanhamento />

  if (!acompanhamento) {
    const status = erro?.response?.status
    return (
      <div className={estilos.pilha}>
        <Alerta tipo="erro">
          {status === 404 || status === 403
            ? mensagemDeErro(erro)
            : mensagemDeErro(erro, 'Não foi possível carregar o acompanhamento.')}
        </Alerta>
        <p>
          <button type="button" className={ui.botaoSecundario} onClick={atualizar}>Tentar novamente</button>{' '}
          <Link to="/acompanhamentos">Voltar</Link>
        </p>
      </div>
    )
  }

  const editavel = acompanhamento.status === 'ativo'
  const contexto = { acompanhamento, usuario, ehMedico, ehParceiro, editavel, atualizar: async () => { await Promise.all([atualizar(), atualizarResumo()]) }, irParaAba }

  return (
    <div className={estilos.pilha}>
      <CabecalhoAcompanhamento {...contexto} />

      {/* Erro de uma atualização periódica: mantém os dados já carregados na tela */}
      <ErroCarregamento erro={erro} />

      {!editavel && (
        <Alerta tipo="alerta">
          Este acompanhamento está inativo e fica disponível apenas para consulta.
          {ehMedico && ' Ative o acompanhamento para registrar novas informações.'}
        </Alerta>
      )}

      <div className={cn(estilos.abas, 'animate-entrar')} role="tablist" aria-label="Seções do acompanhamento">
        {abas.map((aba) => (
          <button
            key={aba.id}
            type="button"
            role="tab"
            id={`aba-${aba.id}`}
            aria-selected={abaAtual === aba.id}
            aria-controls={`painel-${aba.id}`}
            className={abaAtual === aba.id ? estilos.abaAtiva : estilos.aba}
            onClick={() => irParaAba(aba.id)}
          >
            {aba.rotulo}
            {contagens?.[aba.id] > 0 && <span className={estilos.contador}>{contagens[aba.id]}</span>}
          </button>
        ))}
      </div>

      {/* scroll-mt: ao rolar até o painel, as abas (e a barra do topo, no celular) continuam à vista */}
      <div
        ref={painel}
        role="tabpanel"
        id={`painel-${abaAtual}`}
        aria-labelledby={`aba-${abaAtual}`}
        className={cn(ui.cartao, 'scroll-mt-20 ate-900:scroll-mt-44')}
      >
        <ConteudoAba key={`${id}-${abaAtual}-${usuario.id}`} aba={abaAtual} solicitacaoInicial={parametros.get('solicitacao')} {...contexto} />
      </div>
    </div>
  )
}

/** Página carregando: faixa com avatar, título e pessoas, o cartão das etapas e uma lista. */
function EsqueletoAcompanhamento() {
  return (
    <div className={estilos.pilha} role="status">
      <span className="visualmente-oculto">Carregando o acompanhamento…</span>
      <Faixa como="header" aria-hidden="true">
        <div className="esqueleto-faixa flex items-center gap-4">
          <BlocoEsqueleto className="size-[2.9rem] shrink-0 rounded-full" />
          <div className="grid min-w-0 flex-1 gap-[0.6rem]">
            <BlocoEsqueleto className="h-3 w-32" />
            <BlocoEsqueleto className="h-7 w-80 max-w-full" />
            <BlocoEsqueleto className="h-3.5 w-[28rem] max-w-full" />
          </div>
        </div>
      </Faixa>
      <div className={ui.cartao} aria-hidden="true">
        <BlocoEsqueleto className="h-9 w-[26rem] max-w-full rounded-full" />
      </div>
      <div className={ui.cartao} aria-hidden="true">
        <EsqueletoLista />
      </div>
    </div>
  )
}

/** Cada aba busca apenas o que precisa; o histórico completo nunca bloqueia o cabeçalho. */
function ConteudoAba({ aba, solicitacaoInicial, ...contexto }) {
  const { acompanhamento, ehMedico, atualizar: atualizarCabecalho } = contexto
  const [pagina, setPagina] = useState(1)
  const [tipos, setTipos] = useState([])
  const [recentes, setRecentes] = useState(false)
  const [categoria, setCategoria] = useState('')
  const [busca, setBusca] = useState('')
  const [buscaAplicada, setBuscaAplicada] = useState('')
  const base = `/follow-ups/${acompanhamento.id}`
  // Busca ao digitar, com uma pausa: cada consulta pode rodar OCR na primeira vez.
  useEffect(() => {
    if (aba !== 'documentos') return undefined
    const temporizador = setTimeout(() => {
      setBuscaAplicada(busca.trim())
      setPagina(1)
    }, 400)
    return () => clearTimeout(temporizador)
  }, [aba, busca])
  const { dados, erro, carregando, atualizar } = useAtualizacaoPeriodica(async () => {
    const parametros = { pagina }
    if (aba === 'anamnese') return { anamnese: await servicos.obterAnamnese(acompanhamento.id) }
    if (aba === 'parceiros') return { parceiros: await servicos.listarParceirosDoAcompanhamento(acompanhamento.id) }
    if (aba === 'linha') return { lista: await obterPagina(`${base}/timeline`, { ...parametros, tipos: tipos.length ? tipos.join(',') : undefined, recentes }) }
    if (aba === 'consultas') return { lista: await obterPagina(`${base}/consultations`, parametros) }
    if (aba === 'solicitacoes') {
      const [lista, parceiros] = await Promise.all([
        obterPagina(`${base}/requests`, parametros),
        ehMedico ? servicos.listarParceirosDoAcompanhamento(acompanhamento.id) : [],
      ])
      return { lista, parceiros }
    }
    const [lista, solicitacoes] = await Promise.all([
      obterPagina(`${base}/documents`, {
        ...parametros,
        categoria: categoria || undefined,
        busca: buscaAplicada.length >= 2 ? buscaAplicada : undefined,
      }),
      listarSolicitacoes(acompanhamento.id, { status: 'pendente' }),
    ])
    return { lista, solicitacoes }
  }, undefined, [pagina, tipos.join(','), recentes, categoria, buscaAplicada], aba === 'documentos')
  useEffect(() => { if (dados?.lista) setPagina(dados.lista.pagina) }, [dados?.lista?.pagina])

  const atualizarTudo = async () => { await Promise.all([atualizar(), atualizarCabecalho()]) }
  const propriedades = { ...contexto, atualizar: atualizarTudo }
  function mudarFiltro(acao, valor) { acao(valor); setPagina(1) }

  return (
    <>
      <ErroCarregamento erro={erro} />
      {erro && !dados && <button type="button" className={ui.botaoSecundario} onClick={atualizar}>Tentar novamente</button>}
      {carregando && !dados && <EsqueletoLista texto="Carregando esta seção…" />}
      {/* Aba, filtro e página zeram os dados: o conteúdo remonta e entra com fade + 4px. O polling não. */}
      {dados && <div className="animate-entrar">
        {aba === 'anamnese' && <AbaAnamnese anamnese={dados.anamnese} {...propriedades} />}
        {aba === 'parceiros' && <AbaParceiros parceiros={dados.parceiros} {...propriedades} />}
        {aba === 'linha' && <AbaLinhaDoTempo eventos={dados.lista.itens} filtro={tipos} setFiltro={(valor) => mudarFiltro(setTipos, valor)} recentesPrimeiro={recentes} setRecentesPrimeiro={(valor) => mudarFiltro(setRecentes, valor)} {...propriedades} />}
        {aba === 'consultas' && <AbaConsultas consultas={dados.lista.itens} {...propriedades} />}
        {aba === 'solicitacoes' && <AbaSolicitacoes solicitacoes={dados.lista.itens} parceiros={dados.parceiros} {...propriedades} />}
        {aba === 'documentos' && <AbaDocumentos documentos={dados.lista.itens} solicitacoes={dados.solicitacoes} solicitacaoInicial={solicitacaoInicial} filtro={categoria} setFiltro={(valor) => mudarFiltro(setCategoria, valor)} busca={busca} setBusca={setBusca} buscaAplicada={buscaAplicada} carregando={carregando} {...propriedades} />}
      </div>}
      <Paginacao dados={dados?.lista} aoMudar={setPagina} carregando={carregando} />
    </>
  )
}
