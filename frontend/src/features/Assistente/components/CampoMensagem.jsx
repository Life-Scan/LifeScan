import { ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'
import { buscarPacientesParaMencao } from '@/services/data/assistente'
import { inserirMencao, trechoDeMencao } from '../utils/mencoes'

const ID_LISTA = 'assistente-pacientes'
const iniciais = (nome) =>
  nome.split(/\s+/).filter(Boolean).slice(0, 2).map((parte) => parte[0].toUpperCase()).join('')

/**
 * Campo do chat com Autocomplete de paciente no "@" (https://ui-patterns.com/patterns/Autocomplete):
 * setas escolhem, Enter ou Tab inserem, Esc fecha. Enter envia; Shift+Enter quebra a linha.
 */
export default function CampoMensagem({ campoRef, texto, aoMudarTexto, aoEscolherPaciente, aoEnviar, bloqueado, aviso }) {
  const [trecho, setTrecho] = useState(null)
  const [opcoes, setOpcoes] = useState([])
  const [ativa, setAtiva] = useState(0)
  const busca = trecho?.busca
  const listaAberta = trecho !== null && opcoes.length > 0

  // Busca com espera curta: não dispara uma requisição por tecla
  useEffect(() => {
    if (busca === undefined) return undefined
    let valido = true
    const espera = setTimeout(() => {
      buscarPacientesParaMencao(busca)
        .then((pagina) => {
          if (!valido) return
          setOpcoes(pagina.itens)
          setAtiva(0)
        })
        .catch(() => valido && setOpcoes([]))
    }, 200)
    return () => {
      valido = false
      clearTimeout(espera)
    }
  }, [busca])

  function acompanharCursor(campo) {
    setTrecho(trechoDeMencao(campo.value, campo.selectionStart))
  }

  function escolher(paciente) {
    const campo = campoRef.current
    const { texto: novo, cursor } = inserirMencao(texto, trecho, campo.selectionStart, paciente.nome)
    aoMudarTexto(novo)
    aoEscolherPaciente({ id: paciente.id, nome: paciente.nome })
    setTrecho(null)
    requestAnimationFrame(() => {
      campo.focus()
      campo.setSelectionRange(cursor, cursor)
    })
  }

  function aoTeclar(evento) {
    if (listaAberta) {
      if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
        evento.preventDefault()
        const passo = evento.key === 'ArrowDown' ? 1 : -1
        setAtiva((atual) => (atual + passo + opcoes.length) % opcoes.length)
        return
      }
      if (evento.key === 'Enter' || evento.key === 'Tab') {
        evento.preventDefault()
        escolher(opcoes[ativa])
        return
      }
      if (evento.key === 'Escape') {
        // Fecha só a lista, não o painel
        evento.preventDefault()
        evento.stopPropagation()
        setTrecho(null)
        return
      }
    }
    if (evento.key !== 'Enter' || evento.shiftKey || evento.ctrlKey || evento.metaKey || evento.altKey) return
    evento.preventDefault()
    // Teclado de composição (IME) usa Enter para confirmar o caractere, não para enviar
    if (evento.nativeEvent.isComposing || evento.keyCode === 229 || evento.repeat) return
    aoEnviar()
  }

  return (
    <form
      className="relative grid gap-2 border-t border-borda px-[0.9rem] pt-3 pb-[0.9rem]"
      onSubmit={(evento) => {
        evento.preventDefault()
        aoEnviar()
      }}
    >
      {listaAberta && (
        <ul
          id={ID_LISTA}
          role="listbox"
          aria-label="Pacientes"
          className="absolute right-[0.9rem] bottom-[calc(100%-0.4rem)] left-[0.9rem] z-10 m-0 grid list-none gap-[2px] rounded-raio border border-borda-forte bg-superficie p-[0.35rem] shadow-sombra-elevada animate-entrar"
        >
          {opcoes.map((paciente, indice) => (
            <li
              key={paciente.id}
              id={`${ID_LISTA}-${paciente.id}`}
              role="option"
              aria-selected={indice === ativa}
              // mousedown: escolhe antes de o campo perder o foco
              onMouseDown={(evento) => {
                evento.preventDefault()
                escolher(paciente)
              }}
              onMouseEnter={() => setAtiva(indice)}
              className={cn(
                'flex cursor-pointer items-center gap-[0.55rem] rounded-raio-pequeno px-2 py-[0.4rem] text-[0.88rem]',
                indice === ativa && 'bg-primaria-clara',
              )}
            >
              <span className="inline-grid size-[26px] shrink-0 place-items-center rounded-full border border-borda bg-superficie-suave text-[0.7rem] font-bold">
                {iniciais(paciente.nome)}
              </span>
              <span className="min-w-0 truncate font-semibold">{paciente.nome}</span>
              <small className="ml-auto truncate text-[0.75rem] text-texto-suave">{paciente.email}</small>
            </li>
          ))}
        </ul>
      )}

      <label htmlFor="assistente-campo" className="sr-only">
        Mensagem para o assistente
      </label>
      <div className="flex items-end gap-2 rounded-raio border border-borda-forte bg-superficie py-[0.4rem] pr-[0.4rem] pl-3 transition-[border-color,box-shadow] duration-150 focus-within:border-primaria focus-within:shadow-[0_0_0_3px_var(--cor-primaria-anel)]">
        <textarea
          id="assistente-campo"
          ref={campoRef}
          rows={1}
          value={texto}
          disabled={bloqueado}
          placeholder={bloqueado ? 'Confirme ou recuse a ação acima para continuar' : 'Peça algo ou digite @ para citar um paciente'}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listaAberta}
          aria-controls={listaAberta ? ID_LISTA : undefined}
          aria-activedescendant={listaAberta ? `${ID_LISTA}-${opcoes[ativa].id}` : undefined}
          onChange={(evento) => {
            aoMudarTexto(evento.target.value)
            acompanharCursor(evento.target)
          }}
          onSelect={(evento) => acompanharCursor(evento.target)}
          onBlur={() => setTrecho(null)}
          onKeyDown={aoTeclar}
          className="max-h-40 min-h-[1.5rem] flex-1 resize-none border-0 bg-transparent p-0 py-[0.3rem] text-[0.92rem] leading-[1.45] text-texto shadow-none outline-none [field-sizing:content] placeholder:text-texto-apagado focus:shadow-none disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={bloqueado || !texto.trim()}
          aria-label="Enviar"
          className="inline-grid size-9 shrink-0 cursor-pointer place-items-center rounded-raio-pequeno border-0 bg-primaria text-white transition-[background,opacity] duration-150 hover:not-disabled:bg-primaria-escura disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowUp size={17} aria-hidden="true" />
        </button>
      </div>
      {aviso}
    </form>
  )
}
