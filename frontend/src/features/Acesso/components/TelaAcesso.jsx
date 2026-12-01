/**
 * Moldura das telas de acesso fora do layout: login, esqueci a senha e definir senha.
 *
 * - Painel do formulário: fundo verde-claro com brilhos suaves e o cartão (CartaoAcesso), com o ícone num
 *   círculo "flutuando" sobre a borda de cima, o título em caixa alta e o subtítulo.
 * - Painel da marca: o verde-escuro do menu com o símbolo animado (LogoBatimento), o nome e o slogan.
 * - Ocupa exatamente a tela (h-svh, sem rolagem da página). Até 900px o painel da marca vira uma faixa
 *   compacta no topo e a página volta a rolar; até 680px fica só o símbolo e o nome.
 *
 * Login e "esqueci a senha" são rotas filhas de RotasAcessoVisitante, então a moldura continua montada
 * na troca entre elas: os painéis trocam de lado deslizando (no "esqueci", a marca fica à esquerda) e o
 * cartão sai e entra animado. Use LinkAcesso para os links entre essas telas.
 *
 * Seguem o tema salvo (claro/escuro, TemaContext), mas não têm botão para trocar: a troca fica dentro
 * da aplicação (menu do Layout).
 *
 * Também exporta os campos (CampoAcesso, CampoSenhaAcesso) e os botões (BOTAO_ACESSO, BOTAO_ACESSO_SECUNDARIO).
 */
import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'

import { cn } from '@/lib/utils'
import LogoBatimento from '@/components/LogoBatimento'

// A troca dos painéis: movimento grande na tela, então ease-in-out forte e mais tempo que um hover
const DESLIZAR = 'min-[901px]:transition-[translate] min-[901px]:duration-[560ms] min-[901px]:ease-[cubic-bezier(0.77,0,0.175,1)]'
const SAIDA_CARTAO_MS = 170

/**
 * Colunas: formulário 1.4fr e marca 1fr. Para trocar de lado sem mexer no layout, cada painel anda a
 * largura do outro: a marca, 1.4x a própria largura para a esquerda (-140%); o formulário, 1/1.4 da
 * própria largura para a direita (71.43%). Só translate: roda no compositor.
 */
export function MolduraAcesso({ invertido = false, children }) {
  return (
    <main className="grid min-h-svh grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] overflow-hidden bg-fundo min-[901px]:h-svh ate-900:grid-cols-1 ate-900:grid-rows-[auto_1fr]">
      <section
        className={cn(
          'flex items-center justify-center px-6 pt-16 pb-8 min-[901px]:overflow-y-auto ate-900:order-2 ate-900:pt-14',
          // Brilhos verdes difusos sobre um degradê claro
          'bg-[radial-gradient(circle_at_4%_48%,rgb(167_227_204/55%)_0,transparent_32%),radial-gradient(circle_at_88%_78%,rgb(183_223_215/45%)_0,transparent_30%),linear-gradient(160deg,#f4f8f6,#e6efeb)]',
          // Escuro: os mesmos brilhos, bem mais fracos, sobre o fundo do tema
          'dark:bg-[radial-gradient(circle_at_4%_48%,rgb(24_160_147/16%)_0,transparent_32%),radial-gradient(circle_at_88%_78%,rgb(24_160_147/10%)_0,transparent_30%),linear-gradient(160deg,#13171c,#0f1115)]',
          DESLIZAR,
          invertido && 'min-[901px]:translate-x-[71.4286%]',
        )}
        aria-labelledby="titulo-acesso"
      >
        {children}
      </section>

      <section
        className={cn(
          'relative flex flex-col items-center justify-center overflow-hidden bg-menu px-10 py-12 text-center text-white',
          '[background-image:radial-gradient(ellipse_at_100%_100%,var(--cor-menu-luz)_0,transparent_65%),radial-gradient(ellipse_at_0%_0%,rgb(4_30_28/55%)_0,transparent_55%)]',
          'ate-900:order-1 ate-900:flex-row ate-900:gap-4 ate-900:py-6',
          DESLIZAR,
          invertido && 'min-[901px]:-translate-x-[140%]',
        )}
        aria-label="LifeScan"
      >
        {/* Anéis concêntricos em volta do símbolo (decorativos) */}
        <div className="relative grid size-[210px] place-items-center rounded-full border border-white/10 ate-900:size-auto ate-900:border-0">
          <div className="absolute inset-[-38px] rounded-full border border-white/5 ate-900:hidden" aria-hidden="true" />
          <LogoBatimento width={126} height={88} className="ate-900:h-10 ate-900:w-[58px]" />
        </div>
        <div className="ate-900:text-left">
          <p className="mt-7 text-[2.15rem] leading-none font-extrabold tracking-[-0.03em] ate-900:mt-0 ate-900:text-[1.8rem]">
            Life<span className="text-menu-destaque">Scan</span>
          </p>
          <p className="mx-auto mt-3 max-w-[280px] text-[0.95rem] leading-[1.6] text-menu-texto ate-900:mt-1 ate-900:max-w-none ate-900:text-[0.9rem] ate-680:hidden">
            Seu tratamento acompanhado de perto, entre uma consulta e outra.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3 ate-900:hidden" aria-hidden="true">
            <span className="h-px w-10 bg-white/25" />
            <span className="size-[7px] rounded-full bg-menu-destaque shadow-[0_0_10px_var(--cor-menu-destaque)]" />
            <span className="h-px w-10 bg-white/25" />
          </div>
        </div>
      </section>
    </main>
  )
}

