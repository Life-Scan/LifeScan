import {
  Ban,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarX,
  Check,
  ChevronLeft,
  ChevronRight,
  List,
  Pencil,
  Search,
  X,
} from 'lucide-react'
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'

import { mensagemDeErro, obterPagina } from '@/services/api/cliente'
import { CampoDataHora } from '@/components/CamposMascarados'
import {
  agendarConsulta,
  alterarStatusAgendamento,
  listarAgendamentos,
  listarPacientesAgendaveis,
  listarAcompanhamentosAgendaveis,
  remarcarConsulta,
} from '@/services/data/agenda'
import { cn } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'
import { useAgora } from '@/hooks/useAgora'
import { useAtualizacaoPeriodica } from '@/hooks/useAtualizacaoPeriodica'
import { EVENTO_AGENDA_ALTERADA } from '@/utils/eventos'
import { chaveDiaLocal, inicioDoDia } from '../utils/datas'
import {
  ROTULOS_STATUS_AGENDAMENTO,
  campoDataHoraParaIso,
  formatarData,
  formatarDataHora,
  formatarHora,
  formatarPrazoRelativo,
  paraCampoDataHora,
  primeiroNome,
} from '@/utils/formatacao'
import { estilos } from '@/components/estilosPaginas'
import { useConfirmar } from '@/components/Confirmacao'
import ListaSuave from '@/components/ListaSuave'
import SeletorPaciente from './SeletorPaciente'
import Modal from '@/components/Modal'
import { agendaEstilos, classesCelulaDia } from './estilosAgenda'
import Paginacao from '@/components/Paginacao'
import { Alerta, Avatar, ErroCarregamento, EsqueletoLista, EstadoVazio, Etiqueta, IconeTipo, estilos as ui } from '@/components/ui'

// A janela do dia só é baixada quando abre pela primeira vez (o bundle inicial não cresce)
const ModalAgendaDia = lazy(() => import('./ModalAgendaDia'))

const VARIANTES_STATUS = { agendada: 'info', realizada: 'sucesso', faltou: 'perigo', cancelada: 'neutra' }
const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

const formatoMesAno = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })

/**
 * Luz da grade mensal: "centro" no dia sob o cursor, "vizinho" nos 8 ao redor (lados e diagonais),
 * nada nos demais. A grade tem 7 colunas, então linha e coluna saem do índice.
 */
function luzDaCelula(indice, indiceSobCursor) {
  if (indiceSobCursor === null) return undefined
  if (indice === indiceSobCursor) return 'centro'
  const colunas = DIAS_SEMANA.length
  const distanciaLinha = Math.abs(Math.floor(indice / colunas) - Math.floor(indiceSobCursor / colunas))
  const distanciaColuna = Math.abs((indice % colunas) - (indiceSobCursor % colunas))
  return distanciaLinha <= 1 && distanciaColuna <= 1 ? 'vizinho' : undefined
}
function gerarGradeMes(ano, mes) {
  const primeiroDia = new Date(ano, mes, 1)
  const ultimoDia = new Date(ano, mes + 1, 0)
  const inicioGrade = new Date(ano, mes, 1 - primeiroDia.getDay())
  const fimGrade = new Date(ano, mes, ultimoDia.getDate() + (6 - ultimoDia.getDay()))

  const dias = []
  for (let d = new Date(inicioGrade); d <= fimGrade; d.setDate(d.getDate() + 1)) {
    dias.push(new Date(d))
  }
  return dias
}

function sugestaoHorarioParaDia(dia) {
  const agora = new Date()
  const hoje = inicioDoDia(agora)
  if (inicioDoDia(dia).getTime() === hoje.getTime()) {
    const proximo = new Date(agora.getTime() + 60 * 60_000)
    proximo.setMinutes(0, 0, 0)
    if (inicioDoDia(proximo).getTime() === hoje.getTime()) {
      return paraCampoDataHora(proximo)
    }
    return paraCampoDataHora(new Date(agora.getTime() + 15 * 60_000))
  }
  return paraCampoDataHora(new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), 9, 0))
}

