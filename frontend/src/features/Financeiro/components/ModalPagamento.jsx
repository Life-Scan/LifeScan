import { CircleCheck } from 'lucide-react'
import { useState } from 'react'

import Modal from '../../../components/Modal'
import { Alerta, estilos as ui } from '../../../components/ui'
import { mensagemDeErro } from '../../../services/api/cliente'
import { registrarPagamento } from '../../../services/data/financeiro'
import { formatarMoeda } from '../../../utils/formatacao'
import { estilos } from '../estilosFinanceiro'
import { hojeIso, ROTULOS_FORMA } from '../utils'

const FORMAS = ['pix', 'cartao', 'dinheiro', 'transferencia', 'boleto', 'outro']

/** Confirma o recebimento de um lançamento em aberto. */
export function ModalPagamento({ recebimento, aoFechar, aoSalvar }) {
  return (
    <Modal
      aberto={Boolean(recebimento)}
      aoFechar={aoFechar}
      icone={CircleCheck}
      titulo="Registrar pagamento"
      descricao="O lançamento sai das contas em aberto e entra na receita do mês."
    >
      {recebimento && (
        <FormularioPagamento recebimento={recebimento} aoFechar={aoFechar} aoSalvar={aoSalvar} />
      )}
    </Modal>
  )
}

function FormularioPagamento({ recebimento, aoFechar, aoSalvar }) {
  const [forma, setForma] = useState('pix')
  const [data, setData] = useState(hojeIso())
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    setSalvando(true)
    try {
      await registrarPagamento(recebimento.id, { forma_pagamento: forma, pago_em: data })
      aoSalvar()
      aoFechar()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={enviar} aria-label="Registrar pagamento">
      <div className="rounded-raio-pequeno border border-borda bg-superficie-suave px-4 py-3">
        <p className="font-semibold">{recebimento.paciente.nome}</p>
        <p className="text-[0.85rem] text-texto-suave">
          {recebimento.procedimento.nome} · venceu em{' '}
          {recebimento.vencimento.split('-').reverse().join('/')}
        </p>
        <p className="mt-1 text-[1.2rem] font-[750] tabular-nums">{formatarMoeda(recebimento.valor)}</p>
      </div>

      <fieldset className="grid gap-[0.9rem] border-0 p-0" disabled={salvando}>
        <legend className="visualmente-oculto">Dados do pagamento</legend>

        <div className={ui.linhaCampos}>
          <div>
            <label htmlFor="pagamento-forma">Forma de pagamento</label>
            <select
              id="pagamento-forma"
              value={forma}
              onChange={(evento) => setForma(evento.target.value)}
              required
            >
              {FORMAS.map((item) => (
                <option key={item} value={item}>
                  {ROTULOS_FORMA[item]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pagamento-data">Data do pagamento</label>
            <input
              id="pagamento-data"
              type="date"
              value={data}
              max={hojeIso()}
              onChange={(evento) => setData(evento.target.value)}
              required
            />
            <span className={estilos.ajudaCampo}>Não pode ser uma data futura.</span>
          </div>
        </div>
      </fieldset>

      <Alerta tipo="erro">{erro}</Alerta>

      <div className={ui.acoes}>
        <button type="submit" className={ui.botao} disabled={salvando}>
          {salvando ? 'Registrando…' : 'Confirmar pagamento'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoFechar} disabled={salvando}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
