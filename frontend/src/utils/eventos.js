/** Eventos entre partes da tela que não se conhecem (ex.: o assistente avisa a agenda que algo mudou). */

export const EVENTO_AGENDA_ALTERADA = 'lifescan:agenda-alterada'

export function avisarAgendaAlterada() {
  window.dispatchEvent(new Event(EVENTO_AGENDA_ALTERADA))
}
