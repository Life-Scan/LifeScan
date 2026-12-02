/** Seletor customizado de data e hora (Popover Radix) com grade de calendário e colunas de hora/minuto. */
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTOS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

const pad2 = (n) => String(n).padStart(2, '0')

function agoraLocal() {
  const d = new Date()
  return {
    ano: d.getFullYear(),
    mes: d.getMonth(),
    dia: d.getDate(),
    dataIso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    hora: pad2(d.getHours()),
    minuto: pad2(d.getMinutes()),
  }
}

function parseDataIso(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!match) return null
  return { ano: Number(match[1]), mes: Number(match[2]) - 1, dia: Number(match[3]) }
}

function montarGradeMes(ano, mes) {
  const primeiroDia = new Date(ano, mes, 1).getDay()
  return Array.from({ length: 42 }, (_, idx) => {
    const d = new Date(ano, mes, 1 - primeiroDia + idx)
    return {
      ano: d.getFullYear(),
      mes: d.getMonth(),
      dia: d.getDate(),
      doMes: d.getMonth() === mes,
      iso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    }
  })
}

function limitarDataHora(iso, min, max) {
  let resultado = iso
  if (min && resultado < min.slice(0, 16)) resultado = min.slice(0, 16)
  if (max && resultado > max.slice(0, 16)) resultado = max.slice(0, 16)
  return resultado
}

function mesInicialPara(valorIso, min, max) {
  const atual = parseDataIso(valorIso)
  if (atual) return { ano: atual.ano, mes: atual.mes }
  const hoje = agoraLocal()
  const minData = min ? min.slice(0, 10) : ''
  const maxData = max ? max.slice(0, 10) : ''
  if (minData && hoje.dataIso < minData) {
    const p = parseDataIso(minData)
    if (p) return { ano: p.ano, mes: p.mes }
  }
  if (maxData && hoje.dataIso > maxData) {
    const p = parseDataIso(maxData)
    if (p) return { ano: p.ano, mes: p.mes }
  }
  return { ano: hoje.ano, mes: hoje.mes }
}

