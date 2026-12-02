import { ChevronUp, MailCheck, Pencil, Search, Trash2, UserCheck, UserPen, UserPlus, Users, UserX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'

import { mensagemDeErro, obterPagina } from '@/services/api/cliente'
import { atualizarConta, excluirPaciente, reenviarAcesso } from '@/services/data/contas'
import Paginacao from '@/components/Paginacao'
import { useConfirmar } from '@/components/Confirmacao'
import { CampoEmail } from '@/components/CamposMascarados'
import ListaSuave from '@/components/ListaSuave'
import Modal from '@/components/Modal'
import { Alerta, Avatar, ErroCarregamento, EsqueletoLista, EstadoVazio, Etiqueta, Faixa, estilos as ui } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useAtualizacaoPeriodica } from '@/hooks/useAtualizacaoPeriodica'
import { TIPOS_CONTA, formatarData, formatarDataHora } from '@/utils/formatacao'
import { estilos } from '@/components/estilosPaginas'


/** Listagem de pacientes, parceiros ou colaboradores, conforme a tela acessada pelo médico. */
export default function Usuarios({ tipo }) {
  const titulo = TIPOS_CONTA[tipo].plural
  return (
    <div className={estilos.pilha}>
      <Faixa como="header" aria-labelledby="titulo-usuarios">
        <div className={estilos.faixaTopo}>
          <div>
            <p className={ui.sobretituloFaixa}>Cadastros</p>
            <h1 id="titulo-usuarios" className={estilos.tituloFaixa}>
              {titulo}
            </h1>
            <p className={estilos.subtituloFaixa}>Busque {titulo.toLowerCase()} e gerencie seus acessos.</p>
          </div>
        </div>
      </Faixa>

      <SecaoContas key={tipo} tipo={tipo} />
    </div>
  )
}

