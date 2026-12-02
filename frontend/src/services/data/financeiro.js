/** Financeiro do médico: tabela de preços, contas a receber, visão geral e relatórios. */
import { api, dados, obterPagina } from '../api/cliente'

export const obterVisao = (parametros = {}) => dados(api.get('/finance/overview', { params: parametros }))

export const obterRelatorio = (parametros = {}) => dados(api.get('/finance/reports', { params: parametros }))

export const listarRecebimentos = (parametros = {}) => obterPagina('/finance/receivables', parametros)

/** Todos os recebimentos, sem paginação (o endpoint devolve lista quando `pagina` não é enviado). */
export const listarTodosRecebimentos = (parametros = {}) =>
  dados(api.get('/finance/receivables', { params: parametros }))

export const criarRecebimento = (recebimento) => dados(api.post('/finance/receivables', recebimento))

export const atualizarRecebimento = (id, alteracoes) =>
  dados(api.patch(`/finance/receivables/${id}`, alteracoes))

export const registrarPagamento = (id, pagamento) =>
  dados(api.post(`/finance/receivables/${id}/payment`, pagamento))

export const cancelarRecebimento = (id, motivo) =>
  dados(api.post(`/finance/receivables/${id}/cancellation`, motivo ? { motivo } : undefined))

export const listarProcedimentos = (parametros = {}) =>
  dados(api.get('/finance/procedures', { params: parametros }))

export const criarProcedimento = (procedimento) =>
  dados(api.post('/finance/procedures', procedimento))

export const atualizarProcedimento = (id, alteracoes) =>
  dados(api.patch(`/finance/procedures/${id}`, alteracoes))

export const excluirProcedimento = (id) => dados(api.delete(`/finance/procedures/${id}`))

export const listarPacientesCobraveis = (busca) =>
  dados(api.get('/finance/patients', { params: busca ? { busca } : undefined }))
