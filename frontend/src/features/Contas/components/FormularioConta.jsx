import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { mensagemDeErro } from '@/services/api/cliente'
import { criarConta } from '@/services/data/contas'
import { TIPOS_CONTA } from '@/utils/formatacao'
import { CampoEmail } from '@/components/CamposMascarados'
import { Alerta, estilos as ui } from '@/components/ui'
import { cn } from '@/lib/utils'

const TIPOS = [
  { valor: 'paciente', rotulo: 'Paciente', descricao: 'Pessoa em tratamento' },
  { valor: 'parceiro', rotulo: 'Parceiro', descricao: 'Profissional que colabora' },
  { valor: 'colaborador', rotulo: 'Colaborador', descricao: 'Equipe do consultório' },
]

/*
 * Movimento (todas as trocas são ocasionais, então animam): o indicador do tipo desliza até a opção
 * escolhida (transform, 200ms, curva-saida) e o campo de profissão abre a própria coluna (só no parceiro).
 * Transições, não keyframes: trocar de tipo rápido retoma do ponto atual. Movimento reduzido: sem deslize.
 */
const TRANSICAO = 'duration-200 ease-saida motion-reduce:transition-none'

export default function FormularioConta({ aoCriar }) {
  const [tipo, setTipo] = useState('paciente')
  const [formulario, setFormulario] = useState({ nome: '', email: '', profissao: '' })
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const ehParceiro = tipo === 'parceiro'
  // Só o paciente pode ficar sem email: aí ele não acessa o sistema e o médico registra tudo por ele
  const ehPaciente = tipo === 'paciente'
  const semEmail = ehPaciente && !formulario.email.trim()
  const indiceTipo = TIPOS.findIndex((item) => item.valor === tipo)

  const alterar = (campo) => (evento) => setFormulario((atual) => ({ ...atual, [campo]: evento.target.value }))

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setSucesso(null)
    setEnviando(true)
    try {
      const conta = await criarConta({
        tipo_usuario: tipo,
        nome: formulario.nome,
        email: formulario.email.trim() || null,
        ...(ehParceiro ? { profissao: formulario.profissao } : {}),
      })
      setSucesso({ nome: conta.nome, email: conta.email, tipo: conta.tipo_usuario })
      setFormulario({ nome: '', email: '', profissao: '' })
      aoCriar()
    } catch (erroCriacao) {
      setErro(mensagemDeErro(erroCriacao))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className={cn(ui.cartao, '@container grid gap-4')} aria-labelledby="novo-usuario-titulo">
      <form className="grid gap-4" onSubmit={aoEnviar}>
        {/* Cabeçalho: título à esquerda e o tipo à direita; em espaço estreito, um embaixo do outro */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="grid gap-[0.15rem]">
            <h2 id="novo-usuario-titulo" className="m-0">Novo usuário</h2>
            {/* key: a descrição troca com um fade curto junto com o tipo */}
            <p key={tipo} className="m-0 text-[0.85rem] text-texto-suave animate-entrar">
              {TIPOS[indiceTipo].descricao}
            </p>
          </div>

          <fieldset className="m-0 w-full max-w-[26rem] border-0 p-0 @2xl:w-[26rem]">
            <legend className="visualmente-oculto">Quem você está cadastrando?</legend>
            <div className="relative grid grid-cols-3 rounded-raio-pequeno border border-borda bg-superficie-suave p-[3px]">
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-[3px] bottom-[3px] left-[3px] w-[calc((100%-6px)/3)] rounded-[6px] bg-superficie shadow-sombra',
                  'border border-primaria-borda transition-transform',
                  TRANSICAO,
                )}
                style={{ transform: `translateX(${indiceTipo * 100}%)` }}
              />
              {TIPOS.map(({ valor, rotulo }) => (
                <label
                  key={valor}
                  className={cn(
                    'relative z-[1] flex cursor-pointer items-center justify-center rounded-[6px] px-3 py-[0.4rem] text-[0.88rem] font-semibold',
                    'transition-colors duration-150 ease-saida has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primaria',
                    tipo === valor ? 'text-primaria-escura dark:text-primaria' : 'text-texto-suave hover:text-texto',
                  )}
                >
                  <input
                    type="radio"
                    name="tipo-usuario"
                    value={valor}
                    checked={tipo === valor}
                    onChange={() => setTipo(valor)}
                    className="visualmente-oculto"
                  />
                  {rotulo}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {/*
         * Campos e botão numa linha só em espaço largo. A coluna da profissão vai de 0fr a 1fr (grid anima
         * a trilha); fechada, fica inerte e fora do envio. Em espaço estreito, tudo empilha.
         */}
        <div
          className={cn(
            'grid items-end gap-3 transition-[grid-template-columns]',
            TRANSICAO,
            ehParceiro
              ? '@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]'
              : '@3xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0fr)_auto]',
          )}
        >
          <div className="grid gap-[0.35rem]">
            <label htmlFor="conta-nome">Nome completo</label>
            <input id="conta-nome" value={formulario.nome} onChange={alterar('nome')} required minLength={2} maxLength={120} />
          </div>
          <div className="grid gap-[0.35rem]">
            <label htmlFor="conta-email">
              Email{ehPaciente && <span className="font-normal text-texto-suave"> (opcional)</span>}
            </label>
            <CampoEmail
              id="conta-email"
              placeholder="voce@exemplo.com"
              value={formulario.email}
              onChange={(valor) => setFormulario((atual) => ({ ...atual, email: valor }))}
              required={!ehPaciente}
            />
          </div>
          <div
            inert={!ehParceiro}
            className={cn(
              'grid min-w-0 gap-[0.35rem] overflow-hidden transition-opacity',
              TRANSICAO,
              ehParceiro ? 'opacity-100' : 'opacity-0 @max-3xl:hidden',
            )}
          >
            <label htmlFor="conta-profissao" className="whitespace-nowrap">Profissão</label>
            <input
              id="conta-profissao"
              value={formulario.profissao}
              onChange={alterar('profissao')}
              placeholder="Ex.: Nutricionista"
              required={ehParceiro}
              minLength={2}
              maxLength={100}
            />
          </div>
          <button type="submit" className={cn(ui.botao, 'justify-center whitespace-nowrap')} disabled={enviando}>
            <UserPlus size={16} aria-hidden="true" />
            {enviando ? 'Criando…' : semEmail ? 'Criar paciente' : `Criar ${TIPOS_CONTA[tipo].singular} e enviar acesso`}
          </button>
        </div>

        <p className={cn(ui.ajuda, 'm-0')}>
          {semEmail
            ? 'Nenhum email é enviado. Para dar acesso depois, cadastre o email do paciente.'
            : 'A pessoa recebe uma senha provisória por email e define a própria senha no primeiro acesso.'}
        </p>

        <Alerta tipo="erro">{erro}</Alerta>
        <Alerta tipo="sucesso">
          {sucesso && (
            <>
              Conta de {sucesso.nome} criada com sucesso.{' '}
              {sucesso.email ? `Os dados de acesso foram enviados para ${sucesso.email}.` : 'Paciente sem acesso ao sistema.'}{' '}
              Consulte e gerencie esse cadastro na tela de{' '}
              <Link to={TIPOS_CONTA[sucesso.tipo].rota}>{TIPOS_CONTA[sucesso.tipo].plural}</Link>.
            </>
          )}
        </Alerta>
      </form>
    </section>
  )
}
