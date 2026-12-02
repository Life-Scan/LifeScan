import { Tags } from 'lucide-react'
import { useState } from 'react'

import Modal from '../../../components/Modal'
import { Alerta, estilos as ui } from '../../../components/ui'
import { mensagemDeErro } from '../../../services/api/cliente'
import { atualizarProcedimento, criarProcedimento } from '../../../services/data/financeiro'
import { estilos } from '../estilosFinanceiro'
import { paraCampoValor, paraNumero } from '../utils'

/** Janela de cadastro e edição de um item da tabela de preços. */
export function ModalProcedimento({ procedimento, aberto, aoFechar, aoSalvar }) {
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      icone={Tags}
      titulo={procedimento ? 'Editar procedimento' : 'Novo procedimento'}
      descricao="O valor padrão é sugerido no lançamento e pode ser ajustado caso a caso."
    >
      <FormularioProcedimento
        procedimento={procedimento}
        aoFechar={aoFechar}
        aoSalvar={aoSalvar}
      />
    </Modal>
  )
}

function FormularioProcedimento({ procedimento, aoFechar, aoSalvar }) {
  const [nome, setNome] = useState(procedimento?.nome ?? '')
  const [descricao, setDescricao] = useState(procedimento?.descricao ?? '')
  const [valor, setValor] = useState(
    procedimento ? paraCampoValor(procedimento.valor) : '0,00',
  )
  const [duracao, setDuracao] = useState(String(procedimento?.duracao_minutos ?? 30))
  const [ativo, setAtivo] = useState(procedimento?.ativo ?? true)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    const valorNumerico = paraNumero(valor)
    const duracaoNumerica = Number(duracao)
    if (!Number.isFinite(valorNumerico) || valorNumerico < 0) {
      setErro('Informe um valor válido (zero ou mais).')
      return
    }
    if (!Number.isInteger(duracaoNumerica) || duracaoNumerica < 5 || duracaoNumerica > 600) {
      setErro('A duração deve ficar entre 5 e 600 minutos.')
      return
    }

    const dados = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      valor: valorNumerico,
      duracao_minutos: duracaoNumerica,
      ...(procedimento ? { ativo } : {}),
    }

    setSalvando(true)
    try {
      if (procedimento) {
        await atualizarProcedimento(procedimento.id, dados)
      } else {
        await criarProcedimento(dados)
      }
      aoSalvar()
      aoFechar()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={enviar} aria-label="Procedimento">
      <fieldset className="grid gap-[0.9rem] border-0 p-0" disabled={salvando}>
        <legend className="visualmente-oculto">Dados do procedimento</legend>

        <div>
          <label htmlFor="procedimento-nome">Nome</label>
          <input
            id="procedimento-nome"
            type="text"
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            maxLength={120}
            placeholder="Ex.: Consulta inicial"
            required
          />
        </div>

        <div>
          <label htmlFor="procedimento-descricao">
            Descrição <span className="font-normal text-texto-suave">(opcional)</span>
          </label>
          <input
            id="procedimento-descricao"
            type="text"
            value={descricao}
            onChange={(evento) => setDescricao(evento.target.value)}
            maxLength={255}
            placeholder="O que está incluído neste procedimento"
          />
        </div>

        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor="procedimento-valor">Valor padrão</label>
            <input
              id="procedimento-valor"
              type="text"
              inputMode="decimal"
              value={valor}
              onChange={(evento) => setValor(evento.target.value)}
              aria-describedby="ajuda-procedimento-valor"
              required
            />
            <span id="ajuda-procedimento-valor" className={estilos.ajudaCampo}>
              Em reais. Use zero para cortesia (ex.: retorno).
            </span>
          </div>

          <div>
            <label htmlFor="procedimento-duracao">Duração (minutos)</label>
            <input
              id="procedimento-duracao"
              type="number"
              min={5}
              max={600}
              step={5}
              value={duracao}
              onChange={(evento) => setDuracao(evento.target.value)}
              required
            />
          </div>
        </div>

        {procedimento && (
          <label className="flex cursor-pointer items-center gap-2 text-[0.9rem] font-semibold">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(evento) => setAtivo(evento.target.checked)}
              className="size-4 accent-primaria"
            />
            Ativo na tabela de preços
          </label>
        )}
      </fieldset>

      <Alerta tipo="erro">{erro}</Alerta>

      <div className={ui.acoes}>
        <button type="submit" className={ui.botao} disabled={salvando}>
          {salvando ? 'Salvando…' : procedimento ? 'Salvar alterações' : 'Criar procedimento'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoFechar} disabled={salvando}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
