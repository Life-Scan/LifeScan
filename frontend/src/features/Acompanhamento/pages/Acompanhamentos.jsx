import { Lock, LockOpen, Pencil, Plus, Route, Search, Trash2, X } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'

import { alterarStatusAcompanhamento, editarAcompanhamento, excluirAcompanhamento } from '@/services/data/acompanhamentos'
import { mensagemDeErro, obterPagina } from '@/services/api/cliente'
import { useConfirmar } from '@/components/Confirmacao'
import FormularioNovoAcompanhamento from '../components/FormularioNovoAcompanhamento'
import Modal from '@/components/Modal'
import Paginacao from '@/components/Paginacao'
import { Alerta, Avatar, ErroCarregamento, EsqueletoLista, EstadoVazio, Etiqueta, Faixa, estilos as ui } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { useAtualizacaoPeriodica } from '@/hooks/useAtualizacaoPeriodica'
import { ROTULOS_PASSO, formatarData } from '@/utils/formatacao'
import { estilos } from '@/components/estilosPaginas'

// Tempo para a janela sair antes de a página trocar (--duracao-janela-sai é 260ms)
const SAIDA_JANELA_MS = 220

export default function Acompanhamentos() {
  const [aviso, setAviso] = useState(null)
  const [editando, setEditando] = useState(null)
  const [textoBusca, setTextoBusca] = useState('')
  const [busca, setBusca] = useState('')
  useEffect(() => {
    const temporizador = setTimeout(() => setBusca(textoBusca.trim()), 250)
    return () => clearTimeout(temporizador)
  }, [textoBusca])
  const { ehMedico, ehParceiro } = useAuth()
  // O modal "Novo acompanhamento" fica na URL (?novo): /acompanhamentos/novo redireciona para cá com ele
  // aberto, e o voltar do navegador fecha o modal
  const [parametros, setParametros] = useSearchParams()
  const situacao = parametros.get('situacao') === 'inativos' ? 'inativos' : 'ativos'
  const status = situacao === 'ativos' ? 'ativo' : 'encerrado'
  const [paginacao, setPaginacao] = useState({ status, busca, numero: 1 })
  const pagina = paginacao.status === status && paginacao.busca === busca ? paginacao.numero : 1
  const setPagina = (numero) => setPaginacao({ status, busca, numero })
  const novoAberto = ehMedico && parametros.has('novo')
  const { dados, erro, carregando, atualizar } = useAtualizacaoPeriodica(async () => {
    const [lista, outra] = await Promise.all([
      obterPagina('/follow-ups', { pagina, status, busca }),
      obterPagina('/follow-ups', { tamanho: 1, status: status === 'ativo' ? 'encerrado' : 'ativo', busca }),
    ])
    return { ...lista, status, busca, contagens: { [situacao]: lista.total, [situacao === 'ativos' ? 'inativos' : 'ativos']: outra.total } }
  }, undefined, [pagina, status, busca])
  const atuais = dados?.status === status && dados?.busca === busca ? dados : null
  const acompanhamentos = atuais?.itens

  function mudarSituacao(valor) {
    const novos = new URLSearchParams(parametros)
    novos.set('situacao', valor)
    novos.delete('novo')
    setParametros(novos)
    setAviso(null)
  }

  function navegarAbas(evento) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(evento.key)) return
    evento.preventDefault()
    const destino = evento.key === 'Home' ? 'ativos' : evento.key === 'End' ? 'inativos' : situacao === 'ativos' ? 'inativos' : 'ativos'
    mudarSituacao(destino)
    document.getElementById(`aba-acompanhamentos-${destino}`)?.focus()
  }

  // Criou: a janela sai e só então a página do acompanhamento abre (trocar na hora cortaria a saída)
  const navegar = useNavigate()
  const espera = useRef(null)
  useEffect(() => () => clearTimeout(espera.current), [])
  function abrirCriado(id) {
    setParametros({}, { replace: true })
    espera.current = setTimeout(() => navegar(`/acompanhamentos/${id}`), SAIDA_JANELA_MS)
  }

  useEffect(() => { if (dados) setPaginacao({ status: dados.status, busca: dados.busca, numero: dados.pagina }) }, [dados?.pagina, dados?.status, dados?.busca])

  return (
    <div className={cn(estilos.pilha, 'scroll-mt-8 ate-900:scroll-mt-32')}>
      <Faixa como="header" aria-labelledby="titulo-acompanhamentos">
        <div className={estilos.faixaTopo}>
          <div>
            <p className={ui.sobretituloFaixa}>Cuidado</p>
            <h1 id="titulo-acompanhamentos" className={estilos.tituloFaixa}>
              {ehMedico ? 'Acompanhamentos' : ehParceiro ? 'Pacientes' : 'Meus acompanhamentos'}
            </h1>
            <p className={estilos.subtituloFaixa}>
              {ehMedico
                ? 'Acompanhe o tratamento de cada paciente.'
                : ehParceiro
                  ? 'Pacientes em cujo tratamento o médico incluiu você.'
                : 'Seus tratamentos e acompanhamentos com o médico.'}
            </p>
          </div>
          {ehMedico && (
            <button type="button" className={ui.botaoFaixaPrimario} onClick={() => setParametros({ situacao, novo: '' })}>
              <Plus size={16} aria-hidden="true" />
              Novo acompanhamento
            </button>
          )}
        </div>
      </Faixa>

      <Modal
        aberto={novoAberto}
        aoFechar={() => setParametros({ situacao }, { replace: true })}
        icone={Route}
        titulo="Novo acompanhamento"
        descricao="Abra o acompanhamento de tratamento de um paciente cadastrado."
      >
        <FormularioNovoAcompanhamento aoCriar={abrirCriado} aoCancelar={() => setParametros({ situacao }, { replace: true })} />
      </Modal>

      <Modal aberto={Boolean(editando)} aoFechar={() => setEditando(null)} titulo="Editar acompanhamento" icone={Pencil}>
        {editando && <FormularioEdicao acompanhamento={editando} aoCancelar={() => setEditando(null)} aoSalvar={async () => {
          setEditando(null)
          setAviso({ tipo: 'sucesso', mensagem: 'Acompanhamento atualizado.' })
          await atualizar()
        }} />}
      </Modal>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borda pb-3">
      <div className="flex gap-2" role="tablist" aria-label="Situação dos acompanhamentos">
        {['ativos', 'inativos'].map((valor) => <button
          key={valor} id={`aba-acompanhamentos-${valor}`} type="button" role="tab"
          aria-selected={situacao === valor} aria-controls="lista-acompanhamentos" tabIndex={situacao === valor ? 0 : -1}
          className={estilos.abaPacientes} onClick={() => mudarSituacao(valor)} onKeyDown={navegarAbas}
        >
          {valor === 'ativos' ? 'Ativos' : 'Inativos'}
          {dados && <span className={estilos.contagem}>{dados.contagens[valor]}</span>}
        </button>)}
      </div>
      <div role="search" aria-label="Buscar acompanhamentos" className="relative w-full max-w-md">
        <label className="visualmente-oculto" htmlFor="busca-acompanhamentos">Buscar por nome do paciente ou título do acompanhamento</label>
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-primaria" />
        <input id="busca-acompanhamentos" type="text" role="searchbox" placeholder="Buscar paciente, doença ou tratamento…" value={textoBusca} maxLength={255}
          className="pl-10 pr-10" onChange={(evento) => {
            setTextoBusca(evento.target.value)
            if (!evento.target.value.trim()) setBusca('')
          }} />
        {textoBusca && <button type="button" onClick={() => { setTextoBusca(''); setBusca('') }} aria-label="Limpar busca"
          className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-1 text-texto-suave hover:text-primaria">
          <X size={16} aria-hidden="true" />
        </button>}
      </div>
      </div>

      {aviso && <Alerta tipo={aviso.tipo}>{aviso.mensagem}</Alerta>}
      <ErroCarregamento erro={erro} />
      <div id="lista-acompanhamentos" role="tabpanel" aria-labelledby={`aba-acompanhamentos-${situacao}`} className="grid gap-4" tabIndex={0}>
      {(carregando || !erro) && !acompanhamentos && <EsqueletoLista avatar texto="Carregando acompanhamentos…" />}
      {acompanhamentos?.length === 0 && (
        <EstadoVazio
          icone={Route}
          titulo={busca ? 'Nenhum acompanhamento encontrado' : `Nenhum acompanhamento ${situacao === 'ativos' ? 'ativo' : 'inativo'}`}
        >
          {busca ? `Nenhum acompanhamento ${situacao === 'ativos' ? 'ativo' : 'inativo'} corresponde a “${busca}”. Tente outro nome ou título, ou consulte a outra aba.` : situacao === 'inativos' ? 'Os acompanhamentos inativados aparecem nesta aba, com os dados preservados.' : ehMedico ? (
            <>
              Cadastre um paciente no <Link to="/painel">Painel</Link> e abra o acompanhamento dele em &quot;Novo
              acompanhamento&quot;.
            </>
          ) : ehParceiro ? (
            'Quando um médico atribuir você a um tratamento, o paciente aparece aqui.'
          ) : (
            'Seu médico ainda não abriu um acompanhamento para você.'
          )}
        </EstadoVazio>
      )}
      {acompanhamentos?.length > 0 && (
        <ul className={cn(ui.lista, 'animate-entrar')}>
          {acompanhamentos.map((acompanhamento) => (
            <ItemAcompanhamento key={acompanhamento.id} acompanhamento={acompanhamento} ehMedico={ehMedico} ehParceiro={ehParceiro}
              aoEditar={() => setEditando(acompanhamento)} aoAtualizar={atualizar} aoAvisar={setAviso} />
          ))}
        </ul>
      )}
      <Paginacao dados={atuais} aoMudar={setPagina} carregando={carregando} />
      </div>
    </div>
  )
}

