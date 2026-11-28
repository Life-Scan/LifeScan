import { createContext, useContext, useEffect, useState } from 'react'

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

  function alternarTema() {
    setTema((atual) => (atual === 'escuro' ? 'claro' : 'escuro'))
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
