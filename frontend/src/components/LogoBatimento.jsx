import { cn } from '@/lib/utils'

/**
 * Símbolo do LifeScan animado: só o traço do batimento (o do favicon, sem a caixa), com brilho e um
 * pulso que percorre a linha (index.css, .logo-batimento). Feito para fundo verde-escuro.
 * Usado no menu (Layout) e no painel das telas de acesso (TelaAcesso). Decorativo: o nome vem ao lado.
 */
export default function LogoBatimento({ width = 52, height = 36, className }) {
  return (
    <svg
      viewBox="3 7 26 18"
      width={width}
      height={height}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('logo-batimento overflow-visible', className)}
      aria-hidden="true"
    >
      <path d="M5 17h5l3-7 5 13 3-6h6" pathLength="100" stroke="var(--cor-menu-destaque)" strokeOpacity="0.45" strokeWidth="2.4" />
      <path d="M5 17h5l3-7 5 13 3-6h6" pathLength="100" stroke="#fff" strokeWidth="2.6" className="logo-batimento-pulso" />
    </svg>
  )
}