function SecaoContas({ tipo }) {
  const [textoBusca, setTextoBusca] = useState('')
  const [busca, setBusca] = useState('')
  const [aba, setAba] = useState('ativos')
  const [recolhida, setRecolhida] = useState(false)
  useEffect(() => {
    const temporizador = setTimeout(() => setBusca(textoBusca.trim()), 200)
    return () => clearTimeout(temporizador)
  }, [textoBusca])
  const [paginacao, setPaginacao] = useState({ numero: 1, busca })
  const pagina = paginacao.busca === busca ? paginacao.numero : 1
  const setPagina = (numero) => setPaginacao({ numero, busca })
  const { dados, erro, carregando, atualizar } = useAtualizacaoPeriodica(async () => {
    const [atual, outra] = await Promise.all([
      obterPagina('/users', { tipo, ativo: aba === 'ativos', pagina, busca }),
      obterPagina('/users', { tipo, ativo: aba !== 'ativos', tamanho: 1, busca }),
    ])
    return { ...atual, ativos: aba === 'ativos' ? atual.total : outra.total, desativados: aba === 'desativados' ? atual.total : outra.total }
  }, undefined, [tipo, aba, pagina, busca])
  useEffect(() => { if (dados) setPagina(dados.pagina) }, [dados?.pagina])
  const titulo = TIPOS_CONTA[tipo].plural
  const plural = titulo.toLowerCase()
  const abas = [
    {
      id: 'ativos',
      titulo,
      vazio: {
        titulo: `Nenhum ${tipo} ativo`,
        frase: `Crie a conta no Painel ou reative um ${tipo} na aba ${titulo} desativados.`,
        // A conta nova é criada no Painel ("Novo usuário"), fora desta tela
        acao: (
          <Link to="/painel" className={ui.botao}>
            <UserPlus size={16} aria-hidden="true" />
            Cadastrar no Painel
          </Link>
        ),
      },
    },
    {
      id: 'desativados',
      titulo: `${titulo} desativados`,
      vazio: { titulo: `Nenhum ${tipo} desativado`, frase: `Ao desativar um ${tipo}, ele aparece aqui e pode ser reativado.` },
    },
  ]
  const selecionada = abas.find((item) => item.id === aba)

  function mudarAba(valor) {
    setAba(valor)
    setPagina(1)
    setRecolhida(false)
  }

  function navegarAbas(evento, indice) {
    let destino
    if (evento.key === 'ArrowRight' || evento.key === 'ArrowLeft') destino = 1 - indice
    else if (evento.key === 'Home') destino = 0
    else if (evento.key === 'End') destino = 1
    else return
    evento.preventDefault()
    mudarAba(abas[destino].id)
    document.getElementById(`aba-${plural}-${abas[destino].id}`).focus()
  }

  return (
    <section className={ui.cartao} aria-label={titulo}>
      <div className={estilos.cabecalhoContas}>
        <div className={estilos.abasPacientes} role="tablist" aria-label={`Situação dos ${plural}`}>
          {abas.map((item, indice) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`aba-${plural}-${item.id}`}
              aria-controls={`painel-${plural}`}
              aria-selected={aba === item.id}
              tabIndex={aba === item.id ? 0 : -1}
              className={estilos.abaPacientes}
              onClick={() => mudarAba(item.id)}
              onKeyDown={(evento) => navegarAbas(evento, indice)}
            >
              {item.titulo} {dados && <span className={estilos.contagem}>{dados[item.id]}</span>}
            </button>
          ))}
        </div>
        <div role="search" aria-label={`Buscar ${plural}`} className={estilos.buscaContas}>
          <label className="visualmente-oculto" htmlFor={`busca-${tipo}`}>Buscar {plural} por nome ou e-mail</label>
          <input
            id={`busca-${tipo}`}
            type="text"
            role="searchbox"
            placeholder="Buscar por nome ou e-mail"
            value={textoBusca}
            onChange={(evento) => {
              setTextoBusca(evento.target.value)
              setRecolhida(false)
              if (!evento.target.value.trim()) setBusca('')
            }}
            maxLength={255}
          />
          <Search className={estilos.iconeBuscaContas} size={18} aria-hidden="true" />
        </div>
        <button
          type="button"
          className={estilos.recolherContas}
          aria-label={`${recolhida ? 'Expandir' : 'Recolher'} lista de ${plural}`}
          title={`${recolhida ? 'Expandir' : 'Recolher'} lista de ${plural}`}
          aria-expanded={!recolhida}
          aria-controls={`painel-${plural}`}
          onClick={() => setRecolhida((atual) => !atual)}
        >
          <ChevronUp size={20} aria-hidden="true" className={cn(estilos.setaRecolher, recolhida && 'rotate-180')} />
        </button>
      </div>
      {/* Recolhida fica inerte: some da tela aos poucos, e o Tab e o leitor de tela não entram nela */}
      <div
        role="tabpanel"
        id={`painel-${plural}`}
        aria-labelledby={`aba-${plural}-${aba}`}
        tabIndex={0}
        inert={recolhida}
        className={estilos.painelContas}
      >
        {/* scroll-mt: ao trocar de página, as abas (e a barra do topo, no celular) continuam à vista */}
        <div className="min-h-0 scroll-mt-28 overflow-hidden ate-900:scroll-mt-60">
          <ErroCarregamento erro={erro} />
          {carregando && !dados && <EsqueletoLista avatar texto={`Carregando ${plural}…`} />}
          {/* Aba, busca e página zeram os dados: a lista remonta e entra com fade + 4px. O polling não. */}
          {dados && (
            <div className="animate-entrar">
              <ListaContas
                contas={dados.itens}
                vazio={
                  busca
                    ? { icone: Search, titulo: `Nenhum resultado para “${busca}”`, frase: 'Confira a grafia ou busque pelo e-mail.' }
                    : selecionada.vazio
                }
                aoAlterar={atualizar}
              />
            </div>
          )}
          <Paginacao dados={dados} aoMudar={setPagina} carregando={carregando} />
        </div>
      </div>
    </section>
  )
}

function ListaContas({ contas, vazio, aoAlterar }) {
  if (contas.length === 0) {
    return (
      <EstadoVazio icone={vazio.icone ?? Users} titulo={vazio.titulo} acao={vazio.acao}>
        {vazio.frase}
      </EstadoVazio>
    )
  }
  return (
    <ListaSuave className={ui.lista}>
      {contas.map((conta) => <ItemConta key={conta.id} conta={conta} aoAlterar={aoAlterar} />)}
    </ListaSuave>
  )
}

function SituacaoConta({ conta }) {
  if (!conta.ativo) return <Etiqueta>Desativada</Etiqueta>
  if (!conta.email) return <Etiqueta>Sem acesso ao sistema</Etiqueta>
  if (conta.primeiro_acesso_pendente) return <Etiqueta variante="alerta">Aguardando primeiro acesso</Etiqueta>
  return <Etiqueta variante="sucesso">Ativa</Etiqueta>
}

