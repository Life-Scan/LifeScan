import { useEffect } from 'react'

import { CURVA_JANELA, movimentoReduzido } from '../utils/movimento'

// Abaixo disso a mudança é direta: um aviso que já se abre aos poucos, o arrastar de um textarea
const DIFERENCA_MINIMA = 20

/**
 * A janela (<dialog>) muda de altura aos poucos quando o conteúdo muda: outro dia na agenda, formulário que
 * terminou de carregar, campo que apareceu. Sem isso, por estar centralizada, ela salta para cima e para baixo.
 *
 * Os dois parâmetros são refs: a janela e o elemento com a altura natural do conteúdo (dentro do corpo que rola).
 */
export function useAlturaSuave(janelaRef, conteudoRef) {
  useEffect(() => {
    const janela = janelaRef.current
    const conteudo = conteudoRef.current
    if (!janela || !conteudo) return undefined

    let natural = 0
    let animacao = null

    const observador = new ResizeObserver(() => {
      if (!janela.open) {
        natural = 0
        return
      }
      // Se já está mudando, parte da altura que está na tela
      const anterior = animacao ? janela.offsetHeight : natural
      animacao?.cancel()
      animacao = null
      natural = janela.offsetHeight
      if (!anterior || Math.abs(natural - anterior) < DIFERENCA_MINIMA || movimentoReduzido()) return

      const atual = janela.animate(
        { height: [`${anterior}px`, `${natural}px`] },
        { duration: 280, easing: CURVA_JANELA },
      )
      animacao = atual
      // Sem a barra de rolagem piscando no corpo enquanto a altura muda (index.css)
      janela.dataset.ajustando = ''
      const terminar = () => {
        if (animacao && animacao !== atual) return
        animacao = null
        delete janela.dataset.ajustando
      }
      atual.onfinish = terminar
      atual.oncancel = terminar
    })
    observador.observe(conteudo)
    return () => {
      observador.disconnect()
      animacao?.cancel()
    }
  }, [janelaRef, conteudoRef])
}
