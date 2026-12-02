/** Solicitações de um acompanhamento. */
import { api, dados } from '../api/cliente'

export const listarSolicitacoes = (acompanhamentoId, parametros) => dados(api.get(`/follow-ups/${acompanhamentoId}/requests`, { params: parametros }))
export const criarSolicitacao = (acompanhamentoId, solicitacao) =>
  dados(api.post(`/follow-ups/${acompanhamentoId}/requests`, solicitacao))
export const concluirSolicitacao = (id) => dados(api.patch(`/requests/${id}/complete`))
export const cancelarSolicitacao = (id) => dados(api.patch(`/requests/${id}/cancel`))
export const editarSolicitacao = (id, solicitacao) => dados(api.put(`/requests/${id}`, solicitacao))
export const excluirSolicitacao = (id) => dados(api.delete(`/requests/${id}`))
