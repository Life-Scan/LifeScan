import { X } from 'lucide-react'

import { cn } from '@/lib/utils'
import { estilos } from './ui'

/**
 * Faixa do topo de toda janela (Modal, ModalAgendaDia e Confirmacao): diz o que é a janela, com ícone e
 * título sobre o verde da marca (DESIGN.md, item 8). Ao abrir, a linha de batimento se desenha uma vez e
 * o ícone surge (index.css, .janela-batimento e .janela-icone).
 *
 * - perigo: faixa vermelha, para confirmações que apagam ou cancelam algo.
 * - detalhe: o que vem embaixo do título (descrição, data, resumo).
 * - children: controles à direita do título (ex.: trocar de dia na agenda).
 * - aoFechar: sem ele, a faixa não tem o X (a confirmação responde pelos botões).
 */
export default function CabecalhoModal({ icone, titulo, idTitulo, refTitulo, perigo = false, detalhe, aoFechar, children }) {
  const Icone = icone
  return (
    <header className={perigo ? estilos.janelaFaixaPerigo : estilos.janelaFaixa}>
      <svg className={estilos.janelaBatimento} viewBox="0 0 820 28" preserveAspectRatio="xMaxYMax slice" fill="none" aria-hidden="true">
        <path
          d="M0 18H676L684 12L694 25L706 2L716 22L721 18H820"
          pathLength="100"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <span className={estilos.janelaIcone} aria-hidden="true">
        <Icone size={20} />
      </span>
      <div className="min-w-0 flex-1 self-center">
        {/* tabIndex -1: a agenda do dia leva o foco para o título ao abrir */}
        <h2 id={idTitulo} ref={refTitulo} tabIndex={refTitulo ? -1 : undefined} className={estilos.janelaTitulo}>
          {titulo}
        </h2>
        {detalhe}
      </div>
      {children}
      {aoFechar && (
        <button type="button" className={cn(estilos.janelaBotaoIcone, 'border-transparent')} onClick={aoFechar} aria-label="Fechar janela">
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </header>
  )
}
