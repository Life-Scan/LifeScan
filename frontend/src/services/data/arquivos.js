/** Arquivos: o download exige o token, então buscamos o conteúdo como blob. */
import { api } from '../api/cliente'

export async function obterArquivo(arquivoId, inline = false) {
  const resposta = await api.get(`/files/${arquivoId}/download`, {
    params: inline ? { inline: true } : {},
    responseType: 'blob',
  })
  return resposta.data
}
