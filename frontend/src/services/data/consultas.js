/** Consultas registradas pelo médico no acompanhamento. */
import { api, dados } from '../api/cliente'

export const listarConsultas = (acompanhamentoId) => dados(api.get(`/follow-ups/${acompanhamentoId}/consultations`))
export const registrarConsulta = (acompanhamentoId, consulta) =>
  dados(api.post(`/follow-ups/${acompanhamentoId}/consultations`, consulta))
