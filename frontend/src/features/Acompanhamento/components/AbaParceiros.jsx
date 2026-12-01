import { Handshake, UserPlus, UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { mensagemDeErro } from '@/services/api/cliente'
import { atribuirParceiro, removerParceiro } from '@/services/data/acompanhamentos'
import { listarContas } from '@/services/data/contas'
import { useConfirmar } from '@/components/Confirmacao'
import ListaSuave from '@/components/ListaSuave'
import { Alerta, Avatar, BlocoEsqueleto, EstadoVazio, estilos as ui } from '@/components/ui'
import { cn } from '@/lib/utils'
import { formatarData } from '@/utils/formatacao'
import { estilos } from './estilosAcompanhamento'

export default function AbaParceiros({ parceiros, acompanhamento, ehMedico, editavel, atualizar }) {
  const confirmar = useConfirmar()
  const [erro, setErro] = useState('')

  async function remover({ parceiro }) {
    const confirmado = await confirmar({
      titulo: `Remover ${parceiro.nome} deste acompanhamento?`,
      mensagem: 'O acesso à anamnese do paciente é retirado. Os documentos que já foram enviados permanecem.',
      rotuloConfirmar: 'Remover parceiro',
      perigo: true,
    })
    if (!confirmado) return
    setErro('')
    try {
      await removerParceiro(acompanhamento.id, parceiro.id)
      await atualizar()
    } catch (erroRemocao) {
      setErro(mensagemDeErro(erroRemocao))
    }
  }

  return (
    <div className={estilos.pilha}>
      <div>
        <h2>Parceiros</h2>
        <p className={ui.ajuda}>
          Profissionais que colaboram neste tratamento. Eles veem a anamnese do paciente e enviam documentos da sua
          área; não têm acesso a consultas, prescrições ou exames.
        </p>
      </div>

      {ehMedico && editavel && (
        <FormularioAtribuicao acompanhamentoId={acompanhamento.id} atribuidos={parceiros} aoAtribuir={atualizar} />
      )}

      <Alerta tipo="erro">{erro}</Alerta>

      {parceiros.length === 0 ? (
        <EstadoVazio icone={Handshake} titulo="Nenhum parceiro atribuído">
          {ehMedico && editavel
            ? 'Use o formulário acima para atribuir um profissional a este tratamento.'
            : 'Os profissionais que colaboram neste tratamento aparecem aqui.'}
        </EstadoVazio>
      ) : (
        <ListaSuave className={ui.lista}>
          {parceiros.map((atribuicao) => (
            <li key={atribuicao.id} className={ui.itemLista}>
              <div className={ui.linhaComAcoes}>
                <div className={ui.pessoa}>
                  <Avatar nome={atribuicao.parceiro.nome} tipo="parceiro" />
                  <div>
                    <strong>{atribuicao.parceiro.nome}</strong>
                    <div className={estilos.meta}>
                      <span>{atribuicao.parceiro.profissao}</span>
                      <span>{atribuicao.parceiro.email}</span>
                      <span>Desde {formatarData(atribuicao.criado_em)}</span>
                    </div>
                  </div>
                </div>
                {ehMedico && (
                  <button
                    type="button"
                    className={cn(ui.botaoPerigo, ui.botaoPequeno)}
                    onClick={() => remover(atribuicao)}
                  >
                    <UserX size={14} aria-hidden="true" />
                    Remover
                  </button>
                )}
              </div>
            </li>
          ))}
        </ListaSuave>
      )}
    </div>
  )
}

function FormularioAtribuicao({ acompanhamentoId, atribuidos, aoAtribuir }) {
  const [contas, setContas] = useState(null)
  const [parceiroId, setParceiroId] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    listarContas('parceiro')
      .then(setContas)
      .catch((erroLista) => {
        setErro(mensagemDeErro(erroLista))
        setContas([])
      })
  }, [])

  // Já ocupa o lugar do formulário, para a lista não descer quando ele chegar
  if (contas === null) return <BlocoEsqueleto className="h-[6.9rem] rounded-raio-pequeno" />

  const idsAtribuidos = new Set(atribuidos.map((a) => a.parceiro.id))
  const disponiveis = contas.filter((conta) => conta.ativo && !idsAtribuidos.has(conta.id))

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      await atribuirParceiro(acompanhamentoId, Number(parceiroId))
      setParceiroId('')
      await aoAtribuir()
    } catch (erroAtribuicao) {
      setErro(mensagemDeErro(erroAtribuicao))
    } finally {
      setEnviando(false)
    }
  }

  if (disponiveis.length === 0) {
    return (
      <div className={estilos.pilha}>
        <p className={ui.ajuda}>
          {contas.length === 0
            ? 'Você ainda não cadastrou parceiros. '
            : 'Todos os parceiros ativos já estão neste acompanhamento. '}
          <Link to="/painel">Cadastrar parceiro no painel</Link>
        </p>
        <Alerta tipo="erro">{erro}</Alerta>
      </div>
    )
  }

  return (
    <form className={`${ui.formulario} ${estilos.formularioDestaque} animate-entrar`} onSubmit={aoEnviar}>
      <Alerta tipo="erro">{erro}</Alerta>
      <div className={ui.acoes} style={{ alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label htmlFor="atribuir-parceiro">Atribuir parceiro</label>
          <select id="atribuir-parceiro" value={parceiroId} onChange={(e) => setParceiroId(e.target.value)} required>
            <option value="">Selecione…</option>
            {disponiveis.map((conta) => (
              <option key={conta.id} value={conta.id}>
                {conta.nome} ({conta.profissao})
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={ui.botao} disabled={enviando || !parceiroId}>
          <UserPlus size={16} aria-hidden="true" />
          {enviando ? 'Atribuindo…' : 'Atribuir'}
        </button>
      </div>
    </form>
  )
}
