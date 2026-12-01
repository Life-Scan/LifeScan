import { ArrowLeft, Check, Pencil, Plus, Settings2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { mensagemDeErro } from '../../api/cliente'
import { adicionarEtapa, editarEtapa, excluirEtapa, listarEtapas } from '../../api/servicos'
import { useConfirmar } from '../../components/Confirmacao'
import Modal from '../../components/Modal'
import { Alerta, Avatar, Etiqueta, Faixa, estilos as ui } from '../../components/ui'
import { cn } from '@/lib/utils'
import { PASSOS, ROTULOS_PASSO, formatarData } from '../../utils/formatacao'
import { estilos, passo as estilosPasso } from './estilosAcompanhamento'

function etapasPadraoDoAcompanhamento(acompanhamento) {
  const indiceAtual = PASSOS.indexOf(acompanhamento.passo_atual)
  return PASSOS.map((chave, indice) => ({
    id: chave,
    titulo: ROTULOS_PASSO[chave],
    ordem: indice + 1,
    concluida: indice < indiceAtual,
    atual: indice === indiceAtual,
    temporaria: true,
  }))
}

export default function CabecalhoAcompanhamento({ acompanhamento, ehMedico, ehParceiro, editavel, atualizar }) {
  const [etapas, setEtapas] = useState(() => etapasPadraoDoAcompanhamento(acompanhamento))
  const [modalAberto, setModalAberto] = useState(false)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const ativo = acompanhamento.status === 'ativo'

  const carregarEtapas = useCallback(async () => {
    try {
      const lista = await listarEtapas(acompanhamento.id)
      setEtapas(lista)
    } catch {
      // mantém fallback visual caso a listagem falhe
    }
  }, [acompanhamento.id])

  useEffect(() => {
    let ativo = true
    listarEtapas(acompanhamento.id)
      .then((lista) => {
        if (ativo) setEtapas(lista)
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [acompanhamento.id])

  async function executar(acao) {
    setErro('')
    setOcupado(true)
    try {
      const resultado = await acao()
      if (Array.isArray(resultado)) setEtapas(resultado)
      else await carregarEtapas()
      await atualizar()
    } catch (erroAcao) {
      setErro(mensagemDeErro(erroAcao))
    } finally {
      setOcupado(false)
    }
  }

  function mudarEtapa(etapa) {
    if (etapa.atual || etapa.temporaria) return
    executar(() => editarEtapa(acompanhamento.id, etapa.id, { atual: true }))
  }

  const podeMudarPasso = ehMedico && editavel

  return (
    <>
      {/* Faixa escura: identificação do acompanhamento. O sobretítulo é o caminho de volta para a lista. */}
      <Faixa como="header" aria-labelledby="titulo-acompanhamento">
        {/* Entra no lugar do esqueleto da página; a faixa fica, para o verde não piscar */}
        <div className={cn(estilos.cabecalhoTopo, 'animate-entrar')}>
          <div className={estilos.identificacao}>
            <Avatar nome={acompanhamento.paciente.nome} grande />
            <div>
              <Link to="/acompanhamentos" className={ui.sobretituloFaixaLink}>
                <ArrowLeft size={13} aria-hidden="true" />
                {ehParceiro ? 'Pacientes' : 'Acompanhamentos'}
              </Link>
              <div className={estilos.tituloLinha}>
                <h1 id="titulo-acompanhamento">{acompanhamento.titulo}</h1>
                <Etiqueta variante={ativo ? 'sucesso' : 'neutra'}>{ativo ? 'Ativo' : 'Inativo'}</Etiqueta>
              </div>
              <div className={estilos.pessoas}>
                <span>
                  Paciente: <strong>{acompanhamento.paciente.nome}</strong>
                </span>
                <span>
                  Médico(a): <strong>{acompanhamento.medico.nome}</strong>
                </span>
                <span>Aberto em {formatarData(acompanhamento.criado_em)}</span>
              </div>
              {acompanhamento.descricao && <p className={estilos.descricao}>{acompanhamento.descricao}</p>}
            </div>
          </div>
        </div>
      </Faixa>

      {/* Etapas no fundo claro, onde as cores de estado foram pensadas */}
      <div className={`${ui.cartao} ${estilos.passoCartao} animate-entrar`}>
        <div className={estilos.passoLinha}>
          <span className={estilos.rotuloPasso}>Passo atual</span>
          <ol className={estilos.passos}>
            {etapas.map((etapa, indice) => {
              const estado = etapa.atual ? 'atual' : etapa.concluida ? 'concluido' : 'pendente'
              const traco =
                indice === 0
                  ? ''
                  : `${estilosPasso.traco} ${etapa.atual || etapa.concluida ? estilosPasso.tracoCor.feito : estilosPasso.tracoCor.pendente}`
              const conteudo = (
                <>
                  <span className={estilosPasso.numero[estado]}>
                    {etapa.concluida ? <Check size={12} strokeWidth={3} aria-hidden="true" className="animate-in fade-in zoom-in-75 duration-200" /> : indice + 1}
                  </span>
                  {etapa.titulo}
                </>
              )
              return (
                <li key={etapa.id} className={`${estilosPasso.item} ${traco}`}>
                  {podeMudarPasso ? (
                    <button
                      type="button"
                      className={`${estilosPasso.botao[estado]} ${estilosPasso.clicavel[estado]}`}
                      onClick={() => mudarEtapa(etapa)}
                      disabled={ocupado}
                      aria-current={etapa.atual ? 'step' : undefined}
                      title={etapa.atual ? 'Etapa atual' : `Mudar para ${etapa.titulo}`}
                    >
                      {conteudo}
                    </button>
                  ) : (
                    <span className={estilosPasso.botao[estado]} aria-current={etapa.atual ? 'step' : undefined}>
                      {conteudo}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
          {podeMudarPasso && (
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span className={ui.ajuda}>Clique em uma etapa para alterar.</span>
              <button
                type="button"
                className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                onClick={() => setModalAberto(true)}
              >
                <Settings2 size={14} aria-hidden="true" />
                Gerenciar etapas
              </button>
            </div>
          )}
        </div>
        <Alerta tipo="erro">{erro}</Alerta>
      </div>

      <Modal
        aberto={modalAberto}
        aoFechar={() => setModalAberto(false)}
        icone={Settings2}
        titulo="Gerenciar etapas"
        descricao="Adicione, renomeie ou exclua etapas deste acompanhamento."
        largura="grande"
      >
        <GerenciadorEtapas
          acompanhamentoId={acompanhamento.id}
          etapas={etapas}
          aoAtualizar={(lista) => {
            setEtapas(lista)
            atualizar()
          }}
          aoFechar={() => setModalAberto(false)}
        />
      </Modal>
    </>
  )
}

function GerenciadorEtapas({ acompanhamentoId, etapas, aoAtualizar, aoFechar }) {
  const confirmar = useConfirmar()
  const [novaEtapa, setNovaEtapa] = useState('')
  const [editandoId, setEditandoId] = useState(null)
  const [tituloEditado, setTituloEditado] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  async function adicionar(evento) {
    evento.preventDefault()
    const titulo = novaEtapa.trim()
    if (!titulo) return
    setErro('')
    setOcupado(true)
    try {
      const criada = await adicionarEtapa(acompanhamentoId, titulo)
      setNovaEtapa('')
      aoAtualizar([...etapas, criada])
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setOcupado(false)
    }
  }

  async function salvarEdicao(evento, etapaId) {
    evento.preventDefault()
    const titulo = tituloEditado.trim()
    if (!titulo) return
    setErro('')
    setOcupado(true)
    try {
      const lista = await editarEtapa(acompanhamentoId, etapaId, { titulo })
      setEditandoId(null)
      aoAtualizar(lista)
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setOcupado(false)
    }
  }

  async function excluir(etapa) {
    const ok = await confirmar({
      titulo: 'Excluir etapa',
      mensagem: `Remover a etapa "${etapa.titulo}" deste acompanhamento?`,
      rotuloConfirmar: 'Excluir',
      perigoso: true,
    })
    if (!ok) return
    setErro('')
    setOcupado(true)
    try {
      const lista = await excluirEtapa(acompanhamentoId, etapa.id)
      if (editandoId === etapa.id) setEditandoId(null)
      aoAtualizar(lista)
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[680px] gap-5 py-2">
      <Alerta tipo="erro">{erro}</Alerta>
      <ul className={cn(ui.lista, 'gap-3')}>
        {etapas.map((etapa, indice) => (
          <li key={etapa.id} className={cn(ui.itemLista, 'px-5 py-4')}>
            {editandoId === etapa.id ? (
              <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => salvarEdicao(e, etapa.id)}>
                <input
                  value={tituloEditado}
                  onChange={(e) => setTituloEditado(e.target.value)}
                  required
                  minLength={2}
                  maxLength={80}
                  className="min-w-[160px] flex-1"
                />
                <button type="submit" className={cn(ui.botao, ui.botaoPequeno)} disabled={ocupado}>
                  Salvar
                </button>
                <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={() => setEditandoId(null)} disabled={ocupado}>
                  Cancelar
                </button>
              </form>
            ) : (
              <div className={ui.linhaComAcoes}>
                <div className="flex items-center gap-2">
                  <span className={ui.ajuda}>{indice + 1}.</span>
                  <strong>{etapa.titulo}</strong>
                  {etapa.atual && <Etiqueta variante="primaria">Atual</Etiqueta>}
                </div>
                <div className={ui.acoes}>
                  <button
                    type="button"
                    className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                    onClick={() => {
                      setEditandoId(etapa.id)
                      setTituloEditado(etapa.titulo)
                    }}
                    disabled={ocupado}
                  >
                    <Pencil size={13} aria-hidden="true" />
                    Editar
                  </button>
                  <button
                    type="button"
                    className={cn(ui.botaoPerigo, ui.botaoPequeno)}
                    onClick={() => excluir(etapa)}
                    disabled={ocupado || etapas.length <= 1}
                    title={etapas.length <= 1 ? 'É necessário manter ao menos uma etapa' : 'Excluir etapa'}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    Excluir
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <form className="flex flex-wrap items-end gap-3 border-t border-borda pt-5" onSubmit={adicionar}>
        <div className="min-w-[180px] flex-1">
          <label htmlFor="nova-etapa-titulo">Nova etapa</label>
          <input
            id="nova-etapa-titulo"
            placeholder="Ex.: Avaliação física"
            value={novaEtapa}
            onChange={(e) => setNovaEtapa(e.target.value)}
            required
            minLength={2}
            maxLength={80}
          />
        </div>
        <button type="submit" className={ui.botao} disabled={ocupado}>
          <Plus size={16} aria-hidden="true" />
          Adicionar etapa
        </button>
      </form>

      <div className="mt-2 flex justify-center pt-2">
        <button
          type="button"
          className={cn(ui.botaoSecundario, 'min-w-[180px] px-8 py-2.5 text-[0.96rem]')}
          onClick={aoFechar}
        >
          Fechar
        </button>
      </div>
    </div>
  )
}
