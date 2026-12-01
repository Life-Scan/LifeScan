/** Painel inicial. */
import { api, dados } from '../api/cliente'

export const obterPendencias = () => dados(api.get('/dashboard/pending'))
