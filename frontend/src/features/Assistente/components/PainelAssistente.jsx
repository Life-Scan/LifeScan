import { CalendarClock, CalendarPlus, CalendarX, Check, Lock, Sparkles, SquarePen, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { estilos } from '@/components/ui'
import { cn } from '@/lib/utils'
import { mensagemDeErro } from '@/services/api/cliente'
import { enviarMensagemAssistente, responderAcaoAssistente } from '@/services/data/assistente'
import { avisarAgendaAlterada } from '@/utils/eventos'
import { mencoesNoTexto, partesComMencoes, textoParaEnvio } from '../utils/mencoes'
import CampoMensagem from './CampoMensagem'

// Fuso do navegador: a IA entende "amanhã às 14h" no horário do médico
const FUSO = Intl.DateTimeFormat().resolvedOptions().timeZone

/*
 * Suggested Prompts no estado vazio (https://ui-patterns.com/patterns/SuggestedPrompts): clicar preenche o
 * campo para editar antes de enviar. Onde há "@", o cursor para logo depois dele e a lista de pacientes abre.
 */
const SUGESTOES = [
  'Quais consultas tenho amanhã?',
  'Agendar retorno de @ na sexta às 10h',
  'Remarcar a consulta de @ para a próxima semana',
  'Cancelar a consulta de @ de hoje',
]

const ACOES = {
  agendar_consulta: { titulo: 'Agendar consulta', recusar: 'Não agendar', Icone: CalendarPlus },
  remarcar_consulta: { titulo: 'Remarcar consulta', recusar: 'Não remarcar', Icone: CalendarClock },
  cancelar_consulta: { titulo: 'Cancelar consulta', recusar: 'Manter consulta', Icone: CalendarX },
}

const RESULTADO_ACAO = {
  feita: 'Feito.',
  falhou: 'Não foi possível concluir. Veja o motivo abaixo.',
  recusada: 'Você recusou. Nada foi alterado.',
}

let ultimoId = 0
const novoId = () => ++ultimoId

const BOLHA = 'max-w-[88%] rounded-[14px] px-3 py-[0.55rem] text-[0.9rem] leading-[1.5] whitespace-pre-line [overflow-wrap:anywhere]'
const CHIP_MENCAO =
  'inline-flex items-center rounded-full border px-[0.45rem] text-[0.84rem] font-bold leading-[1.45]'

function MensagemMedico({ texto, mencoes }) {
  return (
    <div className={cn(BOLHA, 'self-end rounded-br-[4px] bg-primaria text-white')}>
      {partesComMencoes(texto, mencoes).map((parte, indice) =>
        parte.mencao ? (
          <span key={indice} className={cn(CHIP_MENCAO, 'border-white/35 bg-white/20')}>
            @{parte.mencao}
          </span>
        ) : (
          <span key={indice}>{parte.texto}</span>
        ),
      )}
    </div>
  )
}

/** Confirmação inline antes de executar (não Undo: https://ui-patterns.com/patterns/undo). */
function CartaoAcao({ item, aoResponder }) {
  const { titulo, recusar, Icone } = ACOES[item.acao.nome] || ACOES.agendar_consulta
  const enviando = item.estado === 'enviando'
  return (
    <div
      role="group"
      aria-label={`${titulo}: aguardando confirmação`}
      className="self-stretch overflow-hidden rounded-raio border border-primaria-borda bg-superficie animate-entrar"
    >
      <div className="flex items-center gap-2 bg-primaria-clara px-3 py-2 text-[0.74rem] font-extrabold tracking-[0.05em] text-primaria-escura uppercase">
        <Icone size={14} aria-hidden="true" />
        {titulo}
      </div>
      <p className="m-0 px-3 pt-[0.7rem] text-[0.9rem] font-semibold">{item.acao.descricao}</p>
      {item.estado === 'pendente' || enviando ? (
        <>
          <p className="m-0 px-3 pt-1 text-[0.8rem] text-texto-suave">Nada é gravado até você confirmar.</p>
          <div className="flex flex-wrap gap-2 px-3 pt-[0.7rem] pb-3">
            <button type="button" className={cn(estilos.botao, estilos.botaoPequeno)} disabled={enviando} onClick={() => aoResponder(item, true)}>
              {enviando ? 'Executando…' : 'Confirmar'}
            </button>
            <button type="button" className={cn(estilos.botaoSecundario, estilos.botaoPequeno)} disabled={enviando} onClick={() => aoResponder(item, false)}>
              {recusar}
            </button>
          </div>
        </>
      ) : (
        <p
          className={cn(
            'm-0 flex items-center gap-[0.35rem] px-3 pt-1 pb-3 text-[0.84rem] font-semibold',
            item.estado === 'feita' ? 'text-sucesso' : 'text-texto-suave',
          )}
        >
          {item.estado === 'feita' && <Check size={15} aria-hidden="true" />}
          {RESULTADO_ACAO[item.estado]}
        </p>
      )}
    </div>
  )
}

/**
 * Assistente do médico em painel lateral não modal (a página continua utilizável; Modal bloquearia:
 * https://ui-patterns.com/patterns/modal-windows). Fica montado depois de aberto, para a conversa
 * sobreviver ao fechar e abrir; some ao recarregar a página.
 */
export default function PainelAssistente({ aberto, aoFechar }) {
  const [itens, setItens] = useState([])
  const [conversaId, setConversaId] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [texto, setTexto] = useState('')
  const [mencoes, setMencoes] = useState([])
  const campoRef = useRef(null)
  const conversaRef = useRef(null)
  const painelRef = useRef(null)

  const acaoAberta = itens.some((item) => item.tipo === 'acao' && (item.estado === 'pendente' || item.estado === 'enviando'))

  useEffect(() => {
    if (aberto) campoRef.current?.focus()
  }, [aberto])

  // Esc com o foco dentro do painel fecha (a lista de pacientes do @ trata o próprio Esc antes)
  useEffect(() => {
    const painel = painelRef.current
    const aoTeclar = (evento) => evento.key === 'Escape' && aoFechar()
    painel.addEventListener('keydown', aoTeclar)
    return () => painel.removeEventListener('keydown', aoTeclar)
  }, [aoFechar])

  // A conversa acompanha a última mensagem
  useEffect(() => {
    const conversa = conversaRef.current
    if (conversa) conversa.scrollTop = conversa.scrollHeight
  }, [itens, ocupado])

  const adicionar = (...novos) => setItens((atuais) => [...atuais, ...novos.map((item) => ({ id: novoId(), ...item }))])
  const mudarEstado = (id, estado) =>
    setItens((atuais) => atuais.map((item) => (item.id === id ? { ...item, estado } : item)))

  function receber(resposta) {
    setConversaId(resposta.conversa_id || null)
    const novos = []
    if (resposta.resposta?.trim()) novos.push({ tipo: 'ia', texto: resposta.resposta.trim() })
    if (resposta.acao_pendente) novos.push({ tipo: 'acao', acao: resposta.acao_pendente, estado: 'pendente' })
    if (novos.length) adicionar(...novos)
    if (resposta.agenda_alterada) avisarAgendaAlterada()
  }

  function registrarErro(erro, repetir) {
    const expirou = erro.response?.status === 410
    if (expirou) setConversaId(null)
    adicionar({ tipo: 'erro', texto: mensagemDeErro(erro), repetir: expirou ? null : repetir })
  }

  async function executar(requisicao) {
    setOcupado(true)
    try {
      receber(await requisicao())
    } catch (erro) {
      registrarErro(erro, () => executar(requisicao))
    } finally {
      setOcupado(false)
    }
  }

  function enviar() {
    const limpo = texto.trim()
    if (!limpo || ocupado || acaoAberta) return
    const usadas = mencoesNoTexto(limpo, mencoes)
    const corpo = { mensagem: textoParaEnvio(limpo, usadas), conversa_id: conversaId, fuso: FUSO }
    adicionar({ tipo: 'medico', texto: limpo, mencoes: usadas })
    setTexto('')
    setMencoes([])
    executar(() => enviarMensagemAssistente(corpo))
  }

  async function responder(item, confirmar) {
    mudarEstado(item.id, 'enviando')
    setOcupado(true)
    const { id, nome, argumentos } = item.acao
    try {
      const resposta = await responderAcaoAssistente({
        conversa_id: conversaId,
        chamada: { id, nome, argumentos },
        confirmar,
        fuso: FUSO,
      })
      mudarEstado(item.id, !confirmar ? 'recusada' : resposta.agenda_alterada ? 'feita' : 'falhou')
      receber(resposta)
    } catch (erro) {
      mudarEstado(item.id, 'pendente')
      // A ação pode ter sido gravada antes de a IA falhar: a agenda confere
      if (confirmar) avisarAgendaAlterada()
      registrarErro(erro, null)
    } finally {
      setOcupado(false)
    }
  }

  function repetir(item) {
    setItens((atuais) => atuais.filter((atual) => atual.id !== item.id))
    item.repetir()
  }

  function usarSugestao(sugestao) {
    setTexto(sugestao)
    const cursor = sugestao.includes('@') ? sugestao.indexOf('@') + 1 : sugestao.length
    requestAnimationFrame(() => {
      const campo = campoRef.current
      campo.focus()
      campo.setSelectionRange(cursor, cursor)
    })
  }

  function novaConversa() {
    setItens([])
    setConversaId(null)
    setTexto('')
    setMencoes([])
    campoRef.current?.focus()
  }

  return (
    <aside
      id="painel-assistente"
      aria-label="Assistente"
      ref={painelRef}
      className={cn(
        aberto ? 'grid' : 'hidden',
        'fixed inset-y-0 right-0 z-40 w-[380px] grid-rows-[auto_minmax(0,1fr)_auto] border-l border-borda bg-superficie text-texto shadow-[-12px_0_32px_rgb(16_24_40/14%)] animate-entrar-lado [--entrada-x:24px] ate-760:w-full ate-760:border-l-0',
      )}
    >
      <header className="flex items-center gap-[0.6rem] border-b border-borda px-4 py-[0.8rem]">
        <span className="inline-grid size-[30px] place-items-center rounded-[9px] border border-primaria-borda bg-primaria-clara text-primaria">
          <Sparkles size={16} aria-hidden="true" />
        </span>
        <div className="grid leading-[1.25]">
          <h2 className="m-0 text-[0.98rem] font-bold">Assistente</h2>
          <span className="text-[0.66rem] font-bold tracking-[0.06em] text-texto-suave uppercase">Agenda de consultas</span>
        </div>
        <div className="ml-auto flex gap-1">
          {itens.length > 0 && (
            <button
              type="button"
              onClick={novaConversa}
              disabled={ocupado}
              aria-label="Nova conversa"
              title="Nova conversa"
              className="inline-grid size-[34px] cursor-pointer place-items-center rounded-raio-pequeno border-0 bg-transparent text-texto-suave hover:not-disabled:bg-superficie-suave hover:not-disabled:text-texto disabled:opacity-40"
            >
              <SquarePen size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar assistente"
            title="Fechar (Esc)"
            className="inline-grid size-[34px] cursor-pointer place-items-center rounded-raio-pequeno border-0 bg-transparent text-texto-suave hover:bg-superficie-suave hover:text-texto"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* shrink-0 nos filhos: numa coluna com rolagem, sem ele os itens encolhem (o cartão era esmagado) em vez de rolar */}
      <div
        ref={conversaRef}
        role="log"
        aria-label="Conversa com o assistente"
        className="flex flex-col gap-3 overflow-y-auto overscroll-contain p-4 [&>*]:shrink-0"
      >
        {itens.length === 0 && (
          <div className="grid gap-3">
            <p className="m-0 text-[0.9rem] text-texto-suave">
              Peça em linguagem comum. Toda mudança na agenda passa pela sua confirmação.
            </p>
            <div className="grid gap-2">
              {SUGESTOES.map((sugestao) => (
                <button
                  key={sugestao}
                  type="button"
                  onClick={() => usarSugestao(sugestao)}
                  className="cursor-pointer rounded-raio-pequeno border border-borda bg-superficie-suave px-3 py-[0.6rem] text-left text-[0.88rem] font-semibold text-texto transition-[background,border-color] duration-150 hover:border-primaria-borda hover:bg-primaria-clara"
                >
                  {sugestao.replace('@', '@paciente')}
                </button>
              ))}
            </div>
          </div>
        )}

        {itens.map((item) => {
          if (item.tipo === 'medico') return <MensagemMedico key={item.id} texto={item.texto} mencoes={item.mencoes} />
          if (item.tipo === 'ia') {
            return (
              <div key={item.id} className={cn(BOLHA, 'self-start rounded-bl-[4px] border border-borda bg-superficie-suave')}>
                {item.texto}
              </div>
            )
          }
          if (item.tipo === 'acao') return <CartaoAcao key={item.id} item={item} aoResponder={responder} />
          return (
            <div
              key={item.id}
              role="alert"
              className="flex items-start gap-2 self-stretch rounded-raio-pequeno border border-alerta-borda bg-alerta-clara px-3 py-[0.55rem] text-[0.84rem] font-semibold text-alerta"
            >
              <span className="flex-1">{item.texto}</span>
              {item.repetir && (
                <button
                  type="button"
                  onClick={() => repetir(item)}
                  disabled={ocupado}
                  className="shrink-0 cursor-pointer border-0 bg-transparent p-0 font-extrabold text-inherit underline"
                >
                  Tentar de novo
                </button>
              )}
            </div>
          )
        })}

        {ocupado && (
          <div role="status" className="flex items-center gap-2 self-start text-[0.84rem] text-texto-suave">
            <span className="inline-flex gap-[3px]" aria-hidden="true">
              {[0, 1, 2].map((ponto) => (
                <i
                  key={ponto}
                  className="size-[6px] rounded-full bg-primaria motion-safe:animate-pulse"
                  style={{ animationDelay: `${ponto * 150}ms` }}
                />
              ))}
            </span>
            Consultando a agenda…
          </div>
        )}
      </div>

      <CampoMensagem
        campoRef={campoRef}
        texto={texto}
        aoMudarTexto={setTexto}
        aoEscolherPaciente={(paciente) =>
          setMencoes((atuais) => (atuais.some((m) => m.id === paciente.id) ? atuais : [...atuais, paciente]))
        }
        aoEnviar={enviar}
        bloqueado={acaoAberta}
        aviso={
          // Capability Notice (https://ui-patterns.com/patterns/CapabilityNotice): o limite real, sempre visível
          <p className="m-0 flex items-center gap-[0.4rem] text-[0.75rem] text-texto-suave">
            <Lock size={12} aria-hidden="true" />
            Só cuida da agenda. A IA não vê nomes, só o ID do paciente.
          </p>
        }
      />
    </aside>
  )
}
