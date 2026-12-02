import { Ban, Check, ClipboardList, ClipboardPen, ClipboardPlus, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'

import { mensagemDeErro } from '@/services/api/cliente'
import {
  cancelarSolicitacao,
  concluirSolicitacao,
  criarSolicitacao,
  editarSolicitacao,
  excluirSolicitacao,
} from '@/services/data/solicitacoes'
import { useConfirmar } from '@/components/Confirmacao'
import { CampoDataHora } from '@/components/CamposMascarados'
import ListaSuave from '@/components/ListaSuave'
import Modal from '@/components/Modal'
import { Alerta, EstadoVazio, Etiqueta, IconeTipo, estilos as ui } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useAgora } from '@/hooks/useAgora'
import {
  ROTULOS_STATUS_SOLICITACAO,
  ROTULOS_TIPO_SOLICITACAO,
  campoDataHoraParaIso,
  formatarDataHora,
  formatarPrazoRelativo,
  paraCampoDataHora,
} from '@/utils/formatacao'
import { estilos } from './estilosAcompanhamento'

// Solicitações que o destinatário atende enviando um documento
const TIPOS_COM_ENVIO = ['exame', 'orientacao_profissional']

const ORDEM_STATUS = { pendente: 0, atendida: 1, cancelada: 2 }

export function EtiquetaSolicitacao({ solicitacao }) {
  if (solicitacao.vencida) return <Etiqueta variante="perigo">Vencida</Etiqueta>
  const variantes = { pendente: 'alerta', atendida: 'sucesso', cancelada: 'neutra' }
  return <Etiqueta variante={variantes[solicitacao.status]}>{ROTULOS_STATUS_SOLICITACAO[solicitacao.status]}</Etiqueta>
}

/** "Carlos Lima" para o paciente; "Marina Costa (Nutricionista)" para um parceiro. */
export function nomeDoDestinatario({ nome, tipo_usuario: tipo, profissao }) {
  return tipo === 'parceiro' && profissao ? `${nome} (${profissao})` : nome
}

