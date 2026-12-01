import { ArrowRight, Lock, Mail, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { mensagemDeErro } from '@/services/api/cliente'
import { CampoEmail } from '@/components/CamposMascarados'
import {
  BOTAO_ACESSO,
  BOTAO_ACESSO_SECUNDARIO,
  CampoAcesso,
  CampoSenhaAcesso,
  CartaoAcesso,
  LinkAcesso,
} from '../components/TelaAcesso'
import { Alerta } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'

export default function Login() {
  const { entrar } = useAuth()
  const navegar = useNavigate()
  const local = useLocation()
  const [parametros] = useSearchParams()

  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      const usuario = await entrar(email, senha)
      // Quem entrou com a senha provisória precisa definir a própria senha antes de tudo
      navegar(usuario.deve_trocar_senha ? '/definir-senha' : local.state?.de || '/painel', { replace: true })
    } catch (erroLogin) {
      setErro(mensagemDeErro(erroLogin))
      setEnviando(false)
    }
  }

  return (
    <CartaoAcesso
      icone={UserRound}
      titulo="Faça login"
      subtitulo="Acesse seu acompanhamento no LifeScan"
    >
      <form className="grid gap-4" onSubmit={aoEnviar}>
        {parametros.get('sessao') === 'expirada' && !erro && (
          <Alerta tipo="info">Sua sessão expirou. Entre novamente.</Alerta>
        )}
        <Alerta tipo="erro">{erro}</Alerta>
        <CampoAcesso
          id="email"
          rotulo="Email"
          icone={Mail}
          campo={CampoEmail}
          autoComplete="email"
          placeholder="voce@exemplo.com"
          value={email}
          onChange={setEmail}
          required
          autoFocus
        />
        <CampoSenhaAcesso
          id="senha"
          rotulo="Senha"
          icone={Lock}
          autoComplete="current-password"
          placeholder="Digite sua senha"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />
        <button type="submit" className={`${BOTAO_ACESSO} mt-1`} disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
        <LinkAcesso to="/esqueci-senha" className={`${BOTAO_ACESSO_SECUNDARIO} mt-3`}>
          Esqueci minha senha
          <ArrowRight size={16} aria-hidden="true" />
        </LinkAcesso>
      </form>
    </CartaoAcesso>
  )
}