// Cada aba é um filtro da mesma rota; o "agora" é calculado a cada busca
const ABAS = [
  {
    id: 'proximas',
    titulo: 'Próximas',
    parametros: () => ({ status: 'agendada', inicio: new Date().toISOString() }),
    vazio: { titulo: 'Nenhuma consulta agendada', frase: 'Use o formulário acima para agendar.' },
  },
  {
    id: 'a-registrar',
    titulo: 'A registrar',
    parametros: () => ({ status: 'agendada', fim: new Date().toISOString() }),
    vazio: {
      titulo: 'Nada para registrar',
      frase: 'Depois do horário, as consultas aparecem aqui para você marcar se foram realizadas ou se o paciente faltou.',
    },
  },
  {
    id: 'realizadas',
    titulo: 'Realizadas',
    parametros: () => ({ status: 'realizada', ordem: 'desc' }),
    vazio: { titulo: 'Nenhuma consulta realizada', frase: 'As consultas marcadas como realizadas aparecem aqui.' },
  },
  {
    id: 'faltas',
    titulo: 'Faltas',
    parametros: () => ({ status: 'faltou', ordem: 'desc' }),
    vazio: { titulo: 'Nenhuma falta registrada', frase: 'As consultas em que o paciente faltou aparecem aqui.' },
  },
  {
    id: 'canceladas',
    titulo: 'Canceladas',
    parametros: () => ({ status: 'cancelada', ordem: 'desc' }),
    vazio: { titulo: 'Nenhuma consulta cancelada', frase: 'As consultas canceladas aparecem aqui.' },
  },
]

/**
 * Agenda do médico, mostrada no painel do médico (abaixo do cadastro de usuários) e do colaborador:
 * os dois agendam, remarcam, cancelam e registram as consultas.
 */
