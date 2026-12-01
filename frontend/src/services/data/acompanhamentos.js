/** Acompanhamentos: o próprio acompanhamento, a ficha do paciente (anamnese), os parceiros e a linha do tempo. */
import { api, dados } from '../api/cliente'

export const listarAcompanhamentos = () => dados(api.get('/follow-ups'))
export const obterAcompanhamento = (id) => dados(api.get(`/follow-ups/${id}`))
export const obterResumoAcompanhamento = (id) => dados(api.get(`/follow-ups/${id}/summary`))
export const criarAcompanhamento = (acompanhamento) => dados(api.post('/follow-ups', acompanhamento))
export const editarAcompanhamento = (id, alteracoes) => dados(api.patch(`/follow-ups/${id}`, alteracoes))
export const alterarPasso = (id, passo) => dados(api.patch(`/follow-ups/${id}/step`, { passo_atual: passo }))
export const listarEtapas = (id) => dados(api.get(`/follow-ups/${id}/steps`))
export const adicionarEtapa = (id, titulo) => dados(api.post(`/follow-ups/${id}/steps`, { titulo }))
export const editarEtapa = (id, etapaId, alteracoes) => dados(api.patch(`/follow-ups/${id}/steps/${etapaId}`, alteracoes))
export const excluirEtapa = (id, etapaId) => dados(api.delete(`/follow-ups/${id}/steps/${etapaId}`))
export const alterarStatusAcompanhamento = (id, status) => dados(api.patch(`/follow-ups/${id}/status`, { status }))
export const excluirAcompanhamento = (id) => api.delete(`/follow-ups/${id}`).then((resposta) => ({
  ...resposta.data,
  limpezaPendente: resposta.status === 202,
}))

// Ficha do paciente e parceiros da acompanhamento
export const obterAnamnese = (acompanhamentoId) => dados(api.get(`/follow-ups/${acompanhamentoId}/anamnesis`))
export const salvarAnamnese = (acompanhamentoId, anamnese) => dados(api.put(`/follow-ups/${acompanhamentoId}/anamnesis`, anamnese))
export const corrigirDadosBasicosAnamnese = (acompanhamentoId, dadosBasicos) =>
  dados(api.patch(`/follow-ups/${acompanhamentoId}/anamnesis/dados-basicos`, dadosBasicos))
export const acessosAnamnese = (acompanhamentoId) => dados(api.get(`/follow-ups/${acompanhamentoId}/anamnesis/acessos`))
export const exportarAnamnese = (acompanhamentoId) =>
  api.get(`/follow-ups/${acompanhamentoId}/anamnesis/portabilidade`, { responseType: 'blob' }).then((r) => r.data)
export const listarParceirosDoAcompanhamento = (acompanhamentoId) => dados(api.get(`/follow-ups/${acompanhamentoId}/partners`))
export const atribuirParceiro = (acompanhamentoId, parceiroId) =>
  dados(api.post(`/follow-ups/${acompanhamentoId}/partners`, { parceiro_id: parceiroId }))
export const removerParceiro = (acompanhamentoId, parceiroId) =>
  dados(api.delete(`/follow-ups/${acompanhamentoId}/partners/${parceiroId}`))

// Linha do tempo
export const obterLinhaDoTempo = (acompanhamentoId, tipos) =>
  dados(api.get(`/follow-ups/${acompanhamentoId}/timeline`, { params: tipos?.length ? { tipos: tipos.join(',') } : {} }))
