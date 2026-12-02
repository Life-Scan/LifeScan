import { Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'

import Modal from '../../../components/Modal'
import { Alerta, estilos as ui } from '../../../components/ui'
import { mensagemDeErro } from '../../../services/api/cliente'
import {
  criarRecebimento,
  listarPacientesCobraveis,
  listarProcedimentos,
} from '../../../services/data/financeiro'
import { estilos } from '../estilosFinanceiro'
import { hojeIso, mesAtualCampo, paraCampoValor, paraNumero, ROTULOS_FORMA } from '../utils'

const FORMAS = ['pix', 'cartao', 'dinheiro', 'transferencia', 'boleto', 'outro']

/** Janela de lançamento manual de uma receita. O conteúdo remonta a cada abertura. */
export function ModalRecebimento({ aberto, aoFechar, aoSalvar }) {
  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      icone={Wallet}
      titulo="Lançar receita"
      descricao="Registre um recebimento manual do consultório."
    >
      <FormularioRecebimento aoFechar={aoFechar} aoSalvar={aoSalvar} />
    </Modal>
  )
}

function FormularioRecebimento({ aoFechar, aoSalvar }) {
  const [pacientes, setPacientes] = useState(null)
  const [procedimentos, setProcedimentos] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [form, setForm] = useState({
    paciente_id: '',
    procedimento_id: '',
    valor: '',
    competencia: mesAtualCampo(),
    vencimento: hojeIso(),
    situacao: 'pendente',
    forma_pagamento: 'pix',
    observacao: '',
  })

  useEffect(() => {
    let ativo = true
    Promise.all([listarPacientesCobraveis(), listarProcedimentos({ ativo: true })])
      .then(([listaPacientes, listaProcedimentos]) => {
        if (!ativo) return
        setPacientes(listaPacientes)
        setProcedimentos(listaProcedimentos)
        const primeiroProcedimento = listaProcedimentos[0]
        setForm((atual) => ({
          ...atual,
          paciente_id: atual.paciente_id || listaPacientes[0]?.id || '',
          procedimento_id: atual.procedimento_id || primeiroProcedimento?.id || '',
          valor: atual.valor || (primeiroProcedimento ? paraCampoValor(primeiroProcedimento.valor) : ''),
        }))
      })
      .catch((erroBusca) => {
        if (ativo) setErro(mensagemDeErro(erroBusca))
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [])

  function alterar(campo, valor) {
    setForm((atual) => ({ ...atual, [campo]: valor }))
  }

  function escolherProcedimento(valor) {
    const procedimento = procedimentos?.find((item) => String(item.id) === String(valor))
    setForm((atual) => ({
      ...atual,
      procedimento_id: valor,
      valor: procedimento ? paraCampoValor(procedimento.valor) : atual.valor,
    }))
  }

  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    const valor = paraNumero(form.valor)
    if (!Number.isFinite(valor) || valor <= 0) {
      setErro('Informe um valor maior que zero.')
      return
    }
    const pago = form.situacao === 'pago'
    setSalvando(true)
    try {
      await criarRecebimento({
        paciente_id: Number(form.paciente_id),
        procedimento_id: Number(form.procedimento_id),
        competencia: `${form.competencia}-01`,
        vencimento: form.vencimento,
        valor,
        status: form.situacao,
        ...(pago ? { forma_pagamento: form.forma_pagamento } : {}),
        observacao: form.observacao.trim() || null,
      })
      aoSalvar()
      aoFechar()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) {
    return <p className={ui.ajuda}>Carregando pacientes e procedimentos…</p>
  }

  const semPacientes = !pacientes?.length
  const semProcedimentos = !procedimentos?.length
  const bloqueado = salvando || semPacientes || semProcedimentos

  return (
    <form className={ui.formulario} onSubmit={enviar} aria-label="Lançar receita">
      <fieldset className="grid gap-[0.9rem] border-0 p-0" disabled={salvando}>
        <legend className="visualmente-oculto">Dados do recebimento</legend>

        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor="lancamento-paciente">Paciente</label>
            <select
              id="lancamento-paciente"
              value={form.paciente_id}
              onChange={(evento) => alterar('paciente_id', evento.target.value)}
              required
            >
              {semPacientes && <option value="">Nenhum paciente ativo</option>}
              {pacientes?.map((paciente) => (
                <option key={paciente.id} value={paciente.id}>
                  {paciente.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lancamento-procedimento">Procedimento</label>
            <select
              id="lancamento-procedimento"
              value={form.procedimento_id}
              onChange={(evento) => escolherProcedimento(evento.target.value)}
              required
            >
              {semProcedimentos && <option value="">Nenhum procedimento ativo</option>}
              {procedimentos?.map((procedimento) => (
                <option key={procedimento.id} value={procedimento.id}>
                  {procedimento.nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor="lancamento-valor">Valor</label>
            <input
              id="lancamento-valor"
              type="text"
              inputMode="decimal"
              value={form.valor}
              onChange={(evento) => alterar('valor', evento.target.value)}
              placeholder="350,00"
              aria-describedby="ajuda-valor"
              required
            />
            <span id="ajuda-valor" className={estilos.ajudaCampo}>
              Em reais. Pode ser diferente da tabela de preços.
            </span>
          </div>

          <div>
            <label htmlFor="lancamento-competencia">Competência</label>
            <input
              id="lancamento-competencia"
              type="month"
              value={form.competencia}
              onChange={(evento) => alterar('competencia', evento.target.value)}
              required
            />
          </div>
        </div>

        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor="lancamento-vencimento">Vencimento</label>
            <input
              id="lancamento-vencimento"
              type="date"
              value={form.vencimento}
              onChange={(evento) => alterar('vencimento', evento.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="lancamento-forma">Forma de pagamento</label>
            <select
              id="lancamento-forma"
              value={form.forma_pagamento}
              onChange={(evento) => alterar('forma_pagamento', evento.target.value)}
              disabled={form.situacao !== 'pago'}
            >
              {FORMAS.map((forma) => (
                <option key={forma} value={forma}>
                  {ROTULOS_FORMA[forma]}
                </option>
              ))}
            </select>
            <span className={estilos.ajudaCampo}>
              {form.situacao === 'pago' ? 'Usada no recibo e nos relatórios.' : 'Escolhida ao registrar o pagamento.'}
            </span>
          </div>
        </div>

        <fieldset className="m-0 grid gap-[0.35rem] border-0 p-0">
          <legend className={estilos.rotuloCampo}>Situação</legend>
          <div className={estilos.segmentado} role="group" aria-label="Situação do lançamento">
            <button
              type="button"
              className={estilos.segmento}
              aria-pressed={form.situacao === 'pendente'}
              onClick={() => alterar('situacao', 'pendente')}
            >
              Pendente
            </button>
            <button
              type="button"
              className={estilos.segmento}
              aria-pressed={form.situacao === 'pago'}
              onClick={() => alterar('situacao', 'pago')}
            >
              Pago
            </button>
          </div>
        </fieldset>

        <div>
          <label htmlFor="lancamento-observacao">
            Observação <span className="font-normal text-texto-suave">(opcional)</span>
          </label>
          <textarea
            id="lancamento-observacao"
            rows={3}
            maxLength={255}
            value={form.observacao}
            onChange={(evento) => alterar('observacao', evento.target.value)}
            placeholder="Ex.: valor combinado com desconto para retorno."
          />
        </div>
      </fieldset>

      {semPacientes && (
        <Alerta tipo="alerta">
          Nenhum paciente ativo. Cadastre um paciente antes de lançar uma receita.
        </Alerta>
      )}
      {semProcedimentos && (
        <Alerta tipo="alerta">
          Nenhum procedimento ativo. Cadastre um na aba <strong>Tabela de preços</strong> antes de lançar.
        </Alerta>
      )}
      <Alerta tipo="erro">{erro}</Alerta>

      <div className={ui.acoes}>
        <button type="submit" className={ui.botao} disabled={bloqueado}>
          {salvando ? 'Salvando…' : 'Salvar lançamento'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoFechar} disabled={salvando}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
