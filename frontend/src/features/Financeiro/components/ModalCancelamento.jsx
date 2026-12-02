import { CircleX } from 'lucide-react'
import { useState } from 'react'

import Modal from '../../../components/Modal'
import { Alerta, estilos as ui } from '../../../components/ui'
import { mensagemDeErro } from '../../../services/api/cliente'
import { cancelarRecebimento } from '../../../services/data/financeiro'
import { formatarDataSemHora, formatarMoeda } from '../../../utils/formatacao'
import { estilos } from '../estilosFinanceiro'

/** Confirma o cancelamento de um recebimento em aberto, com motivo opcional. */
export function ModalCancelamento({ recebimento, aoFechar, aoSalvar }) {
  return (
    <Modal
      aberto={Boolean(recebimento)}
      aoFechar={aoFechar}
      icone={CircleX}
      titulo="Cancelar recebimento?"
      descricao="O lançamento sai das contas a receber e do relatório. Esta ação não pode ser desfeita."
    >
      {recebimento && (
        <FormularioCancelamento recebimento={recebimento} aoFechar={aoFechar} aoSalvar={aoSalvar} />
      )}
    </Modal>
  )
}

function FormularioCancelamento({ recebimento, aoFechar, aoSalvar }) {
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function enviar(evento) {
    evento.preventDefault()
    setErro('')
    setSalvando(true)
    try {
      await cancelarRecebimento(recebimento.id, motivo.trim())
      aoSalvar()
      aoFechar()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={enviar} aria-label="Cancelar recebimento">
      <div className="rounded-raio-pequeno border border-borda bg-superficie-suave px-4 py-3">
        <p className="font-semibold">{recebimento.paciente.nome}</p>
        <p className="text-[0.85rem] text-texto-suave">
          {recebimento.procedimento.nome} · vence em {formatarDataSemHora(recebimento.vencimento)}
        </p>
        <p className="mt-1 text-[1.2rem] font-[750] tabular-nums">{formatarMoeda(recebimento.valor)}</p>
      </div>

      <fieldset className="grid gap-[0.35rem] border-0 p-0" disabled={salvando}>
        <label htmlFor="cancelamento-motivo">
          Motivo do cancelamento <span className="font-normal text-texto-suave">(opcional)</span>
        </label>
        <textarea
          id="cancelamento-motivo"
          rows={3}
          maxLength={255}
          value={motivo}
          onChange={(evento) => setMotivo(evento.target.value)}
          placeholder="Ex.: consulta desmarcada ou lançamento duplicado."
        />
        <span className={estilos.ajudaCampo}>Fica registrado no lançamento para consulta futura.</span>
      </fieldset>

      <Alerta tipo="erro">{erro}</Alerta>

      <div className={ui.acoes}>
        <button type="submit" className={ui.botaoPerigoSolido} disabled={salvando}>
          {salvando ? 'Cancelando…' : 'Confirmar cancelamento'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoFechar} disabled={salvando}>
          Voltar
        </button>
      </div>
    </form>
  )
}