export default function AgendaConsultas() {
  const { ehMedico, usuario } = useAuth()
  const [modo, setModo] = useState('calendario')
  const [aba, setAba] = useState('proximas')
  const [pagina, setPagina] = useState(1)

  // "Hoje" vem do relógio do useAgora (atualizado fora do render) e só muda quando vira o dia
  const agora = useAgora()
  const chaveHoje = chaveDiaLocal(agora)
  const hoje = useMemo(() => {
    const [ano, mes, dia] = chaveHoje.split('-').map(Number)
    return new Date(ano, mes - 1, dia)
  }, [chaveHoje])
  const [mesReferencia, setMesReferencia] = useState(() => ({ ano: hoje.getFullYear(), mes: hoje.getMonth() }))
  const chaveModalInicial = ehMedico && usuario?.id ? `lifescan-agenda-hoje-vista:${usuario.id}` : null
  const abrirInicial = Boolean(chaveModalInicial && !window.sessionStorage.getItem(chaveModalInicial))
  // O dia fica guardado depois de fechar, para a janela sair animada com o mesmo conteúdo
  const [diaModal, setDiaModal] = useState(() => (abrirInicial ? hoje : null))
  const [modalAberto, setModalAberto] = useState(abrirInicial)
  // Muda a cada abertura: a janela volta para a grade do dia, sem consulta selecionada
  const [aberturasModal, setAberturasModal] = useState(() => (abrirInicial ? 1 : 0))
  const [dataPredefinida, setDataPredefinida] = useState(null)

  const diasGrade = useMemo(() => gerarGradeMes(mesReferencia.ano, mesReferencia.mes), [mesReferencia])
  // Índice do dia sob o mouse na grade (null = cursor fora dela); alimenta a luz verde das células
  const [celulaSobCursor, setCelulaSobCursor] = useState(null)

  const {
    dados: dadosCalendario,
    erro: erroCalendario,
    carregando: carregandoCalendario,
    atualizar: atualizarCalendario,
  } = useAtualizacaoPeriodica(
    () => {
      const inicio = diasGrade[0]
      const ultimo = diasGrade[diasGrade.length - 1]
      const fimExclusivo = new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() + 1)
      return listarAgendamentos({
        inicio: inicio.toISOString(),
        fim: fimExclusivo.toISOString(),
      })
    },
    undefined,
    [mesReferencia.ano, mesReferencia.mes],
  )

  const selecionada = ABAS.find((item) => item.id === aba)
  const {
    dados: dadosLista,
    erro: erroLista,
    carregando: carregandoLista,
    atualizar: atualizarLista,
  } = useAtualizacaoPeriodica(
    () => obterPagina('/appointments', { ...selecionada.parametros(), pagina }),
    undefined,
    [aba, pagina],
  )

  // O assistente agendou, remarcou ou cancelou: recarrega o calendário e a lista
  useEffect(() => {
    const aoAlterar = () => {
      atualizarCalendario()
      atualizarLista()
    }
    window.addEventListener(EVENTO_AGENDA_ALTERADA, aoAlterar)
    return () => window.removeEventListener(EVENTO_AGENDA_ALTERADA, aoAlterar)
  }, [atualizarCalendario, atualizarLista])

  // Marca no sessionStorage para o modal automático de hoje abrir apenas uma vez por sessão
  useEffect(() => {
    if (abrirInicial && chaveModalInicial) {
      window.sessionStorage.setItem(chaveModalInicial, '1')
    }
  }, [abrirInicial, chaveModalInicial])

  const agendamentosPorDia = useMemo(() => {
    const mapa = new Map()
    for (const agendamento of dadosCalendario || []) {
      const chave = chaveDiaLocal(new Date(agendamento.data_hora))
      if (!mapa.has(chave)) mapa.set(chave, [])
      mapa.get(chave).push(agendamento)
    }
    return mapa
  }, [dadosCalendario])

  const compromissosHoje = agendamentosPorDia.get(chaveDiaLocal(hoje)) || []
  const compromissosDiaModal = diaModal ? agendamentosPorDia.get(chaveDiaLocal(diaModal)) || [] : []

  async function atualizarTudo() {
    await Promise.all([atualizarCalendario(), atualizarLista()])
  }

  function irParaMes(deslocamento) {
    setMesReferencia((atual) => {
      const novo = new Date(atual.ano, atual.mes + deslocamento, 1)
      return { ano: novo.getFullYear(), mes: novo.getMonth() }
    })
  }

  function irParaHoje() {
    setMesReferencia({ ano: hoje.getFullYear(), mes: hoje.getMonth() })
  }

  function abrirModalDia(dia) {
    setDiaModal(dia)
    setModalAberto(true)
    setAberturasModal((n) => n + 1)
  }

  // Navegação de dia dentro da janela: fora da grade do mês carregado, o calendário vai para o mês do
  // dia (a busca do mês novo mostra o carregamento na janela)
  function mudarDiaModal(dia) {
    setDiaModal(dia)
    if (dia < diasGrade[0] || dia > diasGrade[diasGrade.length - 1]) {
      setMesReferencia({ ano: dia.getFullYear(), mes: dia.getMonth() })
    }
  }

  function abrirCompromissosDeHoje() {
    irParaHoje()
    abrirModalDia(hoje)
  }

  function mudarAba(id) {
    setAba(id)
    setPagina(1)
  }

  function navegarAbas(evento, indice) {
    const destinos = { ArrowRight: indice + 1, ArrowLeft: indice - 1, Home: 0, End: ABAS.length - 1 }
    if (!(evento.key in destinos)) return
    evento.preventDefault()
    const destino = (destinos[evento.key] + ABAS.length) % ABAS.length
    mudarAba(ABAS[destino].id)
    document.getElementById(`aba-agenda-${ABAS[destino].id}`).focus()
  }

  return (
    <>
      <FormularioAgendamento
        dataPredefinida={dataPredefinida}
        aoAgendar={() => {
          atualizarTudo()
          if (modo === 'lista' && aba !== 'proximas') mudarAba('proximas')
        }}
      />

      <section id="agenda" className={ui.cartao} aria-labelledby="titulo-agenda">
        <div className={ui.cartaoCabecalho}>
          <h2 id="titulo-agenda" className={ui.tituloComIcone}>
            <IconeTipo tipo="consulta">
              <CalendarDays size={16} />
            </IconeTipo>
            Agenda de consultas
          </h2>
          <div className={agendaEstilos.cabecalhoControles}>
            <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={abrirCompromissosDeHoje}>
              <CalendarDays size={15} aria-hidden="true" />
              Compromissos de hoje
              {compromissosHoje.length > 0 && <span className={estilos.contagem}>{compromissosHoje.length}</span>}
            </button>

            <div className={agendaEstilos.alternadorModo} role="group" aria-label="Visualização da agenda">
              <button
                type="button"
                className={modo === 'calendario' ? agendaEstilos.botaoModoAtivo : agendaEstilos.botaoModo}
                onClick={() => setModo('calendario')}
                aria-pressed={modo === 'calendario'}
              >
                <Calendar size={14} aria-hidden="true" />
                Calendário
              </button>
              <button
                type="button"
                className={modo === 'lista' ? agendaEstilos.botaoModoAtivo : agendaEstilos.botaoModo}
                onClick={() => setModo('lista')}
                aria-pressed={modo === 'lista'}
              >
                <List size={14} aria-hidden="true" />
                Lista
              </button>
            </div>
          </div>
        </div>

        {/* Calendário e lista entram com fade ao alternar */}
        {modo === 'calendario' ? (
          <div key="calendario" className="animate-entrar">
            <div className={agendaEstilos.calendarioTopo}>
              <span key={`${mesReferencia.ano}-${mesReferencia.mes}`} className={cn(agendaEstilos.mesTitulo, 'animate-entrar')}>
                {formatoMesAno.format(new Date(mesReferencia.ano, mesReferencia.mes, 1))}
              </span>
              <div className={agendaEstilos.navegacaoMes}>
                <button
                  type="button"
                  className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                  onClick={() => irParaMes(-1)}
                  aria-label="Mês anterior"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={irParaHoje}>
                  Hoje
                </button>
                <button
                  type="button"
                  className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                  onClick={() => irParaMes(1)}
                  aria-label="Próximo mês"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            <ErroCarregamento erro={erroCalendario} />
            {/* Carregando o mês: a própria grade é o esqueleto, com o brilho passando por cima */}
            {carregandoCalendario && !dadosCalendario && (
              <span role="status" className="visualmente-oculto">
                Carregando as consultas do mês…
              </span>
            )}

            <div className={agendaEstilos.gradeSemana} aria-hidden="true">
              {DIAS_SEMANA.map((dia) => (
                <div key={dia} className={agendaEstilos.diaSemana}>
                  {dia}
                </div>
              ))}
            </div>

            {/* key: ao trocar de mês a grade remonta e entra com fade + 4px */}
            <div
              key={`${mesReferencia.ano}-${mesReferencia.mes}`}
              className={cn(
                agendaEstilos.gradeDias,
                'animate-entrar',
                carregandoCalendario && !dadosCalendario && 'esqueleto-brilho rounded-raio-pequeno',
              )}
              role="grid"
              aria-label="Calendário mensal de consultas"
              onPointerLeave={() => setCelulaSobCursor(null)}
            >
              {diasGrade.map((dia, indice) => {
                const chave = chaveDiaLocal(dia)
                const eventos = agendamentosPorDia.get(chave) || []
                const foraMes = dia.getMonth() !== mesReferencia.mes
                const ehHoje = chave === chaveDiaLocal(hoje)
                const temEventos = eventos.length > 0

                return (
                  <button
                    key={chave}
                    type="button"
                    className={classesCelulaDia({ foraMes, temEventos, ehHoje })}
                    data-luz={luzDaCelula(indice, celulaSobCursor)}
                    // Só mouse: no toque, o "hover" do tap deixaria a luz presa no dia tocado
                    onPointerEnter={(evento) => evento.pointerType === 'mouse' && setCelulaSobCursor(indice)}
                    onClick={() => abrirModalDia(dia)}
                    aria-label={`${formatarData(dia.toISOString())}: ${eventos.length} ${eventos.length === 1 ? 'compromisso' : 'compromissos'}`}
                  >
                    <div className={agendaEstilos.cabecalhoDia}>
                      <span className={`${agendaEstilos.numeroDia} ${ehHoje ? agendaEstilos.numeroDiaHoje : ''}`}>
                        {dia.getDate()}
                      </span>
                      {temEventos && <span className={agendaEstilos.contagemEventos}>{eventos.length}</span>}
                    </div>

                    {temEventos && (
                      <div className={agendaEstilos.listaEventosDia}>
                        {eventos.slice(0, 2).map((evento) => {
                          const passou = new Date(evento.data_hora) <= agora
                          const classeStatus =
                            evento.status === 'agendada'
                              ? passou
                                ? agendaEstilos.evento_atrasada
                                : agendaEstilos.evento_agendada
                              : agendaEstilos[`evento_${evento.status}`]

                          return (
                            <span key={evento.id} className={`${agendaEstilos.eventoChip} ${classeStatus}`}>
                              <span className={agendaEstilos.eventoHora}>{formatarHora(evento.data_hora)}</span>
                              <span className={agendaEstilos.eventoNome}>{primeiroNome(evento.paciente.nome)}</span>
                            </span>
                          )
                        })}
                        {eventos.length > 2 && (
                          <span className={agendaEstilos.maisEventos}>+{eventos.length - 2} mais</span>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            <div className={agendaEstilos.legenda} aria-hidden="true">
              <span className={agendaEstilos.legendaItem}>
                <span className={`${agendaEstilos.legendaCor} ${agendaEstilos.evento_agendada}`} />
                Agendada
              </span>
              <span className={agendaEstilos.legendaItem}>
                <span className={`${agendaEstilos.legendaCor} ${agendaEstilos.evento_atrasada}`} />
                A registrar
              </span>
              <span className={agendaEstilos.legendaItem}>
                <span className={`${agendaEstilos.legendaCor} ${agendaEstilos.evento_realizada}`} />
                Realizada
              </span>
              <span className={agendaEstilos.legendaItem}>
                <span className={`${agendaEstilos.legendaCor} ${agendaEstilos.evento_faltou}`} />
                Faltou
              </span>
              <span className={agendaEstilos.legendaItem}>
                <span className={`${agendaEstilos.legendaCor} ${agendaEstilos.evento_cancelada}`} />
                Cancelada
              </span>
            </div>
          </div>
        ) : (
          <div key="lista" className="animate-entrar">
            <div className={estilos.abasPacientes} role="tablist" aria-label="Situação das consultas">
              {ABAS.map((item, indice) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`aba-agenda-${item.id}`}
                  aria-controls="painel-agenda"
                  aria-selected={aba === item.id}
                  tabIndex={aba === item.id ? 0 : -1}
                  className={estilos.abaPacientes}
                  onClick={() => mudarAba(item.id)}
                  onKeyDown={(evento) => navegarAbas(evento, indice)}
                >
                  {item.titulo}
                  {aba === item.id && dadosLista && <span className={estilos.contagem}>{dadosLista.total}</span>}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="painel-agenda" aria-labelledby={`aba-agenda-${aba}`} tabIndex={0} className={estilos.painelAgenda}>
              <ErroCarregamento erro={erroLista} />
              {carregandoLista && !dadosLista && <EsqueletoLista avatar texto="Carregando consultas…" />}
              {/* Aba e página zeram os dados: a lista remonta e entra com fade + 4px. O polling não. */}
              {dadosLista && (
                <div className="animate-entrar">
                  {dadosLista.itens.length === 0 ? (
                    <EstadoVazio icone={CalendarDays} titulo={selecionada.vazio.titulo}>
                      {selecionada.vazio.frase}
                    </EstadoVazio>
                  ) : (
                    <ListaSuave className={ui.lista}>
                      {dadosLista.itens.map((agendamento) => (
                        <ItemAgendamento key={agendamento.id} agendamento={agendamento} aoAlterar={atualizarTudo} />
                      ))}
                    </ListaSuave>
                  )}
                </div>
              )}
              <Paginacao dados={dadosLista} aoMudar={setPagina} carregando={carregandoLista} />
            </div>
          </div>
        )}
      </section>

      {diaModal && (
        <Suspense fallback={null}>
          <ModalAgendaDia
            dia={diaModal}
            aberto={modalAberto}
            abertura={aberturasModal}
            hoje={hoje}
            agendamentos={compromissosDiaModal}
            carregando={carregandoCalendario && !dadosCalendario}
            erro={dadosCalendario ? null : erroCalendario}
            aoTentarNovamente={atualizarCalendario}
            aoMudarDia={mudarDiaModal}
            aoFechar={() => setModalAberto(false)}
            // Horário clicado na grade, ou a sugestão para o dia ("Agendar neste dia"); a tela rola até o
            // formulário, que recebe o foco e o destaque
            aoAgendar={(valorCampo) => {
              setModalAberto(false)
              setDataPredefinida({ valor: valorCampo ?? sugestaoHorarioParaDia(diaModal), token: Date.now() })
            }}
            renderizarDetalhe={(agendamento) => (
              <ItemAgendamento key={agendamento.id} agendamento={agendamento} aoAlterar={atualizarTudo} />
            )}
          />
        </Suspense>
      )}
    </>
  )
}

// A janela da agenda já está saindo quando a tela começa a rolar até o formulário
const ESPERA_ROLAGEM_MS = 140

function FormularioAgendamento({ aoAgendar, dataPredefinida }) {
  const agora = useAgora()
  const [textoBusca, setTextoBusca] = useState('')
  const [busca, setBusca] = useState('')
  const [pacientes, setPacientes] = useState(null)
  const [erroPacientes, setErroPacientes] = useState('')
  const [pacienteEscolhido, setPacienteEscolhido] = useState(null)
  const pacienteId = pacienteEscolhido ? String(pacienteEscolhido.id) : ''
  const [tratamentos, setTratamentos] = useState({ pacienteId: '', itens: [] })
  const [escolhaTratamento, setEscolhaTratamento] = useState({ pacienteId: '', id: '' })
  const acompanhamentos = tratamentos.pacienteId === pacienteId ? tratamentos.itens : []
  const acompanhamentoId = escolhaTratamento.pacienteId === pacienteId ? escolhaTratamento.id : ''
  const [dataHora, setDataHora] = useState('')
  const [observacao, setObservacao] = useState('')
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [enviando, setEnviando] = useState(false)

  // "Agendar neste dia" no modal preenche a data: ajusta o estado no render quando chega um pedido novo
  // (token diferente), em vez de copiar num efeito
  const [tokenAplicado, setTokenAplicado] = useState(null)
  if (dataPredefinida?.valor && dataPredefinida.token !== tokenAplicado) {
    setTokenAplicado(dataPredefinida.token)
    setDataHora(dataPredefinida.valor)
  }

  // Leva até aqui sem salto: o foco vem na hora, sem rolar, e a rolagem suave (scroll-behavior do html; direta
  // com movimento reduzido) começa enquanto a janela sai. Depois o cartão e a data preenchida se destacam.
  const cartao = useRef(null)
  useEffect(() => {
    if (!dataPredefinida?.valor) return undefined
    document.getElementById('agenda-paciente')?.focus({ preventScroll: true })
    const espera = setTimeout(() => {
      // No celular o cartão quase ocupa a tela: aí o topo dele é que precisa aparecer
      const alto = cartao.current.offsetHeight > window.innerHeight * 0.6
      cartao.current.scrollIntoView({ block: alto ? 'start' : 'center' })
    }, ESPERA_ROLAGEM_MS)
    return () => clearTimeout(espera)
  }, [dataPredefinida])

  useEffect(() => {
    const temporizador = setTimeout(() => setBusca(textoBusca.trim()), 250)
    return () => clearTimeout(temporizador)
  }, [textoBusca])

  useEffect(() => {
    let ativo = true
    listarPacientesAgendaveis({ busca, pagina: 1, tamanho: 50 })
      .then((resultado) => {
        if (!ativo) return
        setPacientes(resultado)
        setErroPacientes('')
      })
      .catch((erroBusca) => ativo && setErroPacientes(mensagemDeErro(erroBusca)))
    return () => {
      ativo = false
    }
  }, [busca])

  useEffect(() => {
    if (!pacienteId) return undefined
    let ativo = true
    listarAcompanhamentosAgendaveis(pacienteId).then((itens) => {
      if (!ativo) return
      setTratamentos({ pacienteId, itens })
      setEscolhaTratamento({ pacienteId, id: itens.length === 1 ? String(itens[0].id) : '' })
    }).catch((falha) => ativo && setErro(mensagemDeErro(falha)))
    return () => { ativo = false }
  }, [pacienteId])

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setSucesso('')
    setEnviando(true)
    try {
      const agendamento = await agendarConsulta({
        paciente_id: Number(pacienteId),
        acompanhamento_id: Number(acompanhamentoId),
        data_hora: campoDataHoraParaIso(dataHora),
        observacao: observacao.trim() || null,
      })
      setSucesso(`Consulta de ${agendamento.paciente.nome} agendada para ${formatarDataHora(agendamento.data_hora)}.`)
      setDataHora('')
      setObservacao('')
      aoAgendar()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setEnviando(false)
    }
  }

  const semPacientes = pacientes && pacientes.total === 0 && !busca
  const comPaciente = Boolean(pacienteId)

  return (
    <section ref={cartao} className={cn(ui.cartao, '@container relative scroll-mt-6 ate-900:scroll-mt-32')} aria-labelledby="agendar-titulo">
      {tokenAplicado && <span key={tokenAplicado} className="destaque-chegada" aria-hidden="true" />}
      <form className="grid gap-4" onSubmit={aoEnviar}>
        <div className="grid gap-[0.15rem]">
          <h2 id="agendar-titulo" className="m-0">Agendar consulta</h2>
          <p className="m-0 text-[0.85rem] text-texto-suave">Escolha o paciente, o horário e o acompanhamento.</p>
        </div>

        {/* Linha 1: quem e quando. Em espaço estreito, empilha. */}
        <div className="grid items-end gap-3 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="grid gap-[0.35rem]">
            {/* O gatilho é um botão: o rótulo aponta para ele, e a busca fica dentro da lista */}
            <label htmlFor="agenda-paciente">Paciente</label>
            <SeletorPaciente
              id="agenda-paciente"
              pacientes={pacientes}
              escolhido={pacienteEscolhido}
              textoBusca={textoBusca}
              aoBuscar={setTextoBusca}
              aoEscolher={setPacienteEscolhido}
            />
          </div>
          <div className="grid gap-[0.35rem]">
            <label htmlFor="agenda-data">Data e hora</label>
            <div className="relative">
              <CampoDataHora
                id="agenda-data"
                value={dataHora}
                min={paraCampoDataHora(agora)}
                onChange={setDataHora}
                required
              />
              {tokenAplicado && <span key={tokenAplicado} className="destaque-chegada rounded-raio-pequeno" aria-hidden="true" />}
            </div>
          </div>
        </div>

        {/*
         * Linha 2: acompanhamento, observação e botão. O acompanhamento só existe depois de escolher o
         * paciente: a coluna abre de 0fr a 1fr (mesmo movimento do campo de profissão do Novo usuário).
         */}
        <div
          className={cn(
            'grid items-end gap-3 transition-[grid-template-columns] duration-200 ease-saida motion-reduce:transition-none',
            comPaciente
              ? '@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]'
              : '@3xl:grid-cols-[minmax(0,0fr)_minmax(0,1.4fr)_auto]',
          )}
        >
          <div
            inert={!comPaciente}
            className={cn(
              'grid min-w-0 gap-[0.35rem] overflow-hidden transition-opacity duration-200 ease-saida motion-reduce:transition-none',
              comPaciente ? 'opacity-100' : 'opacity-0 @max-3xl:hidden',
            )}
          >
            <label htmlFor="agenda-acompanhamento" className="whitespace-nowrap">Acompanhamento</label>
            <select
              id="agenda-acompanhamento"
              value={acompanhamentoId}
              onChange={(evento) => setEscolhaTratamento({ pacienteId, id: evento.target.value })}
              required={comPaciente}
            >
              <option value="">{tratamentos.pacienteId === pacienteId ? 'Selecione o tratamento' : 'Carregando…'}</option>
              {acompanhamentos.map((item) => <option key={item.id} value={item.id}>{item.titulo}</option>)}
            </select>
          </div>
          <div className="grid gap-[0.35rem]">
            <label htmlFor="agenda-observacao">
              Observação <span className="font-normal text-texto-suave">(opcional)</span>
            </label>
            <input
              id="agenda-observacao"
              value={observacao}
              onChange={(evento) => setObservacao(evento.target.value)}
              maxLength={255}
              placeholder="Ex.: Retorno para mostrar os exames"
            />
          </div>
          <button
            type="submit"
            className={cn(ui.botao, 'justify-center whitespace-nowrap')}
            disabled={enviando || !pacienteId || !acompanhamentoId}
          >
            <CalendarPlus size={16} aria-hidden="true" />
            {enviando ? 'Agendando…' : 'Agendar consulta'}
          </button>
        </div>

        <p className={cn(ui.ajuda, 'm-0')}>
          {semPacientes
            ? 'Ainda não há pacientes para agendar. Abra um acompanhamento para o paciente e ele aparece aqui.'
            : 'Aparecem os pacientes com acompanhamento ativo, inclusive para a primeira consulta. Duas consultas agendadas ficam a pelo menos 30 minutos uma da outra.'}
        </p>
        <Alerta tipo="erro">{erroPacientes || erro}</Alerta>
        <Alerta tipo="sucesso">{sucesso}</Alerta>
      </form>
    </section>
  )
}

/** Uma consulta com as ações (realizada, faltou, remarcar, cancelar): na lista e no detalhe da agenda do dia. */
function ItemAgendamento({ agendamento, aoAlterar }) {
  const agora = useAgora()
  const confirmar = useConfirmar()
  const [editando, setEditando] = useState(false)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const { paciente } = agendamento
  const agendada = agendamento.status === 'agendada'
  const passou = new Date(agendamento.data_hora) <= agora

  async function mudarStatus(status) {
    setErro('')
    setOcupado(true)
    try {
      await alterarStatusAgendamento(agendamento.id, status)
      await aoAlterar()
    } catch (erroAcao) {
      setErro(mensagemDeErro(erroAcao))
    } finally {
      setOcupado(false)
    }
  }

  async function cancelar() {
    const confirmado = await confirmar({
      titulo: `Cancelar a consulta de ${paciente.nome}?`,
      mensagem: `A consulta de ${formatarDataHora(agendamento.data_hora)} será cancelada e o horário ficará livre. Essa ação não pode ser desfeita.`,
      rotuloConfirmar: 'Cancelar consulta',
      rotuloCancelar: 'Manter',
      perigo: true,
    })
    if (confirmado) mudarStatus('cancelada')
  }

  return (
    <li className={ui.itemListaConsulta}>
      <div className={ui.linhaComAcoes}>
        <div className={ui.pessoa}>
          <Avatar nome={paciente.nome} tipo="paciente" />
          <div>
            <div className={ui.pessoaNome}>
              {formatarDataHora(agendamento.data_hora)} · {paciente.nome}{' '}
              {agendada && !passou && <Etiqueta variante="info">{formatarPrazoRelativo(agendamento.data_hora, agora)}</Etiqueta>}
              {agendada && passou && <Etiqueta variante="alerta">A registrar</Etiqueta>}
              {!agendada && (
                <Etiqueta variante={VARIANTES_STATUS[agendamento.status]}>{ROTULOS_STATUS_AGENDAMENTO[agendamento.status]}</Etiqueta>
              )}
            </div>
            <div className={estilos.meta}>
              {paciente.email && <span>{paciente.email}</span>}
              {agendamento.observacao && <span>{agendamento.observacao}</span>}
              <span>Agendada por {agendamento.criado_por.nome}</span>
            </div>
          </div>
        </div>
        {agendada && (
          <div className={ui.acoes}>
            {passou && (
              <>
                <button type="button" className={cn(ui.botao, ui.botaoPequeno)} onClick={() => mudarStatus('realizada')} disabled={ocupado}>
                  <Check size={14} aria-hidden="true" />
                  Realizada
                </button>
                <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={() => mudarStatus('faltou')} disabled={ocupado}>
                  <CalendarX size={14} aria-hidden="true" />
                  Faltou
                </button>
              </>
            )}
            {!passou && (
              <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={() => setEditando(true)} disabled={ocupado}>
                <Pencil size={14} aria-hidden="true" />
                Remarcar
              </button>
            )}
            <button type="button" className={cn(ui.botaoPerigo, ui.botaoPequeno)} onClick={cancelar} disabled={ocupado}>
              <Ban size={14} aria-hidden="true" />
              Cancelar
            </button>
          </div>
        )}
      </div>
      <Alerta tipo="erro">{erro}</Alerta>

      <Modal
        aberto={editando}
        aoFechar={() => setEditando(false)}
        icone={CalendarClock}
        titulo="Remarcar consulta"
        descricao={`${paciente.nome} · marcada para ${formatarDataHora(agendamento.data_hora)}`}
      >
        <FormularioRemarcacao
          agendamento={agendamento}
          aoSalvar={async () => {
            setEditando(false)
            await aoAlterar()
          }}
          aoCancelar={() => setEditando(false)}
        />
      </Modal>
    </li>
  )
}

function FormularioRemarcacao({ agendamento, aoSalvar, aoCancelar }) {
  const agora = useAgora()
  const [dataHora, setDataHora] = useState(paraCampoDataHora(new Date(agendamento.data_hora)))
  const [observacao, setObservacao] = useState(agendamento.observacao || '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    setSalvando(true)
    try {
      await remarcarConsulta(agendamento.id, { data_hora: campoDataHoraParaIso(dataHora), observacao: observacao.trim() || null })
      await aoSalvar()
    } catch (erroEdicao) {
      setErro(mensagemDeErro(erroEdicao))
      setSalvando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={enviar} aria-label={`Remarcar a consulta de ${agendamento.paciente.nome}`}>
      <fieldset className={estilos.camposEdicao} disabled={salvando}>
        <legend className="visualmente-oculto">Nova data e observação</legend>
        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor={`remarcar-data-${agendamento.id}`}>Nova data e hora</label>
            <CampoDataHora
              id={`remarcar-data-${agendamento.id}`}
              value={dataHora}
              min={paraCampoDataHora(agora)}
              onChange={setDataHora}
              required
              autoFocus
            />
          </div>
          <div>
            <label htmlFor={`remarcar-observacao-${agendamento.id}`}>Observação</label>
            <input
              id={`remarcar-observacao-${agendamento.id}`}
              value={observacao}
              onChange={(evento) => setObservacao(evento.target.value)}
              maxLength={255}
            />
          </div>
        </div>
        <Alerta tipo="erro">{erro}</Alerta>
        <div className={ui.acoes}>
          <button type="submit" className={ui.botao}>{salvando ? 'Salvando…' : 'Salvar'}</button>
          <button type="button" className={ui.botaoSecundario} onClick={aoCancelar}>Cancelar</button>
        </div>
      </fieldset>
    </form>
  )
}
