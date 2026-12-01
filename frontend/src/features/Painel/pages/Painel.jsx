import { CalendarClock, CalendarDays, ChevronDown, CircleCheck, ClipboardList, Clock, FileText, LayoutGrid, SlidersHorizontal, TriangleAlert, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { consentimentoLgpd, revogarConsentimentoLgpd } from '@/services/data/auth'
import { obterPendencias } from '@/services/data/painel'
import { mensagemDeErro, obterPagina } from '@/services/api/cliente'
import { useConfirmar } from '@/components/Confirmacao'
import { AgendaConsultas } from '@/features/Agenda'
import { FormularioConta } from '@/features/Contas'
import { Alerta, Avatar, BlocoEsqueleto, ErroCarregamento, EsqueletoLista, EstadoVazio, Etiqueta, Faixa, estilos as ui } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { useAgora } from '@/hooks/useAgora'
import { useAtualizacaoPeriodica } from '@/hooks/useAtualizacaoPeriodica'
import {
  ROTULOS_CATEGORIA,
  ROTULOS_PASSO,
  ROTULOS_TIPO_SOLICITACAO,
  formatarData,
  formatarDataHora,
  formatarDataPorExtenso,
  formatarPrazoRelativo,
  primeiroNome,
} from '@/utils/formatacao'
import { estilos, tonsResumo } from '@/components/estilosPaginas'

export default function Painel() {
  const { usuario, ehMedico, ehPaciente, ehColaborador } = useAuth()
  const { dados, erro, carregando, atualizar } = useAtualizacaoPeriodica(obterPendencias)
  const agora = useAgora()
  const [parametros, setParametros] = useSearchParams()
  const temAbas = ehMedico || ehPaciente
  const abaParam = parametros.get('aba')
  const abaAtual = ehColaborador ? 'acoes' : !temAbas ? 'dashboards' : abaParam === 'acoes' ? 'acoes' : 'dashboards'
  const resumo = dados ? resumoDoPainel(dados, !temAbas) : null

  function irParaAba(id) {
    setAberto(false)
    setParametros(id === 'dashboards' ? {} : { aba: id }, { replace: true })
  }
  // Gaveta de cada resumo: um aberto por vez. "aberturas" remonta o conteúdo a cada abertura, para os
  // itens entrarem em sequência de novo; ao fechar ele continua montado, para a animação de saída.
  const [selecionado, setSelecionado] = useState(null)
  const [aberto, setAberto] = useState(false)
  const [aberturas, setAberturas] = useState(0)

  const refResumos = useRef(null)

  function alternarResumo(id) {
    if (aberto && selecionado === id) {
      setAberto(false)
    } else {
      setSelecionado(id)
      setAberto(true)
      setAberturas((n) => n + 1)
    }
  }

  // A gaveta flutua sobre o conteúdo: fecha com Esc (o foco volta ao resumo) ou com um clique fora
  useEffect(() => {
    if (!aberto) return undefined
    function aoClicarFora(evento) {
      if (!refResumos.current?.contains(evento.target)) setAberto(false)
    }
    function aoTeclar(evento) {
      if (evento.key !== 'Escape') return
      setAberto(false)
      document.getElementById(`resumo-${selecionado}`)?.focus()
    }
    document.addEventListener('pointerdown', aoClicarFora)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('pointerdown', aoClicarFora)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [aberto, selecionado])
  const subtitulo = ehMedico
    ? 'Veja o que precisa da sua atenção.'
    : ehPaciente
      ? 'Veja o que você precisa fazer e até quando.'
      : ehColaborador
        ? 'Agende as consultas e registre as que já aconteceram.'
        : 'Acompanhe as solicitações destinadas a você.'

  return (
    <div className={estilos.pilha}>
      {/* Dashboard: o que pede atenção fica no topo; cada resumo abre a sua lista (Progressive Disclosure) */}
      <Faixa aria-labelledby="titulo-painel">
        <div className={estilos.faixaTopo}>
          <div>
            <p className={ui.sobretituloFaixa}>{formatarDataPorExtenso(agora)}</p>
            <h1 id="titulo-painel" className={estilos.tituloFaixa}>
              Olá, {primeiroNome(usuario.nome)}
            </h1>
            <p className={estilos.subtituloFaixa}>{resumo?.frase ?? subtitulo}</p>
          </div>
        </div>
        {!temAbas && abaAtual === 'dashboards' && carregando && !dados && (
          <ResumosCarregando quantidade={ehMedico ? 3 : ehPaciente ? 4 : ehColaborador ? 0 : 2} />
        )}
        {!temAbas && abaAtual === 'dashboards' && resumo && (
          <div ref={refResumos} className={cn(estilos.resumos, 'animate-entrar')} style={{ '--colunas': resumo.itens.length }}>
            {resumo.itens.map((item) => {
              const estaAberto = aberto && selecionado === item.id
              // Cada resumo com a sua gaveta logo abaixo, na mesma largura dele
              return (
                <div key={item.id} className={estilos.areaResumo}>
                  <Resumo {...item} aberto={estaAberto} aoAlternar={() => alternarResumo(item.id)} />
                  <GavetaResumo item={item} aberto={estaAberto} chave={`${item.id}-${aberturas}`} />
                </div>
              )
            })}
          </div>
        )}
      </Faixa>

      {temAbas && (
        <div className={estilos.abas} role="tablist" aria-label="Visões do painel">
          <button
            type="button"
            role="tab"
            id="aba-painel-dashboards"
            aria-selected={abaAtual === 'dashboards'}
            aria-controls="conteudo-painel-dashboards"
            className={abaAtual === 'dashboards' ? estilos.abaAtiva : estilos.aba}
            onClick={() => irParaAba('dashboards')}
          >
            <LayoutGrid size={16} aria-hidden="true" />
            Dashboards
          </button>
          <button
            type="button"
            role="tab"
            id="aba-painel-acoes"
            aria-selected={abaAtual === 'acoes'}
            aria-controls="conteudo-painel-acoes"
            className={abaAtual === 'acoes' ? estilos.abaAtiva : estilos.aba}
            onClick={() => irParaAba('acoes')}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Ações
          </button>
        </div>
      )}

      <ErroCarregamento erro={erro} />

      {abaAtual === 'dashboards' && (
        <div id="conteudo-painel-dashboards" role={temAbas ? 'tabpanel' : undefined} aria-labelledby={temAbas ? 'aba-painel-dashboards' : undefined} className={estilos.pilha}>
          {dados?.tipo_usuario === 'parceiro' && <PainelParceiro />}
          {temAbas && carregando && !dados && (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4" role="status">
              <span className="visualmente-oculto">Carregando os resumos…</span>
              {Array.from({ length: ehMedico ? 3 : 4 }, (_, indice) => (
                <div key={indice} className="flex items-center gap-[0.85rem] rounded-raio border border-borda bg-superficie px-5 py-4 shadow-sombra" aria-hidden="true">
                  <BlocoEsqueleto className="size-[2.6rem] shrink-0 rounded-[10px]" />
                  <div className="grid flex-1 gap-2">
                    <BlocoEsqueleto className="h-7 w-10" />
                    <BlocoEsqueleto className="h-3 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {temAbas && resumo && resumo.itens.length > 0 && (
            <>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
                {resumo.itens.map((item) => {
                  const Icone = item.icone
                  const estaAberto = aberto && selecionado === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-expanded={estaAberto}
                      aria-controls={`painel-dashboard-${item.id}`}
                      onClick={() => alternarResumo(item.id)}
                      className={cn(
                        'flex cursor-pointer items-center gap-[0.85rem] rounded-raio border bg-superficie px-5 py-4 text-left shadow-sombra transition-[border-color,background,translate] duration-150',
                        estaAberto
                          ? 'border-primaria bg-primaria-suave'
                          : 'border-borda hover:-translate-y-px hover:border-borda-forte hover:bg-superficie-suave',
                      )}
                    >
                      <span className={cn(estilos.resumoIcone, tonsResumo[item.tipo])}>
                        <Icone size={20} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[1.65rem] leading-none font-bold tabular-nums text-texto">{item.numero}</span>
                        <span className="mt-1 block text-[0.86rem] font-medium text-texto-suave">{item.rotulo}</span>
                      </span>
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className={cn('text-texto-suave transition-transform duration-200', estaAberto && 'rotate-180 text-primaria')}
                      />
                    </button>
                  )
                })}
              </div>

              {(() => {
                const itemSelecionado = aberto ? resumo.itens.find((item) => item.id === selecionado) : null
                if (!itemSelecionado) return null
                return (
                  <Secao
                    key={`${itemSelecionado.id}-${aberturas}`}
                    id={`painel-dashboard-${itemSelecionado.id}`}
                    titulo={itemSelecionado.titulo}
                    quantidade={itemSelecionado.numero}
                  >
                    {itemSelecionado.conteudo}
                  </Secao>
                )
              })()}
            </>
          )}
        </div>
      )}

      {abaAtual === 'acoes' && (
        <div id="conteudo-painel-acoes" role={temAbas ? 'tabpanel' : undefined} aria-labelledby={temAbas ? 'aba-painel-acoes' : undefined} className={estilos.pilha}>
          {ehMedico && <FormularioConta aoCriar={atualizar} />}
          {(ehMedico || ehColaborador) && <AgendaConsultas />}
          {dados?.tipo_usuario === 'paciente' && (
            <Secao id="meus-dados" titulo="Meus dados (LGPD)">
              <CardConsentimentoLgpd />
            </Secao>
          )}
        </div>
      )}
    </div>
  )
}

function linkAcompanhamento(acompanhamentoId, aba) {
  return `/acompanhamentos/${acompanhamentoId}?aba=${aba}`
}

/** Frase do topo da faixa: quantos itens pedem atenção. */
function fraseAtencao(quantidade) {
  if (quantidade === 0) return 'Nada pede sua atenção agora.'
  return quantidade === 1 ? '1 item pede sua atenção.' : `${quantidade} itens pedem sua atenção.`
}

/**
 * Resumos da faixa do Painel, por tipo de usuário, e a frase com o que pede atenção (o que está
 * pendente ou para revisar; consultas agendadas não contam). Cada resumo traz o título e a lista que
 * a gaveta mostra ao ser aberto. Colaborador não tem resumos: null.
 */
function resumoDoPainel(painel, naGaveta = true) {
  if (painel.tipo_usuario === 'medico') {
    const { documentos_aguardando_revisao: documentos, solicitacoes_vencidas: vencidas } = painel
    const proximas = painel.solicitacoes_proximas_do_prazo
    const rotuloProximas = `Vencem em até ${painel.dias_prazo_proximo} dias`
    return {
      frase: fraseAtencao(documentos.length + vencidas.length + proximas.length),
      itens: [
        {
          id: 'documentos',
          icone: FileText,
          numero: documentos.length,
          rotulo: 'Documentos para revisar',
          tipo: 'documento',
          titulo: 'Documentos aguardando revisão',
          conteudo: <ListaDocumentos documentos={documentos} naGaveta={naGaveta} />,
        },
        {
          id: 'vencidas',
          icone: TriangleAlert,
          numero: vencidas.length,
          rotulo: 'Solicitações vencidas',
          tipo: 'vencida',
          titulo: 'Solicitações vencidas',
          conteudo: (
            <ListaSolicitacoes solicitacoes={vencidas} vazio="Nenhuma solicitação vencida." mostrarPaciente mostrarDestinatario naGaveta={naGaveta} />
          ),
        },
        {
          id: 'proximas',
          icone: Clock,
          numero: proximas.length,
          rotulo: rotuloProximas,
          tipo: 'solicitacao',
          titulo: rotuloProximas,
          conteudo: (
            <ListaSolicitacoes
              solicitacoes={proximas}
              vazio="Nenhuma solicitação vencendo nos próximos dias."
              mostrarPaciente
              mostrarDestinatario
              naGaveta={naGaveta}
            />
          ),
        },
      ],
    }
  }
  if (painel.tipo_usuario === 'paciente') {
    const { solicitacoes_pendentes: pendentes, consultas_extras: consultasExtras, proximas_consultas: proximas } = painel
    const vencidas = pendentes.filter((s) => s.vencida)
    return {
      frase: fraseAtencao(pendentes.length),
      itens: [
        {
          id: 'pendencias',
          icone: ClipboardList,
          numero: pendentes.length,
          rotulo: 'Pendências',
          tipo: 'solicitacao',
          titulo: 'O que você precisa fazer',
          conteudo: <ListaSolicitacoes solicitacoes={pendentes} vazio="Nenhuma pendência no momento." naGaveta={naGaveta} />,
        },
        {
          id: 'vencidas',
          icone: TriangleAlert,
          numero: vencidas.length,
          rotulo: 'Vencidas',
          tipo: 'vencida',
          titulo: 'Pendências vencidas',
          conteudo: <ListaSolicitacoes solicitacoes={vencidas} vazio="Nenhuma pendência vencida." naGaveta={naGaveta} />,
        },
        {
          id: 'consultas-extras',
          icone: CalendarClock,
          numero: consultasExtras.length,
          rotulo: 'Consultas extras marcadas',
          tipo: 'consulta',
          titulo: 'Consultas extras marcadas pelo médico',
          conteudo: <ListaConsultasExtras consultas={consultasExtras} naGaveta={naGaveta} />,
        },
        {
          id: 'proximas-consultas',
          icone: CalendarDays,
          numero: proximas.length,
          rotulo: 'Consultas agendadas',
          tipo: 'consulta',
          titulo: 'Suas próximas consultas',
          conteudo: <ListaAgendamentos agendamentos={proximas} vazio="Nenhuma consulta agendada no momento." naGaveta={naGaveta} />,
        },
      ],
    }
  }
  if (painel.tipo_usuario === 'parceiro') {
    const pendentes = painel.solicitacoes_pendentes
    const vazioParceiro = (
      <>
        Nenhuma solicitação pendente. Em <Link to="/acompanhamentos">Pacientes</Link> você consulta a anamnese de quem foi
        atribuído a você e envia documentos.
      </>
    )
    return {
      frase: fraseAtencao(pendentes.length),
      itens: [
        {
          id: 'pendencias',
          icone: ClipboardList,
          numero: pendentes.length,
          rotulo: 'Solicitações para você',
          tipo: 'solicitacao',
          titulo: 'Solicitações destinadas a você',
          conteudo: <ListaSolicitacoes solicitacoes={pendentes} vazio={vazioParceiro} mostrarPaciente />,
        },
        {
          id: 'vencidas',
          icone: TriangleAlert,
          numero: pendentes.filter((s) => s.vencida).length,
          rotulo: 'Vencidas',
          tipo: 'vencida',
          titulo: 'Solicitações vencidas',
          conteudo: (
            <ListaSolicitacoes
              solicitacoes={pendentes.filter((s) => s.vencida)}
              vazio="Nenhuma solicitação vencida."
              mostrarPaciente
            />
          ),
        },
      ],
    }
  }
  return null
}

/**
 * Resumo dentro da faixa: número grande com ícone na cor do tipo (consulta | solicitacao | documento | vencida). É um
 * botão que abre e fecha a gaveta com a lista (aria-expanded); a seta gira quando aberto.
 */
function Resumo({ id, icone: Icone, numero, rotulo, tipo, aberto, aoAlternar }) {
  return (
    <button
      type="button"
      id={`resumo-${id}`}
      className={estilos.resumo}
      aria-expanded={aberto}
      aria-controls={`gaveta-${id}`}
      onClick={aoAlternar}
    >
      <span className={`${estilos.resumoIcone} ${tonsResumo[tipo]}`}>
        <Icone size={20} aria-hidden="true" />
      </span>
      <span>
        <span className={estilos.resumoNumero}>{numero}</span>
        <span className={estilos.resumoRotulo}>{rotulo}</span>
      </span>
      <ChevronDown size={18} aria-hidden="true" className={cn(estilos.resumoSeta, aberto && estilos.resumoSetaAberta)} />
    </button>
  )
}

/** Resumos carregando: os cartões da faixa no mesmo formato, com blocos no lugar do ícone e do número. */
function ResumosCarregando({ quantidade }) {
  if (quantidade === 0) return null
  return (
    <div className={cn(estilos.resumos, 'esqueleto-faixa')} style={{ '--colunas': quantidade }} role="status">
      <span className="visualmente-oculto">Carregando os resumos…</span>
      {Array.from({ length: quantidade }, (_, indice) => (
        <div key={indice} className={estilos.resumoCarregando} aria-hidden="true">
          <BlocoEsqueleto className="size-[2.6rem] shrink-0 rounded-[10px]" />
          <div className="grid flex-1 gap-2">
            <BlocoEsqueleto className="h-7 w-10" />
            <BlocoEsqueleto className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  )
}

function Secao({ id, titulo, quantidade, children }) {
  return (
    <section id={id} className={ui.cartao}>
      <div className={ui.cartaoCabecalho}>
        <h2>
          {titulo}
          {quantidade > 0 && <span className={estilos.contagem}>{quantidade}</span>}
        </h2>
      </div>
      {children}
    </section>
  )
}

function PrazoSolicitacao({ solicitacao }) {
  const agora = useAgora()
  return solicitacao.vencida ? (
    <Etiqueta variante="perigo">Venceu {formatarPrazoRelativo(solicitacao.prazo, agora)}</Etiqueta>
  ) : (
    <Etiqueta variante="alerta">Vence {formatarPrazoRelativo(solicitacao.prazo, agora)}</Etiqueta>
  )
}

/**
 * Dropdown abaixo do resumo, na largura dele, flutuando sobre o conteúdo. Abre animando a altura;
 * fechado fica inerte (o Tab e o leitor de tela não entram no que está escondido). `chave` muda a cada
 * abertura, para o conteúdo remontar e os itens entrarem em sequência de novo.
 */
function GavetaResumo({ item, aberto, chave }) {
  return (
    <div className={cn(estilos.gaveta, aberto && estilos.gavetaAberta)}>
      <div id={`gaveta-${item.id}`} className={estilos.gavetaJanela} inert={!aberto}>
        <div className={estilos.gavetaMoldura}>
          <span className={estilos.gavetaSeta} aria-hidden="true" />
          <section key={chave} aria-labelledby={`titulo-gaveta-${item.id}`} className={estilos.gavetaConteudo}>
            <div className={estilos.gavetaCabecalho}>
              <span className={`${estilos.gavetaIcone} ${tonsResumo[item.tipo]}`}>
                <item.icone size={17} aria-hidden="true" />
              </span>
              <h2 id={`titulo-gaveta-${item.id}`} className={estilos.gavetaTitulo}>
                {item.titulo}
              </h2>
              <span className={estilos.gavetaQuantidade}>{item.numero}</span>
            </div>
            {item.conteudo}
          </section>
        </div>
      </div>
    </div>
  )
}

/** Os itens da gaveta entram em sequência (30ms entre eles, até o oitavo). */
function atrasoEntrada(indice) {
  return { animationDelay: `${Math.min(indice, 8) * 30}ms` }
}

/** Lista vazia dentro da gaveta: texto claro numa moldura tracejada. icone: o elemento já pronto. */
function VazioGaveta({ icone = <CircleCheck size={18} aria-hidden="true" />, children }) {
  return (
    <p className={estilos.vazioGaveta}>
      {icone}
      <span>{children}</span>
    </p>
  )
}

function ItemSolicitacao({ solicitacao, indice, mostrarPaciente, mostrarDestinatario, naGaveta = true }) {
  const classeItem = naGaveta
    ? cn(
        solicitacao.vencida ? estilos.itemGavetaDestaque : estilos.itemGaveta,
        'transition-[background,border-color] duration-150 hover:border-menu-destaque/45 hover:bg-menu-ativo',
      )
    : solicitacao.vencida
      ? ui.itemListaDestaque
      : ui.itemListaSolicitacao

  return (
    <li className={classeItem} style={naGaveta ? atrasoEntrada(indice) : undefined}>
      <Link
        to={linkAcompanhamento(solicitacao.acompanhamento.id, 'solicitacoes')}
        className="block text-inherit no-underline"
      >
        <div className={ui.cabecalhoItem}>
          <span className={naGaveta ? estilos.linkGaveta : estilos.linkItem}>
            {ROTULOS_TIPO_SOLICITACAO[solicitacao.tipo]}
          </span>
          <PrazoSolicitacao solicitacao={solicitacao} />
        </div>
        <p className={naGaveta ? estilos.textoGaveta : estilos.textoItem}>{solicitacao.descricao}</p>
        <div className={naGaveta ? estilos.metaGaveta : estilos.meta}>
          {mostrarPaciente && <span>{solicitacao.acompanhamento.paciente.nome}</span>}
          <span>Prazo: {formatarDataHora(solicitacao.prazo)}</span>
          {mostrarDestinatario && solicitacao.destinatario.tipo_usuario === 'parceiro' && (
            <span>
              A cargo de {solicitacao.destinatario.nome} ({solicitacao.destinatario.profissao})
            </span>
          )}
        </div>
      </Link>
    </li>
  )
}

function ListaSolicitacoes({ solicitacoes, vazio, naGaveta = true, ...opcoes }) {
  if (solicitacoes.length === 0) {
    return naGaveta ? <VazioGaveta>{vazio}</VazioGaveta> : <EstadoVazio icone={CircleCheck} titulo={vazio} />
  }
  return (
    <ul className={naGaveta ? estilos.listaGaveta : ui.lista}>
      {solicitacoes.map((s, indice) => (
        <ItemSolicitacao key={s.id} solicitacao={s} indice={indice} naGaveta={naGaveta} {...opcoes} />
      ))}
    </ul>
  )
}

/** Documentos enviados que aguardam a revisão do médico. */
function ListaDocumentos({ documentos, naGaveta = true }) {
  if (documentos.length === 0) {
    return naGaveta ? (
      <VazioGaveta>Nenhum documento aguardando revisão.</VazioGaveta>
    ) : (
      <EstadoVazio icone={CircleCheck} titulo="Nenhum documento aguardando revisão." />
    )
  }
  return (
    <ul className={naGaveta ? estilos.listaGaveta : ui.lista}>
      {documentos.map((documento, indice) => (
        <li
          key={documento.id}
          className={naGaveta ? estilos.itemGaveta : ui.itemListaDocumento}
          style={naGaveta ? atrasoEntrada(indice) : undefined}
        >
          <div className={ui.cabecalhoItem}>
            <Link to={linkAcompanhamento(documento.acompanhamento.id, 'documentos')} className={naGaveta ? estilos.linkGaveta : estilos.linkItem}>
              {documento.titulo}
            </Link>
            <Etiqueta variante="info">{ROTULOS_CATEGORIA[documento.categoria]}</Etiqueta>
          </div>
          <div className={naGaveta ? estilos.metaGaveta : estilos.meta}>
            <span>{documento.acompanhamento.paciente.nome}</span>
            {documento.enviado_por.id !== documento.acompanhamento.paciente.id && <span>Enviado por {documento.enviado_por.nome}</span>}
            <span>{formatarData(documento.criado_em)}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Consultas extras que o médico marcou para o paciente. */
function ListaConsultasExtras({ consultas, naGaveta = true }) {
  const agora = useAgora()
  if (consultas.length === 0) {
    return naGaveta ? (
      <VazioGaveta icone={<CalendarClock size={18} aria-hidden="true" />}>Nenhuma consulta extra marcada.</VazioGaveta>
    ) : (
      <EstadoVazio icone={CalendarClock} titulo="Nenhuma consulta extra marcada." />
    )
  }
  return (
    <ul className={naGaveta ? estilos.listaGaveta : ui.lista}>
      {consultas.map((s, indice) => (
        <li
          key={s.id}
          className={naGaveta ? estilos.itemGaveta : ui.itemListaConsulta}
          style={naGaveta ? atrasoEntrada(indice) : undefined}
        >
          <div className={ui.cabecalhoItem}>
            <strong className={cn('tabular-nums', naGaveta ? 'text-menu-texto-forte' : 'text-texto')}>
              {formatarDataHora(s.prazo)}
            </strong>
            <Etiqueta variante="info">{formatarPrazoRelativo(s.prazo, agora)}</Etiqueta>
          </div>
          <p className={naGaveta ? estilos.textoGaveta : estilos.textoItem}>{s.descricao}</p>
        </li>
      ))}
    </ul>
  )
}

const MENSAGEM_REVOGACAO =
  'Você pode revogar a autorização dada para o tratamento dos seus dados de saúde (LGPD, art. 18). ' +
  'As informações já registradas continuam arquivadas por guarda legal do prontuário, mas o médico ' +
  'não consegue anotar dados novos até que haja um novo aceite. Deseja revogar?'

function CardConsentimentoLgpd() {
  // undefined enquanto carrega; null se não deu para ler
  const [estado, setEstado] = useState(undefined)
  const [erro, setErro] = useState('')
  const confirmar = useConfirmar()

  // Trilha única: estado do aceite vigente (pacientes têm um só registro vigente, ou revogado)
  useEffect(() => {
    consentimentoLgpd().then(setEstado).catch(() => setEstado(null))
  }, [])

  // Sem isto, a mensagem de falha piscava na tela antes de a resposta chegar
  if (estado === undefined) {
    return (
      <div role="status">
        <span className="visualmente-oculto">Carregando o consentimento…</span>
        <BlocoEsqueleto className="h-4 w-3/5" />
        <BlocoEsqueleto className="mt-3 h-10 w-48 rounded-raio-pequeno" />
      </div>
    )
  }
  if (!estado) return <p className={ui.ajuda}>Não foi possível ler a situação do seu consentimento.</p>

  if (estado.concedido_em == null) {
    return (
      <p className={ui.ajuda}>
        Você ainda não aceitou o termo de tratamento de dados. Ele é apresentado quando você define sua senha.
      </p>
    )
  }

  async function aoRevogar() {
    if (
      !(await confirmar({
        titulo: 'Revogar consentimento',
        mensagem: MENSAGEM_REVOGACAO,
        rotuloConfirmar: 'Revogar',
        perigo: true,
      }))
    ) {
      return
    }
    setErro('')
    try {
      const atualizado = await revogarConsentimentoLgpd()
      setEstado(atualizado)
    } catch (erroRevogacao) {
      setErro(mensagemDeErro(erroRevogacao))
    }
  }

  return (
    // key: ao revogar, o novo estado entra com fade no lugar do anterior
    <div key={String(estado.vigente)} className="animate-entrar">
      <p className={ui.ajuda}>
        {estado.vigente
          ? `Consentimento vigente, concedido em ${formatarDataHora(estado.concedido_em)} (termo ${estado.versao_termo}).`
          : `Consentimento revogado em ${formatarDataHora(estado.revogado_em)}.`}
      </p>
      {estado.vigente ? (
        <>
          <button type="button" className={ui.botaoSecundario} onClick={aoRevogar}>
            Revogar consentimento
          </button>
          <p className={ui.ajuda}>
            Revogado, o médico não anota dados novos até haver novo aceite. Para aceitar o termo de novo, use
            &quot;Esqueci minha senha&quot; e defina uma nova senha.
          </p>
        </>
      ) : (
        <p className={ui.ajuda}>
          Para aceitar o termo de novo, use &quot;Esqueci minha senha&quot; e defina uma nova senha.
        </p>
      )}
      {erro && <Alerta tipo="erro">{erro}</Alerta>}
    </div>
  )
}

/** Próximas consultas do paciente, com data, distância e observação. */
function ListaAgendamentos({ agendamentos, vazio, naGaveta = true }) {
  const agora = useAgora()
  if (agendamentos.length === 0) {
    return naGaveta ? (
      <VazioGaveta icone={<CalendarDays size={18} aria-hidden="true" />}>{vazio}</VazioGaveta>
    ) : (
      <EstadoVazio icone={CalendarDays} titulo={vazio} />
    )
  }
  return (
    <ul className={naGaveta ? estilos.listaGaveta : ui.lista}>
      {agendamentos.map((agendamento, indice) => (
        <li
          key={agendamento.id}
          className={naGaveta ? estilos.itemGaveta : ui.itemListaConsulta}
          style={naGaveta ? atrasoEntrada(indice) : undefined}
        >
          <div className={ui.cabecalhoItem}>
            <strong className={cn('tabular-nums', naGaveta ? 'text-menu-texto-forte' : 'text-texto')}>
              {formatarDataHora(agendamento.data_hora)}
            </strong>
            <Etiqueta variante="info">{formatarPrazoRelativo(agendamento.data_hora, agora)}</Etiqueta>
          </div>
          {agendamento.observacao && <div className={naGaveta ? estilos.metaGaveta : estilos.meta}><span>{agendamento.observacao}</span></div>}
        </li>
      ))}
    </ul>
  )
}

function PainelParceiro() {
  const { dados, erro, carregando } = useAtualizacaoPeriodica(() => obterPagina('/follow-ups', { pagina: 1 }))
  const acompanhamentos = dados?.itens

  return (
    <Secao id="pacientes-parceiro" titulo="Pacientes atribuídos" quantidade={acompanhamentos?.length ?? 0}>
      <ErroCarregamento erro={erro} />
      {carregando && !acompanhamentos && <EsqueletoLista avatar itens={2} texto="Carregando pacientes…" />}
      {acompanhamentos?.length === 0 && (
        <EstadoVazio icone={Users} titulo="Nenhum paciente atribuído">
          Quando um médico atribuir você a um tratamento, o paciente aparece aqui.
        </EstadoVazio>
      )}
      {acompanhamentos?.length > 0 && (
        <ul className={cn(ui.lista, 'animate-entrar')}>
          {acompanhamentos.map((acompanhamento) => (
            <li key={acompanhamento.id} className={ui.itemLista}>
              <div className={ui.linhaComAcoes}>
                <div className={ui.pessoa}>
                  <Avatar nome={acompanhamento.paciente.nome} />
                  <div>
                    <div className={ui.pessoaNome}>
                      <Link to={`/acompanhamentos/${acompanhamento.id}`} className={estilos.linkItem}>
                        {acompanhamento.paciente.nome}
                      </Link>
                      <Etiqueta>{ROTULOS_PASSO[acompanhamento.passo_atual]}</Etiqueta>
                    </div>
                    <span className={ui.ajuda}>{acompanhamento.titulo}</span>
                  </div>
                </div>
                <div className={ui.acoes}>
                  <Link
                    to={linkAcompanhamento(acompanhamento.id, 'anamnese')}
                    className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                  >
                    Ver anamnese
                  </Link>
                  <Link
                    to={linkAcompanhamento(acompanhamento.id, 'documentos')}
                    className={cn(ui.botao, ui.botaoPequeno)}
                  >
                    Meus envios
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Secao>
  )
}