export default function SeletorCalendario({
  aberto,
  aoMudarAberto,
  valorIso,
  min,
  max,
  comHora,
  aoSelecionar,
  gatilho,
  portalContainer,
}) {
  const [mesVisivel, setMesVisivel] = useState(() => mesInicialPara(valorIso, min, max))
  const listaHorasRef = useRef(null)
  const listaMinutosRef = useRef(null)

  const hoje = agoraLocal()
  const minData = min ? min.slice(0, 10) : ''
  const maxData = max ? max.slice(0, 10) : ''
  const minHora = min && min.includes('T') ? min.slice(11, 13) : ''
  const minMin = min && min.includes('T') ? min.slice(14, 16) : ''
  const maxHora = max && max.includes('T') ? max.slice(11, 13) : ''
  const maxMin = max && max.includes('T') ? max.slice(14, 16) : ''

  const dataSelecionada = valorIso ? valorIso.slice(0, 10) : ''
  const horaSelecionada = valorIso && valorIso.includes('T') ? valorIso.slice(11, 13) : ''
  const minutoSelecionado = valorIso && valorIso.includes('T') ? valorIso.slice(14, 16) : ''

  useEffect(() => {
    if (!aberto || !comHora) return
    const frame = requestAnimationFrame(() => {
      listaHorasRef.current?.querySelector('[data-ativo="true"]')?.scrollIntoView({ block: 'center' })
      listaMinutosRef.current?.querySelector('[data-ativo="true"]')?.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [aberto, comHora])

  function abrirOuFechar(proximo) {
    if (proximo) setMesVisivel(mesInicialPara(valorIso, min, max))
    aoMudarAberto(proximo)
  }

  function trocarMes(delta) {
    setMesVisivel(({ ano, mes }) => {
      const d = new Date(ano, mes + delta, 1)
      return { ano: d.getFullYear(), mes: d.getMonth() }
    })
  }

  function dataBaseParaHora() {
    if (dataSelecionada) return dataSelecionada
    if (minData && hoje.dataIso < minData) return minData
    if (maxData && hoje.dataIso > maxData) return maxData
    return hoje.dataIso
  }

  function escolherDia(diaIso) {
    if (!comHora) {
      aoSelecionar(diaIso)
      aoMudarAberto(false)
      return
    }
    const hh = horaSelecionada || hoje.hora
    const mm = minutoSelecionado || hoje.minuto
    aoSelecionar(limitarDataHora(`${diaIso}T${hh}:${mm}`, min, max))
  }

  function escolherHora(hh) {
    const base = dataBaseParaHora()
    const mm = minutoSelecionado || hoje.minuto
    aoSelecionar(limitarDataHora(`${base}T${hh}:${mm}`, min, max))
  }

  function escolherMinuto(mm) {
    const base = dataBaseParaHora()
    const hh = horaSelecionada || hoje.hora
    aoSelecionar(limitarDataHora(`${base}T${hh}:${mm}`, min, max))
  }

  function escolherHoje() {
    if (!comHora) {
      aoSelecionar(hoje.dataIso)
      aoMudarAberto(false)
      return
    }
    const novo = limitarDataHora(`${hoje.dataIso}T${hoje.hora}:${hoje.minuto}`, min, max)
    aoSelecionar(novo)
    setMesVisivel({ ano: hoje.ano, mes: hoje.mes })
  }

  const hojeDesabilitado = Boolean((minData && hoje.dataIso < minData) || (maxData && hoje.dataIso > maxData))
  const celulas = montarGradeMes(mesVisivel.ano, mesVisivel.mes)
  const dataRefHora = dataBaseParaHora()
  const horaRefMin = horaSelecionada || hoje.hora

  const horaDesabilitada = (hh) =>
    Boolean((minData && dataRefHora === minData && minHora && hh < minHora) || (maxData && dataRefHora === maxData && maxHora && hh > maxHora))

  const minutoDesabilitado = (mm) =>
    Boolean(
      (minData && dataRefHora === minData && minHora && horaRefMin === minHora && minMin && mm < minMin) ||
        (maxData && dataRefHora === maxData && maxHora && horaRefMin === maxHora && maxMin && mm > maxMin),
    )

  return (
    <Popover.Root open={aberto} onOpenChange={abrirOuFechar}>
      <Popover.Trigger asChild>{gatilho}</Popover.Trigger>
      <Popover.Portal container={portalContainer}>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            'z-50 overflow-hidden rounded-raio border border-borda-forte bg-superficie text-texto shadow-sombra-elevada',
            'origin-[var(--radix-popover-content-transform-origin)]',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.96] data-[state=open]:duration-150',
            'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.96] data-[state=closed]:duration-100',
            'ease-saida motion-reduce:data-[state=open]:zoom-in-100 motion-reduce:data-[state=closed]:zoom-out-100',
          )}
        >
          <div className="flex flex-col sm:flex-row">
            {/* Calendário mensal */}
            <div className="w-[17.5rem] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[0.9rem] font-semibold text-texto">
                  {MESES[mesVisivel.mes]} {mesVisivel.ano}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => trocarMes(-1)}
                    aria-label="Mês anterior"
                    className="inline-grid size-7 cursor-pointer place-items-center rounded-[6px] border-0 bg-transparent p-0 text-texto-suave transition-colors hover:bg-primaria-clara hover:text-primaria-escura"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => trocarMes(1)}
                    aria-label="Próximo mês"
                    className="inline-grid size-7 cursor-pointer place-items-center rounded-[6px] border-0 bg-transparent p-0 text-texto-suave transition-colors hover:bg-primaria-clara hover:text-primaria-escura"
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center text-[0.72rem] font-semibold text-texto-suave">
                {DIAS_SEMANA.map((dia, i) => (
                  <span key={i} className="py-1">
                    {dia}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-0.5">
                {celulas.map((celula) => {
                  const selecionado = celula.iso === dataSelecionada
                  const ehHoje = celula.iso === hoje.dataIso
                  const foraLimites = Boolean((minData && celula.iso < minData) || (maxData && celula.iso > maxData))
                  return (
                    <button
                      key={celula.iso}
                      type="button"
                      disabled={foraLimites}
                      onClick={() => escolherDia(celula.iso)}
                      aria-label={celula.iso}
                      aria-pressed={selecionado}
                      className={cn(
                        'inline-grid h-8 w-full cursor-pointer place-items-center rounded-[6px] border-0 bg-transparent p-0 text-[0.82rem] font-[inherit] transition-colors',
                        celula.doMes ? 'text-texto' : 'text-texto-apagado',
                        !selecionado && !foraLimites && 'hover:bg-primaria-clara hover:text-primaria-escura',
                        ehHoje && !selecionado && 'ring-1 ring-inset ring-primaria/60 font-semibold text-primaria-escura',
                        selecionado && 'bg-primaria font-semibold text-white',
                        foraLimites && 'cursor-not-allowed opacity-35',
                      )}
                    >
                      {celula.dia}
                    </button>
                  )
                })}
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-borda pt-2">
                <button
                  type="button"
                  onClick={() => {
                    aoSelecionar('')
                    aoMudarAberto(false)
                  }}
                  className="cursor-pointer rounded-[6px] border-0 bg-transparent px-2 py-1 text-[0.78rem] font-medium text-texto-suave transition-colors hover:bg-superficie-suave hover:text-texto"
                >
                  Limpar
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={hojeDesabilitado}
                    onClick={escolherHoje}
                    className="cursor-pointer rounded-[6px] border-0 bg-transparent px-2 py-1 text-[0.78rem] font-medium text-primaria-escura transition-colors hover:bg-primaria-clara disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Hoje
                  </button>
                  {comHora && (
                    <button
                      type="button"
                      onClick={() => aoMudarAberto(false)}
                      className="cursor-pointer rounded-[6px] border-0 bg-primaria px-2.5 py-1 text-[0.78rem] font-semibold text-white transition-colors hover:bg-primaria-escura"
                    >
                      OK
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Colunas de hora e minuto */}
            {comHora && (
              <div className="flex flex-col border-t border-borda bg-superficie-suave/50 sm:border-t-0 sm:border-l">
                <div className="flex items-center justify-center gap-1.5 border-b border-borda px-3 py-2 text-[0.78rem] font-semibold text-texto-suave">
                  <Clock size={13} aria-hidden="true" />
                  <span>{horaSelecionada && minutoSelecionado ? `${horaSelecionada}:${minutoSelecionado}` : 'Hora'}</span>
                </div>
                <div className="flex h-[15.25rem] divide-x divide-borda">
                  <div ref={listaHorasRef} className="grid w-14 auto-rows-max gap-0.5 overflow-y-auto p-1.5" aria-label="Hora">
                    {HORAS.map((hh) => {
                      const ativo = hh === horaSelecionada
                      const desabilitado = horaDesabilitada(hh)
                      return (
                        <button
                          key={hh}
                          type="button"
                          disabled={desabilitado}
                          data-ativo={ativo || undefined}
                          onClick={() => escolherHora(hh)}
                          className={cn(
                            'cursor-pointer rounded-[6px] border-0 bg-transparent py-1 text-center text-[0.82rem] font-[inherit] tabular-nums transition-colors',
                            !ativo && !desabilitado && 'text-texto hover:bg-primaria-clara hover:text-primaria-escura',
                            ativo && 'bg-primaria font-semibold text-white',
                            desabilitado && 'cursor-not-allowed opacity-35',
                          )}
                        >
                          {hh}
                        </button>
                      )
                    })}
                  </div>
                  <div ref={listaMinutosRef} className="grid w-14 auto-rows-max gap-0.5 overflow-y-auto p-1.5" aria-label="Minuto">
                    {MINUTOS.map((mm) => {
                      const ativo = mm === minutoSelecionado
                      const desabilitado = minutoDesabilitado(mm)
                      return (
                        <button
                          key={mm}
                          type="button"
                          disabled={desabilitado}
                          data-ativo={ativo || undefined}
                          onClick={() => escolherMinuto(mm)}
                          className={cn(
                            'cursor-pointer rounded-[6px] border-0 bg-transparent py-1 text-center text-[0.82rem] font-[inherit] tabular-nums transition-colors',
                            !ativo && !desabilitado && 'text-texto hover:bg-primaria-clara hover:text-primaria-escura',
                            ativo && 'bg-primaria font-semibold text-white',
                            desabilitado && 'cursor-not-allowed opacity-35',
                          )}
                        >
                          {mm}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
