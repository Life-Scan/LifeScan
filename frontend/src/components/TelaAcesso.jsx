/**
 * Moldura das telas de acesso fora do layout (esqueci a senha, definir senha): marca, frase de
 * apoio e o cartão com o título. O login tem visual próprio e não usa esta moldura.
 */
import { Moon, Sun } from 'lucide-react'

import { useTema } from '../context/TemaContext'
import { estilos as ui } from './ui'

export default function TelaAcesso({ slogan, titulo, rodape, children }) {
  const { ehEscuro, alternarTema } = useTema()

  return (
    <div className="relative grid min-h-screen place-items-center bg-[linear-gradient(160deg,var(--cor-primaria-clara),var(--cor-fundo)_55%)] px-4 py-6">
      <button
        type="button"
        onClick={alternarTema}
        title={ehEscuro ? 'Tema claro' : 'Tema escuro'}
        aria-label={ehEscuro ? 'Ativar tema claro' : 'Ativar tema escuro'}
        aria-pressed={ehEscuro}
        className="absolute top-4 right-4 inline-grid size-9 cursor-pointer place-items-center rounded-raio-pequeno border border-borda bg-superficie text-texto-suave shadow-sombra transition-[background,color,border-color] duration-150 hover:border-borda-forte hover:text-texto"
      >
        {ehEscuro ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
      </button>
      <div className="w-full max-w-[420px]">
        <div className="mb-[0.4rem] flex items-center justify-center gap-[0.6rem] text-[1.6rem] font-bold">
          <img src="/favicon.svg" alt="" width="36" height="36" />
          LifeScan
        </div>
        <p className="mb-6 text-center text-texto-suave">{slogan}</p>

        <div className={ui.cartao}>
          <h1 className="mb-[1.1rem]">{titulo}</h1>
          {children}
          {rodape && <p className="mt-[1.1rem] text-center text-[0.92rem] text-texto-suave">{rodape}</p>}
        </div>
      </div>
    </div>
  )
}