function ItemAcompanhamento({ acompanhamento, ehMedico, ehParceiro, aoEditar, aoAtualizar, aoAvisar }) {
  const confirmar = useConfirmar()
  const [ocupado, setOcupado] = useState(false)
  const ativo = acompanhamento.status === 'ativo'

  async function agir(exclusao = false) {
    setOcupado(true)
    try {
      const confirmado = await confirmar(exclusao ? {
        titulo: 'Excluir este acompanhamento definitivamente?',
        mensagem: `O acompanhamento “${acompanhamento.titulo}”, de ${acompanhamento.paciente.nome}, será apagado com documentos e arquivos, consultas, prescrições, solicitações, agendamentos e vínculos dos parceiros. A anamnese do paciente só será apagada se este for seu último acompanhamento. As contas serão mantidas. Esta ação não pode ser desfeita.`,
        rotuloConfirmar: 'Excluir definitivamente', perigo: true,
      } : {
        titulo: `${ativo ? 'Inativar' : 'Ativar'} este acompanhamento?`,
        mensagem: ativo ? 'Os dados serão preservados e o acompanhamento ficará disponível na aba Inativos, apenas para consulta.' : 'O acompanhamento voltará à aba Ativos e permitirá novos registros.',
        rotuloConfirmar: ativo ? 'Inativar acompanhamento' : 'Ativar acompanhamento', perigo: ativo,
      })
      if (!confirmado) return
      const resultado = exclusao ? await excluirAcompanhamento(acompanhamento.id)
        : await alterarStatusAcompanhamento(acompanhamento.id, ativo ? 'encerrado' : 'ativo')
      aoAvisar({ tipo: resultado.limpezaPendente ? 'alerta' : 'sucesso', mensagem: exclusao ? resultado.mensagem : `Acompanhamento ${ativo ? 'inativado' : 'ativado'}.` })
      await aoAtualizar()
    } catch (erro) {
      aoAvisar({ tipo: 'erro', mensagem: mensagemDeErro(erro) })
    } finally {
      setOcupado(false)
    }
  }

  return <li className={ui.itemLista}>
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className={ui.pessoa}>
        <Avatar nome={acompanhamento.paciente.nome} />
        <div className="min-w-0">
          <Link to={`/acompanhamentos/${acompanhamento.id}`} className={estilos.linkItem}>{ehParceiro ? acompanhamento.paciente.nome : acompanhamento.titulo}</Link>
          <div className={estilos.meta}>
            {ehParceiro && <span>{acompanhamento.titulo}</span>}
            <span>{ehMedico ? acompanhamento.paciente.nome : `Médico(a): ${acompanhamento.medico.nome}`}</span>
            <span>Aberto em {formatarData(acompanhamento.criado_em)}</span>
            <span>Atualizado em {formatarData(acompanhamento.atualizado_em)}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Etiqueta variante="primaria">Passo: {ROTULOS_PASSO[acompanhamento.passo_atual]}</Etiqueta>
        {ehMedico && <>
          <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={aoEditar} disabled={ocupado} title="Editar acompanhamento" aria-label={`Editar ${acompanhamento.titulo}`}><Pencil size={15} aria-hidden="true" /></button>
          <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={() => agir()} disabled={ocupado}>
            {ativo ? <Lock size={14} aria-hidden="true" /> : <LockOpen size={14} aria-hidden="true" />}{ativo ? 'Inativar' : 'Ativar'}
          </button>
          <button type="button" className={cn(ui.botaoPerigo, ui.botaoPequeno)} onClick={() => agir(true)} disabled={ocupado} title="Excluir acompanhamento" aria-label={`Excluir ${acompanhamento.titulo}`}><Trash2 size={15} aria-hidden="true" /></button>
        </>}
      </div>
    </div>
  </li>
}

