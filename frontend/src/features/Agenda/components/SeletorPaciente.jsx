import { Check, ChevronDown, Search } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'

import { cn } from '@/lib/utils'

const iniciais = (nome) =>
  nome.split(/\s+/).filter(Boolean).slice(0, 2).map((parte) => parte[0].toUpperCase()).join('')

function Iniciais({ nome }) {
  return (
    <span className="inline-grid size-7 shrink-0 place-items-center rounded-full bg-primaria-clara text-[0.72rem] font-bold text-primaria-escura">
      {iniciais(nome)}
    </span>
  )
}

/**
 * Escolha do paciente com a busca dentro da lista (Autocomplete, https://ui-patterns.com/patterns/Autocomplete):
 * um campo só, em vez de "buscar" e "escolher" separados. Setas navegam, Enter escolhe, Esc fecha.
 *
 * Movimento: a lista abre a partir do campo (origem no gatilho), opacidade + escala 0.96 → 1 em 150ms com a
 * curva de saída do projeto, e fecha mais rápido (100ms). Ocasional, com propósito espacial (de onde veio).
 * Movimento reduzido: só o fade.
 */
export default function SeletorPaciente({ id, pacientes, escolhido, textoBusca, aoBuscar, aoEscolher }) {
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const itens = pacientes?.itens || []
  const idLista = `${id}-lista`

  function escolher(paciente) {
    aoEscolher(paciente)
    setAberto(false)
  }

  function aoTeclar(evento) {
    if (!itens.length) return
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault()
      const passo = evento.key === 'ArrowDown' ? 1 : -1
      setAtivo((atual) => (atual + passo + itens.length) % itens.length)
    } else if (evento.key === 'Enter') {
      evento.preventDefault()
      escolher(itens[Math.min(ativo, itens.length - 1)])
    }
  }

  return (
    <Popover.Root
      open={aberto}
      onOpenChange={(abrir) => {
        setAberto(abrir)
        if (abrir) setAtivo(Math.max(0, itens.findIndex((p) => p.id === escolhido?.id)))
      }}
    >
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={aberto}
          aria-controls={idLista}
          aria-haspopup="listbox"
          className={cn(
            'flex min-h-[2.6rem] w-full cursor-pointer items-center gap-[0.6rem] rounded-raio-pequeno border border-borda-forte bg-superficie',
            'px-3 py-[0.35rem] text-left text-[0.92rem] text-texto transition-[border-color,box-shadow] duration-150 ease-saida',
            'hover:border-texto-suave focus-visible:border-primaria focus-visible:shadow-[0_0_0_3px_var(--cor-primaria-anel)] focus-visible:outline-none',
            aberto && 'border-primaria shadow-[0_0_0_3px_var(--cor-primaria-anel)]',
          )}
        >
          {escolhido ? (
            <>
              <Iniciais nome={escolhido.nome} />
              <span className="grid min-w-0 leading-[1.25]">
                <span className="truncate font-semibold">{escolhido.nome}</span>
                {escolhido.email && <span className="truncate text-[0.78rem] text-texto-suave">{escolhido.email}</span>}
              </span>
            </>
          ) : (
            <span className="text-texto-apagado">Escolha o paciente</span>
          )}
          <ChevronDown
            size={17}
            aria-hidden="true"
            className={cn(
              'ml-auto shrink-0 text-texto-suave transition-transform duration-200 ease-saida motion-reduce:transition-none',
              aberto && 'rotate-180',
            )}
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          onOpenAutoFocus={(evento) => {
            // O foco vai para a busca, não para o primeiro item
            evento.preventDefault()
            document.getElementById(`${id}-busca`)?.focus()
          }}
          className={cn(
            'z-50 w-[var(--radix-popover-trigger-width)] min-w-[16rem] overflow-hidden rounded-raio border border-borda-forte bg-superficie',
            'text-texto shadow-sombra-elevada origin-[var(--radix-popover-content-transform-origin)]',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.96] data-[state=open]:duration-150',
            'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.96] data-[state=closed]:duration-100',
            'ease-saida motion-reduce:data-[state=open]:zoom-in-100 motion-reduce:data-[state=closed]:zoom-out-100',
          )}
        >
          <div className="flex items-center gap-2 border-b border-borda px-3">
            <Search size={16} aria-hidden="true" className="shrink-0 text-texto-suave" />
            <label htmlFor={`${id}-busca`} className="visualmente-oculto">Buscar paciente</label>
            <input
              id={`${id}-busca`}
              type="text"
              role="searchbox"
              placeholder="Buscar por nome ou email"
              value={textoBusca}
              onChange={(evento) => {
                aoBuscar(evento.target.value)
                setAtivo(0)
              }}
              onKeyDown={aoTeclar}
              aria-controls={idLista}
              aria-activedescendant={itens[ativo] ? `${idLista}-${itens[ativo].id}` : undefined}
              maxLength={255}
              className="h-11 flex-1 border-0 bg-transparent p-0 text-[0.9rem] shadow-none outline-none focus:shadow-none"
            />
          </div>

          <ul id={idLista} role="listbox" aria-label="Pacientes" className="m-0 grid max-h-[17rem] list-none gap-[2px] overflow-y-auto overscroll-contain p-[0.35rem]">
            {pacientes === null && <li className="px-3 py-2 text-[0.88rem] text-texto-suave">Carregando…</li>}
            {pacientes !== null && itens.length === 0 && (
              <li className="px-3 py-2 text-[0.88rem] text-texto-suave">Nenhum paciente encontrado</li>
            )}
            {itens.map((paciente, indice) => {
              const selecionado = paciente.id === escolhido?.id
              return (
                <li
                  key={paciente.id}
                  id={`${idLista}-${paciente.id}`}
                  role="option"
                  aria-selected={selecionado}
                  onMouseDown={(evento) => evento.preventDefault()}
                  onClick={() => escolher(paciente)}
                  onKeyDown={(evento) => evento.key === 'Enter' && escolher(paciente)}
                  onMouseMove={() => setAtivo(indice)}
                  className={cn(
                    'flex cursor-pointer items-center gap-[0.6rem] rounded-raio-pequeno px-2 py-[0.4rem] text-[0.9rem]',
                    'transition-colors duration-100 ease-saida',
                    indice === ativo && !selecionado && 'bg-superficie-suave',
                    selecionado && 'bg-primaria-clara text-primaria-escura dark:text-primaria',
                  )}
                >
                  <Iniciais nome={paciente.nome} />
                  <span className="grid min-w-0 leading-[1.25]">
                    <span className="truncate font-semibold">{paciente.nome}</span>
                    {paciente.email && <span className="truncate text-[0.78rem] text-texto-suave">{paciente.email}</span>}
                  </span>
                  {selecionado && <Check size={16} aria-hidden="true" className="ml-auto shrink-0" />}
                </li>
              )
            })}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