/** Cartão do formulário, com o ícone flutuando no topo, o título e o subtítulo; o rodapé fica abaixo dele. */
export function CartaoAcesso({ icone, titulo, subtitulo, rodape, children }) {
  const Icone = icone
  return (
    <div className="w-full max-w-[400px]">
      <div className="relative rounded-[20px] border border-[#dcece5] bg-white/92 px-7 pt-12 pb-7 shadow-[0_24px_60px_rgb(11_81_77/10%)] dark:border-borda dark:bg-superficie/92 dark:shadow-[0_24px_60px_rgb(0_0_0/45%)] ate-680:px-5">
        <span
          className="absolute -top-8 left-1/2 grid size-16 -translate-x-1/2 place-items-center rounded-full border border-[#cfe9df] bg-white text-primaria shadow-[0_10px_28px_rgb(11_81_77/14%),0_0_0_6px_rgb(255_255_255/65%)] dark:border-primaria-borda dark:bg-superficie dark:shadow-[0_10px_28px_rgb(0_0_0/40%),0_0_0_6px_rgb(23_26_32/80%)]"
          aria-hidden="true"
        >
          <Icone size={27} strokeWidth={1.8} />
        </span>
        <h1 id="titulo-acesso" className="m-0 text-center text-[1.15rem] font-extrabold tracking-[0.14em] text-menu uppercase dark:text-menu-destaque">
          {titulo}
        </h1>
        {subtitulo && <p className="mt-2 text-center text-[0.9rem] leading-[1.5] text-texto-suave">{subtitulo}</p>}
        <div className="mt-6">{children}</div>
      </div>
      {rodape && <div className="mt-5 text-center text-[0.84rem] leading-[1.6] text-texto-suave">{rodape}</div>}
    </div>
  )
}

/** Tela de acesso avulsa (definir senha): a moldura com um cartão, sem troca de lado. */
export default function TelaAcesso({ children, ...propsCartao }) {
  return (
    <MolduraAcesso>
      <CartaoAcesso {...propsCartao}>{children}</CartaoAcesso>
    </MolduraAcesso>
  )
}

/**
 * Rota-moldura de /login e /esqueci-senha (App.jsx). Ao ir de uma para a outra por LinkAcesso:
 * o cartão sai (fade + leve redução), os painéis começam a deslizar, e só então a rota troca e o novo
 * cartão entra (animate-cartao-entrar). Voltar pelo navegador também desliza, só sem a saída do cartão.
 */
export function RotasAcessoVisitante() {
  const { pathname } = useLocation()
  const navegar = useNavigate()
  const [destino, setDestino] = useState(null)
  const espera = useRef(null)

  // Rota trocada (pelo LinkAcesso ou pelo voltar do navegador): não há mais destino pendente
  const [caminhoAnterior, setCaminhoAnterior] = useState(pathname)
  if (pathname !== caminhoAnterior) {
    setCaminhoAnterior(pathname)
    setDestino(null)
  }

  useEffect(() => () => clearTimeout(espera.current), [])

  function irPara(caminho) {
    if (destino || caminho === pathname) return
    setDestino(caminho)
    espera.current = setTimeout(() => navegar(caminho), SAIDA_CARTAO_MS)
  }

  const invertido = (destino ?? pathname) === '/esqueci-senha'

  return (
    <MolduraAcesso invertido={invertido}>
      <div
        className={cn(
          'flex w-full justify-center transition-[opacity,scale] duration-150 ease-saida',
          destino && 'scale-[0.98] opacity-0',
        )}
      >
        {/* key: cada tela monta de novo e entra animada */}
        <div key={pathname} className="flex w-full animate-cartao-entrar justify-center">
          <Outlet context={{ irPara }} />
        </div>
      </div>
    </MolduraAcesso>
  )
}

