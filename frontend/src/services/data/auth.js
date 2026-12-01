/** Autenticação e consentimento LGPD. */
import { api, dados } from '../api/cliente'

export const entrar = (email, senha) => dados(api.post('/auth/login', { email, senha }))
export const obterUsuarioAtual = () => dados(api.get('/auth/me'))
export const definirSenha = (novaSenha, aceiteLgpd) => dados(api.post('/auth/set-password', { nova_senha: novaSenha, aceite_lgpd: aceiteLgpd }))
export const esqueciSenha = (email) => dados(api.post('/auth/forgot-password', { email }))

export const consentimentoLgpd = () => dados(api.get('/auth/consentimento'))
export const revogarConsentimentoLgpd = () => dados(api.post('/auth/consentimento/revogar'))
