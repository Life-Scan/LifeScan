/** Campos de formulário com máscaras automáticas e validação consistente. */
import { CalendarDays } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

import SeletorCalendario from './SeletorCalendario'
import {
  dataBrParaIso,
  dataHoraBrParaIso,
  dataHoraIsoParaBr,
  dataIsoParaBr,
  mascaraData,
  mascaraDataHora,
  mascaraEmail,
  mascaraTelefone,
} from '../utils/mascaras'

function validarLimites(iso, min, max, formatarLimite) {
  if (!iso) return ''
  if (min && iso < min) return `Informe uma data a partir de ${formatarLimite(min)}.`
  if (max && iso > max) return `Informe uma data até ${formatarLimite(max)}.`
  return ''
}

function CampoTemporal({
  value,
  onChange,
  min,
  max,
  mascara,
  isoParaBr,
  brParaIso,
  mensagemInvalida,
  placeholder,
  maxLength,
  comHora = false,
  className,
  ...props
}) {
  const entrada = useRef(null)
  const raiz = useRef(null)
  const [calendarioAberto, setCalendarioAberto] = useState(false)
  const [portalContainer, setPortalContainer] = useState(undefined)
  const valorAtual = value || ''
  const [rascunho, setRascunho] = useState(() => ({
    texto: isoParaBr(valorAtual),
    valorBase: valorAtual,
  }))

  const texto =
    rascunho.valorBase === valorAtual || (!valorAtual && !brParaIso(rascunho.texto))
      ? rascunho.texto
      : isoParaBr(valorAtual)

  useEffect(() => {
    if (!entrada.current) return
    if (!texto) {
      entrada.current.setCustomValidity('')
      return
    }
    const iso = brParaIso(texto)
    if (!iso) {
      entrada.current.setCustomValidity(mensagemInvalida)
      return
    }
    entrada.current.setCustomValidity(validarLimites(iso, min, max, isoParaBr))
  }, [texto, min, max, brParaIso, isoParaBr, mensagemInvalida])

  function aoAlterar(evento) {
    const mascarado = mascara(evento.target.value)
    if (!mascarado) {
      setRascunho({ texto: '', valorBase: '' })
      onChange('')
      return
    }
    const iso = brParaIso(mascarado) ?? ''
    setRascunho({ texto: mascarado, valorBase: iso })
    onChange(iso)
  }

  function aoSelecionarNoCalendario(iso) {
    if (!iso) {
      setRascunho({ texto: '', valorBase: '' })
      onChange('')
      return
    }
    setRascunho({ texto: isoParaBr(iso), valorBase: iso })
    onChange(iso)
  }

  function aoMudarAberto(proximo) {
    if (proximo) setPortalContainer(raiz.current?.closest('dialog') ?? undefined)
    setCalendarioAberto(proximo)
  }

  const gatilhoCalendario = (
    <button
      type="button"
      disabled={props.disabled}
      aria-label="Escolher no calendário"
      title="Escolher no calendário"
      className={cn(
        'absolute top-1/2 right-[0.3rem] inline-grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-[6px]',
        'border-0 bg-transparent p-0 text-texto-suave transition-colors duration-150 ease-saida',
        'hover:not-disabled:bg-primaria-clara hover:not-disabled:text-primaria-escura disabled:cursor-not-allowed disabled:opacity-50',
        calendarioAberto && 'bg-primaria-clara text-primaria-escura',
      )}
    >
      <CalendarDays size={17} aria-hidden="true" />
    </button>
  )

  return (
    // Digitar com a máscara continua valendo; o botão do fim abre o seletor customizado
    <div ref={raiz} className="relative">
      <input
        ref={entrada}
        type="text"
        inputMode="numeric"
        placeholder={placeholder}
        maxLength={maxLength}
        value={texto}
        onChange={aoAlterar}
        className={cn('pr-10', className)}
        {...props}
      />
      <SeletorCalendario
        aberto={calendarioAberto}
        aoMudarAberto={aoMudarAberto}
        valorIso={brParaIso(texto) || ''}
        min={min}
        max={max}
        comHora={comHora}
        aoSelecionar={aoSelecionarNoCalendario}
        gatilho={gatilhoCalendario}
        portalContainer={portalContainer}
      />
    </div>
  )
}

/** Campo de e-mail com sanitização automática (minúsculas e sem espaços). */
export function CampoEmail({ value, onChange, ...props }) {
  function aoAlterar(evento) {
    onChange(mascaraEmail(evento.target.value))
  }

  return (
    <input
      type="email"
      inputMode="email"
      autoCapitalize="none"
      spellCheck={false}
      value={value}
      onChange={aoAlterar}
      {...props}
    />
  )
}

/** Campo de telefone com máscara automática (XX) XXXXX-XXXX. */
export function CampoTelefone({ value, onChange, ...props }) {
  function aoAlterar(evento) {
    onChange(mascaraTelefone(evento.target.value))
  }

  return (
    <input
      type="tel"
      inputMode="tel"
      placeholder="(11) 99999-9999"
      maxLength={15}
      value={value}
      onChange={aoAlterar}
      {...props}
    />
  )
}

/** Campo de data (DD/MM/AAAA) que lê e emite string ISO sem hora ("YYYY-MM-DD"). */
export function CampoData(props) {
  return (
    <CampoTemporal
      mascara={mascaraData}
      isoParaBr={dataIsoParaBr}
      brParaIso={dataBrParaIso}
      mensagemInvalida="Informe uma data válida no formato DD/MM/AAAA."
      placeholder="DD/MM/AAAA"
      maxLength={10}
      comHora={false}
      {...props}
    />
  )
}

/** Campo de data e hora (DD/MM/AAAA HH:MM) que lê e emite "YYYY-MM-DDTHH:MM". */
export function CampoDataHora(props) {
  return (
    <CampoTemporal
      mascara={mascaraDataHora}
      isoParaBr={dataHoraIsoParaBr}
      brParaIso={dataHoraBrParaIso}
      mensagemInvalida="Informe data e hora válidas no formato DD/MM/AAAA HH:MM."
      placeholder="DD/MM/AAAA HH:MM"
      maxLength={16}
      comHora
      {...props}
    />
  )
}
