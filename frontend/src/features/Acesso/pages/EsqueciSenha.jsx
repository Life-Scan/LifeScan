import { ArrowLeft, KeyRound, Mail } from 'lucide-react'
import { useState } from 'react'

import { mensagemDeErro } from '@/services/api/cliente'
import { esqueciSenha } from '@/services/data/auth'
import { CampoEmail } from '@/components/CamposMascarados'
import { BOTAO_ACESSO, BOTAO_ACESSO_SECUNDARIO, CampoAcesso, CartaoAcesso, LinkAcesso } from '../components/TelaAcesso'
import { Alerta, estilos as ui } from '@/components/ui'

export default function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      const { mensagem } = await esqueciSenha(email)
      setConfirmacao(mensagem)
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <CartaoAcesso
      icone={KeyRound}
      titulo="Esqueci a senha"
      subtitulo="Vamos enviar uma senha provisória para o seu email."
    >
      {confirmacao ? (
        <div className={`${ui.formulario} animate-entrar`}>
          <Alerta tipo="sucesso">{confirmacao}</Alerta>
          <p className={ui.ajuda}>
            Entre com a senha provisória recebida; em seguida você escolhe uma nova senha. Sua senha antiga
            continua valendo até lá.
          </p>
          <LinkAcesso to="/login" className={BOTAO_ACESSO}>
            Voltar para o login
          </LinkAcesso>
        </div>
      ) : (
        <form className="grid gap-4" onSubmit={aoEnviar}>
          <Alerta tipo="erro">{erro}</Alerta>
          <CampoAcesso
            id="email"
            rotulo="Email da sua conta"
            icone={Mail}
            campo={CampoEmail}
            autoComplete="email"
            placeholder="voce@exemplo.com"
            value={email}
            onChange={setEmail}
            required
            autoFocus
          />
          <button type="submit" className={BOTAO_ACESSO} disabled={enviando}>
            {enviando ? 'Enviando…' : 'Enviar senha provisória'}
          </button>
          <LinkAcesso to="/login" className={`${BOTAO_ACESSO_SECUNDARIO} mt-3`}>
            <ArrowLeft size={16} aria-hidden="true" />
            Voltar para o login
          </LinkAcesso>
        </form>
      )}
    </CartaoAcesso>
  )
}
