/** Documentos (exames, laudos, planos alimentares, planos de treino, orientações...). */
import { api, dados } from '../api/cliente'

export const listarDocumentos = (acompanhamentoId) => dados(api.get(`/follow-ups/${acompanhamentoId}/documents`))
export function enviarDocumento(acompanhamentoId, { titulo, categoria, arquivo, solicitacaoId }) {
  const formulario = new FormData()
  formulario.append('titulo', titulo)
  formulario.append('categoria', categoria)
  formulario.append('arquivo', arquivo)
  if (solicitacaoId) formulario.append('solicitacao_id', solicitacaoId)
  return dados(api.post(`/follow-ups/${acompanhamentoId}/documents`, formulario))
}
/**
 * Componente de IA (docs/ia-legibilidade.md): avalia se a foto de um documento está legível antes do
 * envio. Devolve { legivel, classe, motivo, confianca, indicadores }. O resultado só orienta: o envio
 * nunca depende dele.
 */
export function verificarQualidade(arquivo) {
  const formulario = new FormData()
  formulario.append('arquivo', arquivo)
  return dados(api.post('/ai/verificar-qualidade', formulario))
}
export const revisarDocumento = (id, observacao) =>
  dados(api.patch(`/documents/${id}/review`, { observacao_revisao: observacao }))
/** Só título e categoria; trocar o arquivo é excluir e enviar de novo. */
export const editarDocumento = (id, { titulo, categoria }) => dados(api.patch(`/documents/${id}`, { titulo, categoria }))
export const excluirDocumento = (id) => dados(api.delete(`/documents/${id}`))
