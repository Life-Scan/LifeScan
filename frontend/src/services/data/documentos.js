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
 * Texto do documento, com OCR local para imagens e PDF escaneado. A resposta traz também a
 * legibilidade da foto (`qualidade`), medida na mesma leitura. O resultado é cacheado no backend.
 */
export const lerTextoDocumento = (id) => dados(api.get(`/documents/${id}/text`))
export const revisarDocumento = (id, observacao) =>
  dados(api.patch(`/documents/${id}/review`, { observacao_revisao: observacao }))
/** Só título e categoria; trocar o arquivo é excluir e enviar de novo. */
export const editarDocumento = (id, { titulo, categoria }) => dados(api.patch(`/documents/${id}`, { titulo, categoria }))
export const excluirDocumento = (id) => dados(api.delete(`/documents/${id}`))