function FormularioEdicao({ acompanhamento, aoCancelar, aoSalvar }) {
  const [titulo, setTitulo] = useState(acompanhamento.titulo)
  const [descricao, setDescricao] = useState(acompanhamento.descricao ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    setSalvando(true)
    try {
      await editarAcompanhamento(acompanhamento.id, { titulo: titulo.trim(), descricao: descricao.trim() || null })
      await aoSalvar()
    } catch (falha) {
      setErro(mensagemDeErro(falha))
    } finally {
      setSalvando(false)
    }
  }
  return <form className={ui.formulario} onSubmit={enviar}>
    <p className={ui.ajuda}>Paciente: {acompanhamento.paciente.nome}</p>
    <fieldset disabled={salvando} className="m-0 grid min-w-0 gap-4 border-0 p-0">
      <legend className="visualmente-oculto">Dados do acompanhamento</legend>
      <div><label htmlFor="editar-titulo-acompanhamento">Título</label><input id="editar-titulo-acompanhamento" value={titulo} onChange={(evento) => setTitulo(evento.target.value)} required minLength={3} maxLength={150} /></div>
      <div><label htmlFor="editar-descricao-acompanhamento">Descrição (opcional)</label><textarea id="editar-descricao-acompanhamento" value={descricao} onChange={(evento) => setDescricao(evento.target.value)} maxLength={5000} /></div>
      <Alerta tipo="erro">{erro}</Alerta>
      <div className={ui.acoes}><button type="submit" className={ui.botao}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button><button type="button" className={ui.botaoSecundario} onClick={aoCancelar}>Cancelar</button></div>
    </fieldset>
  </form>
}
