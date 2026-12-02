/** Seletor customizado de data e hora (Popover Radix) com calendário e controle de horário. */
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'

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
const MINUTOS_RAPIDOS = ['00', '15', '30', '45']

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

function ControleNumerico({ label, valor, maximo, onAlterar, onPasso }) {
  const [rascunho, setRascunho] = useState(null)
  const exibido = rascunho !== null ? rascunho : valor || '--'

  function confirmarRascunho() {
    if (rascunho === null) return
    const digitos = rascunho.replace(/\D/g, '')
    setRascunho(null)
    if (!digitos) return
    const num = Math.min(maximo, Math.max(0, Number(digitos)))
    onAlterar(pad2(num))
  }

  return (
    <div className="grid justify-items-center gap-0.5">
      <button
        type="button"
        onClick={() => {
          setRascunho(null)
          onPasso(1)
        }}
        aria-label={`Aumentar ${label}`}
        className="inline-grid h-5 w-11 cursor-pointer place-items-center rounded-[5px] border-0 bg-transparent p-0 text-texto-suave transition-colors hover:bg-primaria-clara hover:text-primaria-escura"
      >
        <ChevronUp size={15} aria-hidden="true" />
      </button>
      <input
        data-slot="time-segment"
        type="text"
        inputMode="numeric"
        maxLength={2}
        aria-label={label}
        value={exibido}
        onFocus={(e) => {
          setRascunho(valor || '')
          requestAnimationFrame(() => e.target.select())
        }}
        onBlur={confirmarRascunho}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setRascunho(null)
            onPasso(1)
          } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setRascunho(null)
            onPasso(-1)
          }
        }}
        onChange={(e) => {
          const digitos = e.target.value.replace(/\D/g, '').slice(0, 2)
          setRascunho(digitos)
          if (digitos.length === 2) {
            const num = Number(digitos)
            if (num <= maximo) {
              setRascunho(null)
              onAlterar(pad2(num))
            }
          }
        }}
        className="h-8 w-11 rounded-[6px] border border-borda-forte bg-superficie p-0 text-center text-[0.95rem] font-semibold text-texto tabular-nums transition-colors focus:border-primaria focus:shadow-[0_0_0_2px_var(--cor-primaria-anel)] focus:outline-none"
      />
      <button
        type="button"
        onClick={() => {
          setRascunho(null)
          onPasso(-1)
        }}
        aria-label={`Diminuir ${label}`}
        className="inline-grid h-5 w-11 cursor-pointer place-items-center rounded-[5px] border-0 bg-transparent p-0 text-texto-suave transition-colors hover:bg-primaria-clara hover:text-primaria-escura"
      >
        <ChevronDown size={15} aria-hidden="true" />
      </button>
    </div>
  )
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

  const hoje = agoraLocal()
  const minData = min ? min.slice(0, 10) : ''
  const maxData = max ? max.slice(0, 10) : ''

  const dataSelecionada = valorIso ? valorIso.slice(0, 10) : ''
  const horaSelecionada = valorIso && valorIso.includes('T') ? valorIso.slice(11, 13) : ''
  const minutoSelecionado = valorIso && valorIso.includes('T') ? valorIso.slice(14, 16) : ''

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

  function passoHora(delta) {
    const atual = Number(horaSelecionada || hoje.hora)
    const proxima = (atual + delta + 24) % 24
    escolherHora(pad2(proxima))
  }

  function passoMinuto(delta) {
    const atual = Number(minutoSelecionado || hoje.minuto)
    const proximo = (atual + delta + 60) % 60
    escolherMinuto(pad2(proximo))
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
          <div className="w-[18.5rem] p-3">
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

            {comHora && (
              <div className="mt-2.5 rounded-[8px] border border-borda bg-superficie-suave/70 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[0.8rem] font-semibold text-texto-suave">
                    <Clock size={14} aria-hidden="true" />
                    Horário
                  </span>
                  <div className="flex items-center gap-1.5">
                    <ControleNumerico
                      label="Hora"
                      valor={horaSelecionada}
                      maximo={23}
                      onAlterar={escolherHora}
                      onPasso={passoHora}
                    />
                    <span className="text-[1rem] font-bold text-texto-suave" aria-hidden="true">
                      :
                    </span>
                    <ControleNumerico
                      label="Minuto"
                      valor={minutoSelecionado}
                      maximo={59}
                      onAlterar={escolherMinuto}
                      onPasso={passoMinuto}
                    />
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-end gap-1 border-t border-borda/70 pt-2">
                  {MINUTOS_RAPIDOS.map((mm) => {
                    const ativo = minutoSelecionado === mm
                    return (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => escolherMinuto(mm)}
                        className={cn(
                          'cursor-pointer rounded-[5px] border-0 px-2 py-0.5 text-[0.74rem] font-medium tabular-nums transition-colors',
                          ativo
                            ? 'bg-primaria font-semibold text-white'
                            : 'bg-superficie text-texto-suave hover:bg-primaria-clara hover:text-primaria-escura',
                        )}
                      >
                        :{mm}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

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
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
