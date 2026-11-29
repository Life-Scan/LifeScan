import { createContext, useContext, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'

import { movimentoReduzido } from '../utils/movimento'

const CHAVE_STORAGE = 'lifescan-tema'
const TemaContext = createContext(null)

function temaInicial() {
  if (typeof window === 'undefined') return 'claro'
  const salvo = window.localStorage.getItem(CHAVE_STORAGE)
  if (salvo === 'claro' || salvo === 'escuro') return salvo
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'
}

export function TemaProvider({ children }) {
  const [tema, setTema] = useState(temaInicial)

  useEffect(() => {
    const escuro = tema === 'escuro'
    document.documentElement.classList.toggle('dark', escuro)
    window.localStorage.setItem(CHAVE_STORAGE, tema)
  }, [tema])

  // A tela inteira passa de um tema ao outro com fade (View Transition). Onde não há suporte, troca na hora.
  function alternarTema() {
    const proximo = tema === 'escuro' ? 'claro' : 'escuro'
    const trocar = () => {
      document.documentElement.classList.toggle('dark', proximo === 'escuro')
      setTema(proximo)
    }
    if (!document.startViewTransition || movimentoReduzido()) trocar()
    else document.startViewTransition(() => flushSync(trocar))
  }

  return (
    <TemaContext.Provider value={{ tema, ehEscuro: tema === 'escuro', alternarTema }}>
      {children}
    </TemaContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTema() {
  const contexto = useContext(TemaContext)
  if (!contexto) throw new Error('useTema deve ser usado dentro de TemaProvider')
  return contexto
}