export default function AbaSolicitacoes({
  solicitacoes,
  parceiros,
  acompanhamento,
  usuario,
  ehMedico,
  ehParceiro,
  editavel,
  atualizar,
  irParaAba,
}) {
  const agora = useAgora()
  const confirmar = useConfirmar()
  const [formularioAberto, setFormularioAberto] = useState(false)
  // Solicitação em edição (null = nenhuma). Continua preenchida ao fechar, para a saída animada manter o texto
  const [editando, setEditando] = useState(null)
  const [edicaoAberta, setEdicaoAberta] = useState(false)
  const [erro, setErro] = useState('')

  // Pendentes primeiro (por prazo); depois as resolvidas
  const ordenadas = [...solicitacoes].sort(
    (a, b) => ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status] || new Date(a.prazo) - new Date(b.prazo),
  )

  async function executar(acao, confirmacao) {
    if (confirmacao && !(await confirmar(confirmacao))) return
    setErro('')
    try {
      await acao()
      await atualizar()
    } catch (erroAcao) {
      setErro(mensagemDeErro(erroAcao))
    }
  }

  return (
    <div className={estilos.pilha}>
      <div className={ui.cartaoCabecalho} style={{ marginBottom: 0 }}>
        <h2 className={ui.tituloComIcone}>
          <IconeTipo tipo="solicitacao">
            <ClipboardList size={16} />
          </IconeTipo>
          {ehParceiro ? 'Solicitações para você' : 'Solicitações'}
        </h2>
        {ehMedico && editavel && (
          <button type="button" className={ui.botao} onClick={() => setFormularioAberto(true)}>
            <Plus size={16} aria-hidden="true" />
            Nova solicitação
          </button>
        )}
      </div>

      <Modal aberto={formularioAberto} aoFechar={() => setFormularioAberto(false)} icone={ClipboardPlus} titulo="Nova solicitação">
        <FormularioSolicitacao
          acompanhamento={acompanhamento}
          parceiros={parceiros}
          aoConcluir={async () => {
            setFormularioAberto(false)
            await atualizar()
          }}
          aoCancelar={() => setFormularioAberto(false)}
        />
      </Modal>

      <Modal aberto={edicaoAberta} aoFechar={() => setEdicaoAberta(false)} icone={ClipboardPen} titulo="Editar solicitação">
        {editando && (
          <FormularioSolicitacao
            key={editando.id}
            solicitacao={editando}
            acompanhamento={acompanhamento}
            parceiros={parceiros}
            aoConcluir={async () => {
              setEdicaoAberta(false)
              await atualizar()
            }}
            aoCancelar={() => setEdicaoAberta(false)}
          />
        )}
      </Modal>

      <Alerta tipo="erro">{erro}</Alerta>

      {ordenadas.length === 0 ? (
        <EstadoVazio icone={ClipboardList} titulo={ehParceiro ? 'Nenhuma solicitação para você' : 'Nenhuma solicitação'}>
          {ehParceiro
            ? 'Quando o médico pedir algo a você, o pedido aparece aqui, com o prazo.'
            : 'Os pedidos feitos ao paciente e aos parceiros aparecem aqui, com o prazo.'}
        </EstadoVazio>
      ) : (
        <ListaSuave className={ui.lista}>
          {ordenadas.map((solicitacao) => {
            const pendente = solicitacao.status === 'pendente'
            const paraMim = solicitacao.destinatario.id === usuario.id
            const paraParceiro = solicitacao.destinatario.tipo_usuario === 'parceiro'
            return (
              <li key={solicitacao.id} className={solicitacao.vencida ? ui.itemListaDestaque : ui.itemListaSolicitacao}>
                <div className={ui.cabecalhoItem}>
                  <strong>{ROTULOS_TIPO_SOLICITACAO[solicitacao.tipo]}</strong>
                  <EtiquetaSolicitacao solicitacao={solicitacao} />
                </div>
                <p className={estilos.texto}>{solicitacao.descricao}</p>
                <div className={estilos.meta}>
                  {/* Para o parceiro todas são dele; para os demais, só destaca as que vão a um parceiro */}
                  {!ehParceiro && (ehMedico || paraParceiro) && (
                    <span>Para: {nomeDoDestinatario(solicitacao.destinatario)}</span>
                  )}
                  <span>
                    {solicitacao.tipo === 'consulta_extra' ? 'Marcada para' : 'Prazo'}:{' '}
                    {formatarDataHora(solicitacao.prazo)}
                    {pendente && ` (${formatarPrazoRelativo(solicitacao.prazo, agora)})`}
                  </span>
                  {solicitacao.atendida_em && <span>Atendida em {formatarDataHora(solicitacao.atendida_em)}</span>}
                </div>

                {editavel && (pendente || ehMedico) && (
                  <div className={`${ui.acoes} ${estilos.acoesItem}`}>
                    {!ehMedico && paraMim && TIPOS_COM_ENVIO.includes(solicitacao.tipo) && (
                      <button
                        type="button"
                        className={cn(ui.botao, ui.botaoPequeno)}
                        onClick={() => irParaAba('documentos', { solicitacao: String(solicitacao.id) })}
                      >
                        <Upload size={14} aria-hidden="true" />
                        Enviar documento
                      </button>
                    )}
                    {!ehMedico && paraMim && solicitacao.tipo === 'consulta_extra' && (
                      <span className={ui.ajuda}>Lembrete do seu médico: compareça na data marcada.</span>
                    )}
                    {!ehMedico && !paraMim && (
                      <span className={ui.ajuda}>
                        Esta solicitação é para {solicitacao.destinatario.nome}; você não precisa fazer nada.
                      </span>
                    )}
                    {ehMedico && pendente && (
                      <>
                        <button
                          type="button"
                          className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                          onClick={() => executar(() => concluirSolicitacao(solicitacao.id))}
                        >
                          <Check size={14} aria-hidden="true" />
                          Marcar como atendida
                        </button>
                        <button
                          type="button"
                          className={cn(ui.botaoPerigo, ui.botaoPequeno)}
                          onClick={() =>
                            executar(() => cancelarSolicitacao(solicitacao.id), {
                              titulo: 'Cancelar esta solicitação?',
                              mensagem: 'Ela deixa de aparecer como pendência. Esta ação não pode ser desfeita.',
                              rotuloConfirmar: 'Cancelar solicitação',
                              rotuloCancelar: 'Voltar',
                              perigo: true,
                            })
                          }
                        >
                          <Ban size={14} aria-hidden="true" />
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                          onClick={() => {
                            setEditando(solicitacao)
                            setEdicaoAberta(true)
                          }}
                        >
                          <Pencil size={14} aria-hidden="true" />
                          Editar
                        </button>
                      </>
                    )}
                    {ehMedico && (
                      <button
                        type="button"
                        className={cn(ui.botaoPerigo, ui.botaoPequeno)}
                        onClick={() =>
                          executar(() => excluirSolicitacao(solicitacao.id), {
                            titulo: 'Excluir esta solicitação?',
                            mensagem: `"${ROTULOS_TIPO_SOLICITACAO[solicitacao.tipo]}" para ${solicitacao.destinatario.nome} será apagada. Documentos enviados para ela continuam no acompanhamento. Esta ação não pode ser desfeita.`,
                            rotuloConfirmar: 'Excluir solicitação',
                            rotuloCancelar: 'Voltar',
                            perigo: true,
                          })
                        }
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        Excluir
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ListaSuave>
      )}
    </div>
  )
}

/** Cria uma solicitação ou, com `solicitacao`, edita uma pendente. */
function FormularioSolicitacao({ solicitacao, acompanhamento, parceiros, aoConcluir, aoCancelar }) {
  const agora = useAgora()
  const [tipo, setTipo] = useState(solicitacao?.tipo ?? 'exame')
  const [destinatarioId, setDestinatarioId] = useState(String(solicitacao?.destinatario.id ?? acompanhamento.paciente.id))
  const [descricao, setDescricao] = useState(solicitacao?.descricao ?? '')
  const [prazoOriginal] = useState(() => (solicitacao ? paraCampoDataHora(new Date(solicitacao.prazo)) : null))
  const [prazo, setPrazo] = useState(() => prazoOriginal ?? paraCampoDataHora(new Date(Date.now() + 7 * 86_400_000)))
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  // A consulta extra é um lembrete para o paciente e não pode ir para um parceiro
  const soPaciente = tipo === 'consulta_extra'

  function aoMudarTipo(novoTipo) {
    setTipo(novoTipo)
    if (novoTipo === 'consulta_extra') setDestinatarioId(String(acompanhamento.paciente.id))
  }

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      const dadosSolicitacao = {
        tipo,
        descricao,
        prazo: campoDataHoraParaIso(prazo),
        destinatario_id: Number(destinatarioId),
      }
      if (solicitacao) await editarSolicitacao(solicitacao.id, dadosSolicitacao)
      else await criarSolicitacao(acompanhamento.id, dadosSolicitacao)
      await aoConcluir()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
      setEnviando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={aoEnviar}>
      <Alerta tipo="erro">{erro}</Alerta>
      <div className={ui.linhaCampos}>
        <div>
          <label htmlFor="solicitacao-tipo">Tipo</label>
          <select id="solicitacao-tipo" value={tipo} onChange={(e) => aoMudarTipo(e.target.value)}>
            {Object.entries(ROTULOS_TIPO_SOLICITACAO).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>
                {rotulo}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="solicitacao-destinatario">Para quem</label>
          <select
            id="solicitacao-destinatario"
            value={destinatarioId}
            onChange={(e) => setDestinatarioId(e.target.value)}
            disabled={soPaciente}
          >
            <option value={acompanhamento.paciente.id}>{acompanhamento.paciente.nome} (paciente)</option>
            {parceiros.map(({ parceiro }) => (
              <option key={parceiro.id} value={parceiro.id}>
                {parceiro.nome} ({parceiro.profissao})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="solicitacao-prazo">{tipo === 'consulta_extra' ? 'Data da consulta' : 'Prazo'}</label>
          <CampoDataHora
            id="solicitacao-prazo"
            value={prazo}
            // Na edição, um prazo já vencido pode ficar como está; um prazo novo precisa ser futuro
            min={prazo === prazoOriginal ? undefined : paraCampoDataHora(agora)}
            onChange={setPrazo}
            required
          />
        </div>
      </div>
      {parceiros.length === 0 && !soPaciente && (
        <p className={ui.ajuda}>
          Para pedir algo a um parceiro (ex.: plano alimentar), atribua-o a este acompanhamento na aba Parceiros.
        </p>
      )}
      <div>
        <label htmlFor="solicitacao-descricao">Descrição</label>
        <textarea
          id="solicitacao-descricao"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          required
          minLength={3}
          placeholder={
            tipo === 'orientacao_profissional'
              ? 'Ex.: Montar e enviar o plano alimentar'
              : 'Ex.: Hemograma completo e perfil lipídico'
          }
        />
      </div>
      {soPaciente && (
        <p className={ui.ajuda}>O paciente verá esta consulta como um lembrete. Você a marca como atendida depois.</p>
      )}
      <div className={ui.acoes}>
        <button type="submit" className={ui.botao} disabled={enviando}>
          {enviando ? 'Salvando…' : solicitacao ? 'Salvar alterações' : 'Criar solicitação'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoCancelar} disabled={enviando}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
