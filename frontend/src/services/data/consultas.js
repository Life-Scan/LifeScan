/** Consultas registradas pelo médico no acompanhamento. */
import { api, dados } from '../api/cliente'

export const listarConsultas = (acompanhamentoId) => dados(api.get(`/follow-ups/${acompanhamentoId}/consultations`))
export const registrarConsulta = (acompanhamentoId, consulta) =>
  dados(api.post(`/follow-ups/${acompanhamentoId}/consultations`, consulta))
export const editarConsulta = (acompanhamentoId, consultaId, consulta) =>
  dados(api.patch(`/follow-ups/${acompanhamentoId}/consultations/${consultaId}`, consulta))
export const excluirConsulta = (acompanhamentoId, consultaId) =>
  dados(api.delete(`/follow-ups/${acompanhamentoId}/consultations/${consultaId}`))