/**
 * Link entre as telas de acesso: dentro de RotasAcessoVisitante, anima a troca; fora dela (ou com
 * Ctrl/Shift/clique do meio), é um link comum.
 */
export function LinkAcesso({ to, className, children }) {
  const contexto = useOutletContext()
  function aoClicar(evento) {
    if (!contexto?.irPara || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return
    evento.preventDefault()
    contexto.irPara(to)
  }
  return (
    <Link to={to} className={className} onClick={aoClicar}>
      {children}
    </Link>
  )
}

const ROTULO = 'mb-[0.4rem] text-[0.82rem] font-semibold text-[#304c44] dark:text-texto'
const CAMPO =
  'min-h-[46px] rounded-[12px] border-[#dde7e3] bg-[#f6f9f8] pl-11 text-[0.93rem] placeholder:text-[#8a9a93] focus:bg-white ' +
  'dark:border-borda-forte dark:bg-superficie-suave dark:placeholder:text-texto-apagado dark:focus:bg-superficie'
const ICONE_CAMPO = 'pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#7d8d86] dark:text-texto-apagado'

/** Botão principal das telas de acesso: largo, em pílula, com o verde da marca. */
export const BOTAO_ACESSO =
  'flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-full border-0 ' +
  'bg-[linear-gradient(135deg,var(--cor-primaria),var(--cor-primaria-escura))] text-[0.9rem] font-bold tracking-[0.1em] text-white uppercase ' +
  'no-underline shadow-[0_10px_24px_rgb(15_118_110/28%)] transition-[translate,box-shadow,opacity] duration-150 ease-saida ' +
  'hover:not-disabled:-translate-y-px hover:not-disabled:shadow-[0_14px_28px_rgb(15_118_110/34%)] active:not-disabled:translate-y-0 ' +
  'disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-[box-shadow,opacity] motion-reduce:hover:not-disabled:translate-y-0'

/**
 * Botão secundário (esqueci a senha, voltar): menor que o principal, no verde-claro do fundo atrás do
 * cartão, com a seta que anda um pouco no hover.
 */
export const BOTAO_ACESSO_SECUNDARIO =
  'group mx-auto inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-primaria-borda ' +
  'bg-primaria-clara px-5 text-[0.86rem] font-semibold text-primaria-escura no-underline ' +
  'transition-[background-color,border-color] duration-150 ease-[ease] hover:border-primaria hover:bg-[#d3ece6] hover:text-primaria-escura ' +
  'dark:text-menu-destaque dark:hover:bg-[#1b3835] dark:hover:text-menu-destaque ' +
  '[&>svg]:transition-[translate] [&>svg]:duration-150 [&>svg]:ease-saida hover:[&>svg]:translate-x-[3px] ' +
  'motion-reduce:hover:[&>svg]:translate-x-0'

/**
 * Campo com ícone à esquerda. As demais props vão para o campo, que é um <input> ou o componente
 * passado em `campo` (ex.: CampoEmail, com a máscara de email de CamposMascarados).
 */
export function CampoAcesso({ id, rotulo, icone, campo = 'input', ...propsInput }) {
  const Icone = icone
  const Campo = campo
  return (
    <div>
      <label htmlFor={id} className={ROTULO}>{rotulo}</label>
      <div className="relative">
        <Icone size={18} aria-hidden="true" className={ICONE_CAMPO} />
        <Campo id={id} {...propsInput} className={cn(CAMPO, 'pr-4')} />
      </div>
    </div>
  )
}

/** Campo de senha com ícone e o botão de olho para mostrar ou ocultar. As demais props vão para o <input>. */
export function CampoSenhaAcesso({ id, rotulo, icone, ...propsInput }) {
  const Icone = icone
  const [visivel, setVisivel] = useState(false)
  return (
    <div>
      <label htmlFor={id} className={ROTULO}>{rotulo}</label>
      <div className="relative">
        <Icone size={18} aria-hidden="true" className={ICONE_CAMPO} />
        <input id={id} {...propsInput} type={visivel ? 'text' : 'password'} className={cn(CAMPO, 'pr-12')} />
        <button
          type="button"
          className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-raio-pequeno border-0 bg-transparent text-[#7d8d86] transition-colors duration-150 hover:text-primaria dark:text-texto-apagado"
          onClick={() => setVisivel((atual) => !atual)}
          aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visivel}
        >
          {visivel ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}
