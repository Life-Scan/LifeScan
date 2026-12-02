/** Assistente do médico (IA). A resposta pode demorar: a IA consulta a agenda antes de responder. */
import { api, dados, obterPagina } from '../api/cliente'

const TEMPO_LIMITE_MS = 120_000

export const enviarMensagemAssistente = (corpo) =>
  dados(api.post('/assistant/messages', corpo, { timeout: TEMPO_LIMITE_MS }))

export const responderAcaoAssistente = (corpo) =>
  dados(api.post('/assistant/actions', corpo, { timeout: TEMPO_LIMITE_MS }))

/** Pacientes para o @ do chat (o nome fica na tela; para a IA vai só o ID). */
export const buscarPacientesParaMencao = (busca) => obterPagina('/users', { tipo: 'paciente', busca, tamanho: 8 })
