import { UserPlus, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { cn } from '@/lib/utils'
import { mensagemDeErro } from '../api/cliente'
import { criarAcompanhamento, listarContas } from '../api/servicos'
import { Alerta, EsqueletoFormulario, EstadoVazio, estilos as ui } from './ui'

/**
 * Abre o acompanhamento de um paciente cadastrado. Fica no modal "Novo acompanhamento" da lista de
 * acompanhamentos (Acompanhamentos.jsx), que fecha e leva para o acompanhamento criado (aoCriar).
 */
export default function FormularioNovoAcompanhamento({ aoCriar, aoCancelar }) {
  const [disponiveis, setDisponiveis] = useState(null)
  const [formulario, setFormulario] = useState({ pacienteId: '', titulo: '', descricao: '' })
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    listarContas('paciente')
      // Cada paciente tem um único acompanhamento: só aparecem contas ativas ainda sem acompanhamento.
      // Não importa se o paciente já acessou o sistema.
      .then((contas) => setDisponiveis(contas.filter((conta) => conta.ativo && !conta.acompanhamento_id)))
      .catch((erroLista) => {
        setErro(mensagemDeErro(erroLista))
        setDisponiveis([])
      })
  }, [])

  const alterar = (campo) => (evento) => setFormulario((atual) => ({ ...atual, [campo]: evento.target.value }))

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      const acompanhamento = await criarAcompanhamento({
        paciente_id: Number(formulario.pacienteId),
        titulo: formulario.titulo,
        descricao: formulario.descricao.trim() || null,
      })
      aoCriar(acompanhamento.id)
    } catch (erroCriacao) {
      setErro(mensagemDeErro(erroCriacao))
      setEnviando(false)
    }
  }

  if (disponiveis === null) return <EsqueletoFormulario texto="Carregando pacientes…" />

  if (disponiveis.length === 0) {
    return erro ? (
      <Alerta tipo="erro">{erro}</Alerta>
    ) : (
      <EstadoVazio
        icone={Users}
        titulo="Nenhum paciente disponível"
        acao={
          <Link to="/painel" className={ui.botao}>
            <UserPlus size={16} aria-hidden="true" />
            Cadastrar paciente no Painel
          </Link>
        }
      >
        Todos os seus pacientes já têm acompanhamento, ou você ainda não cadastrou nenhum.
      </EstadoVazio>
    )
  }

  return (
    <form className={cn(ui.formulario, 'animate-entrar')} onSubmit={aoEnviar}>
      <Alerta tipo="erro">{erro}</Alerta>
      <div>
        <label htmlFor="novo-acompanhamento-paciente">Paciente</label>
        <select id="novo-acompanhamento-paciente" value={formulario.pacienteId} onChange={alterar('pacienteId')} required>
          <option value="">Selecione…</option>
          {disponiveis.map((paciente) => (
            <option key={paciente.id} value={paciente.id}>
              {paciente.nome} ({paciente.email})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="novo-acompanhamento-titulo">Título</label>
        <input
          id="novo-acompanhamento-titulo"
          placeholder="Ex.: Controle da hipertensão"
          value={formulario.titulo}
          onChange={alterar('titulo')}
          required
          minLength={3}
          maxLength={150}
        />
      </div>
      <div>
        <label htmlFor="novo-acompanhamento-descricao">Descrição (opcional)</label>
        <textarea id="novo-acompanhamento-descricao" value={formulario.descricao} onChange={alterar('descricao')} />
      </div>
      <div className={ui.acoes}>
        <button type="submit" className={ui.botao} disabled={enviando}>
          {enviando ? 'Abrindo…' : 'Abrir acompanhamento'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoCancelar} disabled={enviando}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
