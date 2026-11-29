import { useEffect, useLayoutEffect, useRef } from 'react'

import { cn } from '@/lib/utils'
import { CURVA_SAIDA, movimentoReduzido } from '../utils/movimento'

const ENTRAR = { duration: 240, easing: CURVA_SAIDA }
const MOVER = { duration: 260, easing: CURVA_SAIDA }
const SAIR = { duration: 180, easing: CURVA_SAIDA }

/** Posição de cada item em relação à lista. offsetTop não vê transform: mede o lugar final, mesmo animando. */
function medir(lista) {
  const topos = new Map()
  for (const item of lista.children) {
    if (item.dataset.saindo === undefined) topos.set(item, item.offsetTop)
  }
  return topos
}

/** Cópia do item que saiu, por cima da lista, sumindo no lugar em que ele estava. */
function despedir(lista, item, topo) {
  const copia = item.cloneNode(true)
  copia.dataset.saindo = ''
  copia.inert = true
  copia.setAttribute('aria-hidden', 'true')
  Object.assign(copia.style, { position: 'absolute', top: `${topo}px`, left: 0, right: 0, pointerEvents: 'none' })
  lista.append(copia)
  const saida = copia.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.98)' }], SAIR)
  saida.onfinish = () => copia.remove()
  saida.oncancel = () => copia.remove()
}

/**
 * <ul> cujos itens não surgem nem somem de repente: quando a lista é atualizada, o item novo entra com fade, o
 * que saiu some no lugar e os demais deslizam até a nova posição. A primeira renderização não anima (a página já
 * entra animada). Os itens precisam de key estável. Uso: <ListaSuave className={ui.lista}>…</ListaSuave>
 */
export default function ListaSuave({ className, children, ...props }) {
  const lista = useRef(null)
  const topos = useRef(null)

  // Sem dependências de propósito: a cada render compara onde cada item estava com onde ficou
  useLayoutEffect(() => {
    const antes = topos.current
    const depois = medir(lista.current)
    topos.current = depois
    if (!antes || movimentoReduzido()) return

    for (const [item, topo] of depois) {
      const topoAntes = antes.get(item)
      if (topoAntes === undefined) {
        item.animate([{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'none' }], ENTRAR)
      } else if (topoAntes !== topo) {
        item.animate([{ transform: `translateY(${topoAntes - topo}px)` }, { transform: 'none' }], MOVER)
      }
    }
    for (const [item, topo] of antes) {
      if (!depois.has(item)) despedir(lista.current, item, topo)
    }
  })

  // Altura mudou fora de um render da lista (aviso dentro de um item, largura da tela): guarda o lugar novo,
  // para a próxima atualização não animar uma diferença que já está na tela
  useEffect(() => {
    const elemento = lista.current
    const observador = new ResizeObserver(() => {
      topos.current = medir(elemento)
    })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  return (
    <ul ref={lista} className={cn('relative', className)} {...props}>
      {children}
    </ul>
  )
}