function ItemConta({ conta, aoAlterar }) {
  const confirmar = useConfirmar()
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [editando, setEditando] = useState(false)
  const ehPaciente = conta.tipo_usuario === 'paciente'
  const { singular: tipo, plural: lista } = TIPOS_CONTA[conta.tipo_usuario]

  async function executar(acao) {
    setErro('')
    setAviso('')
    setOcupado(true)
    try {
      const resultado = await acao()
      if (resultado?.mensagem) setAviso(resultado.mensagem)
      await aoAlterar()
    } catch (erroAcao) {
      setErro(mensagemDeErro(erroAcao))
    } finally {
      setOcupado(false)
    }
  }

  async function alternarAtivo() {
    const confirmado = await confirmar(
      conta.ativo
        ? {
            titulo: `Desativar a conta de ${conta.nome}?`,
            mensagem: `O ${tipo} será movido para a aba ${lista} desativados e perderá o acesso ao sistema. O histórico será mantido e a conta poderá ser reativada nessa aba.`,
            rotuloConfirmar: `Desativar ${tipo}`,
            perigo: true,
          }
        : {
            titulo: `Reativar a conta de ${conta.nome}?`,
            mensagem: `O ${tipo} voltará à lista de ${lista} e poderá entrar com a senha que já tinha.`,
            rotuloConfirmar: 'Reativar conta',
          },
    )
    if (confirmado) executar(() => atualizarConta(conta.id, { ativo: !conta.ativo }))
  }

  async function reenviar() {
    const confirmado = await confirmar({
      titulo: 'Reenviar os dados de acesso?',
      mensagem: `Uma nova senha provisória será enviada para ${conta.email}. A anterior deixa de valer.`,
      rotuloConfirmar: 'Reenviar acesso',
    })
    if (confirmado) executar(() => reenviarAcesso(conta.id))
  }

  async function excluir() {
    const confirmado = await confirmar({
      titulo: `Excluir definitivamente ${conta.nome}?`,
      mensagem: `${conta.email ? `A conta ${conta.email} será apagada e o email poderá ser usado em um novo cadastro.` : 'A conta será apagada.'} Essa ação não pode ser desfeita. Pacientes com acompanhamento ou histórico vinculado não podem ser excluídos.`,
      rotuloConfirmar: 'Excluir paciente',
      perigo: true,
    })
    if (confirmado) executar(() => excluirPaciente(conta.id))
  }

  async function salvarEdicao(dados, reenviarAposSalvar) {
    const atualizada = await atualizarConta(conta.id, dados)
    let avisoEnvio = ''
    const emailMudou = atualizada.email !== conta.email
    if (reenviarAposSalvar && emailMudou) {
      try {
        await reenviarAcesso(conta.id)
        avisoEnvio = conta.email ? ' Novos dados de acesso enviados para o novo email.' : ' Dados de acesso enviados.'
      } catch (erroEnvio) {
        avisoEnvio = ` Os dados foram salvos, mas o envio falhou: ${mensagemDeErro(erroEnvio)}`
      }
    }
    await aoAlterar()
    setEditando(false)
    setErro('')
    setAviso((emailMudou
      ? conta.email
        ? 'Dados atualizados. O novo email será usado para entrar no sistema. Se necessário, use Reenviar acesso.'
        : 'Email cadastrado. O paciente poderá entrar no sistema depois de receber o acesso.'
      : `Dados do ${tipo} atualizados.`) + avisoEnvio)
  }

  return (
    <li className={ui.itemLista}>
      <div className={ui.linhaComAcoes}>
        <div className={ui.pessoa}>
          <Avatar nome={conta.nome} tipo={conta.tipo_usuario} />
          <div>
            <div className={ui.pessoaNome}>
              {conta.nome} <SituacaoConta conta={conta} />
            </div>
            <div className={estilos.meta}>
              {conta.profissao && <span>{conta.profissao}</span>}
              {conta.email && <span>{conta.email}</span>}
              <span>Criada em {formatarData(conta.criado_em)}</span>
              {conta.ultimo_login_em && <span>Último acesso: {formatarDataHora(conta.ultimo_login_em)}</span>}
            </div>
          </div>
        </div>
        <div className={ui.acoes}>
          {conta.ativo && conta.email && (
            <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={reenviar} disabled={ocupado}>
              <MailCheck size={14} aria-hidden="true" />
              Reenviar acesso
            </button>
          )}
          {conta.ativo && (
            <button type="button" className={cn(ui.botaoSecundario, ui.botaoPequeno)} onClick={() => setEditando(true)} disabled={ocupado}>
              <Pencil size={14} aria-hidden="true" />
              Editar
            </button>
          )}
          <button
            type="button"
            className={cn(conta.ativo ? ui.botaoPerigo : ui.botaoSecundario, ui.botaoPequeno)}
            onClick={alternarAtivo}
            disabled={ocupado}
          >
            {conta.ativo ? <UserX size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
            {conta.ativo ? 'Desativar' : 'Reativar'}
          </button>
          {ehPaciente && !conta.ativo && (
            <button type="button" className={cn(ui.botaoPerigo, ui.botaoPequeno)} onClick={excluir} disabled={ocupado}>
              <Trash2 size={14} aria-hidden="true" />
              Excluir
            </button>
          )}
        </div>
      </div>
      <Alerta tipo="erro">{erro}</Alerta>
      <Alerta tipo="sucesso">{aviso}</Alerta>

      <Modal
        aberto={editando && conta.ativo}
        aoFechar={() => setEditando(false)}
        icone={UserPen}
        titulo={`Editar ${tipo}`}
        descricao={conta.nome}
      >
        <FormularioEdicaoConta conta={conta} aoSalvar={salvarEdicao} aoCancelar={() => setEditando(false)} />
      </Modal>
    </li>
  )
}

function FormularioEdicaoConta({ conta, aoSalvar, aoCancelar }) {
  const ehParceiro = conta.tipo_usuario === 'parceiro'
  const tipo = TIPOS_CONTA[conta.tipo_usuario].singular
  const [nome, setNome] = useState(conta.nome)
  const [email, setEmail] = useState(conta.email || '')
  const semAcesso = !conta.email
  const [profissao, setProfissao] = useState(conta.profissao || '')
  const [reenviarAposSalvar, setReenviarAposSalvar] = useState(true)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    setSalvando(true)
    try {
      await aoSalvar(
        {
          nome: nome.trim(),
          // Em branco = continua sem email (paciente sem acesso); o email não pode ser apagado por aqui
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(ehParceiro ? { profissao: profissao.trim() } : {}),
        },
        reenviarAposSalvar,
      )
    } catch (erroEdicao) {
      setErro(mensagemDeErro(erroEdicao))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={enviar} aria-label={`Editar ${tipo} ${conta.nome}`}>
      <fieldset className={estilos.camposEdicao} disabled={salvando}>
        <legend className="visualmente-oculto">Dados do {tipo}</legend>
        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor={`editar-nome-${conta.id}`}>Nome completo</label>
            <input id={`editar-nome-${conta.id}`} value={nome} onChange={(evento) => setNome(evento.target.value)} required minLength={2} maxLength={120} autoFocus />
          </div>
          <div>
            <label htmlFor={`editar-email-${conta.id}`}>
              Email{semAcesso && <span className="font-normal text-texto-suave"> (opcional)</span>}
            </label>
            <CampoEmail id={`editar-email-${conta.id}`} placeholder="voce@exemplo.com" value={email} onChange={setEmail} required={!semAcesso} maxLength={255} aria-describedby={`ajuda-email-${conta.id}`} />
          </div>
          {ehParceiro && (
            <div>
              <label htmlFor={`editar-profissao-${conta.id}`}>Profissão</label>
              <input id={`editar-profissao-${conta.id}`} value={profissao} onChange={(evento) => setProfissao(evento.target.value)} required minLength={2} maxLength={100} />
            </div>
          )}
        </div>
        <p id={`ajuda-email-${conta.id}`} className={ui.ajuda}>
          {semAcesso
            ? 'Este paciente não acessa o sistema. Ao cadastrar um email, ele pode receber o acesso.'
            : 'O email é usado para entrar no sistema e receber os dados de acesso.'}
        </p>
        <label className={estilos.opcaoCheck}>
          <input type="checkbox" checked={reenviarAposSalvar} onChange={(evento) => setReenviarAposSalvar(evento.target.checked)} />
          {semAcesso ? 'Enviar os dados de acesso ao cadastrar o email' : 'Enviar novos dados de acesso se o email for alterado'}
        </label>
        <Alerta tipo="erro">{erro}</Alerta>
        <div className={ui.acoes}>
          <button type="submit" className={ui.botao}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
          <button type="button" className={ui.botaoSecundario} onClick={aoCancelar}>Cancelar</button>
        </div>
      </fieldset>
    </form>
  )
}
