import { Pencil, Plus, Stethoscope, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { mensagemDeErro } from '../../api/cliente'
import { editarConsulta, excluirConsulta, registrarConsulta } from '../../api/servicos'
import { CampoDataHora } from '../../components/CamposMascarados'
import { useConfirmar } from '../../components/Confirmacao'
import ListaSuave from '../../components/ListaSuave'
import Modal from '../../components/Modal'
import { Alerta, EstadoVazio, Etiqueta, IconeTipo, estilos as ui } from '../../components/ui'
import { cn } from '@/lib/utils'
import {
  ROTULOS_TIPO_CONSULTA,
  campoDataHoraParaIso,
  formatarDataHora,
  paraCampoDataHora,
} from '../../utils/formatacao'
import { estilos } from './estilosAcompanhamento'

const prescricaoVazia = () => ({ descricao: '', dosagem: '', instrucoes: '' })

export default function AbaConsultas({ consultas, acompanhamento, ehMedico, editavel, atualizar }) {
  const confirmar = useConfirmar()
  const [modalConsulta, setModalConsulta] = useState(null) // null | { modo: 'criar' } | { modo: 'editar', consulta }
  const [excluindoId, setExcluindoId] = useState(null)
  const [erroLista, setErroLista] = useState('')

  async function remover(consulta) {
    const ok = await confirmar({
      titulo: 'Excluir consulta',
      mensagem: `Excluir o registro de ${ROTULOS_TIPO_CONSULTA[consulta.tipo]} de ${formatarDataHora(consulta.data)} e suas prescrições?`,
      rotuloConfirmar: 'Excluir',
      perigoso: true,
    })
    if (!ok) return
    setErroLista('')
    setExcluindoId(consulta.id)
    try {
      await excluirConsulta(acompanhamento.id, consulta.id)
      await atualizar()
    } catch (erro) {
      setErroLista(mensagemDeErro(erro))
    } finally {
      setExcluindoId(null)
    }
  }

  return (
    <div className={estilos.pilha}>
      <div className={ui.cartaoCabecalho} style={{ marginBottom: 0 }}>
        <h2 className={ui.tituloComIcone}>
          <IconeTipo tipo="consulta">
            <Stethoscope size={16} />
          </IconeTipo>
          Consultas e retornos
        </h2>
        {ehMedico && editavel && (
          <button type="button" className={ui.botao} onClick={() => setModalConsulta({ modo: 'criar' })}>
            <Plus size={16} aria-hidden="true" />
            Registrar consulta
          </button>
        )}
      </div>

      <Modal
        aberto={modalConsulta !== null}
        aoFechar={() => setModalConsulta(null)}
        icone={Stethoscope}
        titulo={modalConsulta?.modo === 'editar' ? 'Editar consulta' : 'Registrar consulta'}
        largura="grande"
      >
        {modalConsulta && (
          <FormularioConsulta
            key={modalConsulta.modo === 'editar' ? `editar-${modalConsulta.consulta.id}` : 'criar'}
            acompanhamentoId={acompanhamento.id}
            consultaInicial={modalConsulta.consulta}
            aoConcluir={async () => {
              setModalConsulta(null)
              await atualizar()
            }}
            aoCancelar={() => setModalConsulta(null)}
          />
        )}
      </Modal>

      <Alerta tipo="erro">{erroLista}</Alerta>

      {consultas.length === 0 ? (
        <EstadoVazio icone={Stethoscope} titulo="Nenhuma consulta registrada">
          As consultas e os retornos aparecem aqui, com as prescrições de cada um.
        </EstadoVazio>
      ) : (
        <ListaSuave className={ui.lista}>
          {consultas.map((consulta) => (
            <li key={consulta.id} className={ui.itemListaConsulta}>
              <div className={ui.cabecalhoItem}>
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{formatarDataHora(consulta.data)}</strong>
                  <Etiqueta variante={consulta.tipo === 'retorno' ? 'info' : 'primaria'}>
                    {ROTULOS_TIPO_CONSULTA[consulta.tipo]}
                  </Etiqueta>
                </div>
                {ehMedico && editavel && (
                  <div className={ui.acoes}>
                    <button
                      type="button"
                      className={cn(ui.botaoSecundario, ui.botaoPequeno)}
                      onClick={() => setModalConsulta({ modo: 'editar', consulta })}
                      disabled={excluindoId === consulta.id}
                    >
                      <Pencil size={13} aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      className={cn(ui.botaoPerigo, ui.botaoPequeno)}
                      onClick={() => remover(consulta)}
                      disabled={excluindoId === consulta.id}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      {excluindoId === consulta.id ? 'Excluindo…' : 'Excluir'}
                    </button>
                  </div>
                )}
              </div>
              {consulta.anotacoes && <p className={estilos.texto}>{consulta.anotacoes}</p>}
              {consulta.prescricoes.length > 0 && (
                <div className={estilos.prescricoes}>
                  <h3>Prescrições</h3>
                  <ul>
                    {consulta.prescricoes.map((p) => (
                      <li key={p.id}>
                        <strong>{p.descricao}</strong>
                        {p.dosagem && <span> · {p.dosagem}</span>}
                        {p.instrucoes && <div className={ui.ajuda}>{p.instrucoes}</div>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ListaSuave>
      )}
    </div>
  )
}

function FormularioConsulta({ acompanhamentoId, consultaInicial, aoConcluir, aoCancelar }) {
  const editando = Boolean(consultaInicial)
  const [tipo, setTipo] = useState(consultaInicial?.tipo ?? 'consulta')
  const [data, setData] = useState(() =>
    consultaInicial ? paraCampoDataHora(new Date(consultaInicial.data)) : paraCampoDataHora(new Date()),
  )
  const [anotacoes, setAnotacoes] = useState(consultaInicial?.anotacoes ?? '')
  const [prescricoes, setPrescricoes] = useState(() =>
    consultaInicial?.prescricoes?.length
      ? consultaInicial.prescricoes.map((p) => ({
          descricao: p.descricao,
          dosagem: p.dosagem ?? '',
          instrucoes: p.instrucoes ?? '',
        }))
      : [],
  )
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  const alterarPrescricao = (indice, campo, valor) =>
    setPrescricoes((atuais) => atuais.map((p, i) => (i === indice ? { ...p, [campo]: valor } : p)))

  async function aoEnviar(evento) {
    evento.preventDefault()
    setErro('')
    setEnviando(true)
    const payload = {
      tipo,
      data: campoDataHoraParaIso(data),
      anotacoes: anotacoes.trim() || null,
      prescricoes: prescricoes
        .filter((p) => p.descricao.trim())
        .map((p) => ({
          descricao: p.descricao.trim(),
          dosagem: p.dosagem.trim() || null,
          instrucoes: p.instrucoes.trim() || null,
        })),
    }
    try {
      if (editando) {
        await editarConsulta(acompanhamentoId, consultaInicial.id, payload)
      } else {
        await registrarConsulta(acompanhamentoId, payload)
      }
      await aoConcluir()
    } catch (erroEnvio) {
      setErro(mensagemDeErro(erroEnvio))
      setEnviando(false)
    }
  }

  return (
    <form className={ui.formulario} onSubmit={aoEnviar}>
      <Alerta tipo="erro">{erro}</Alerta>
      <div className={ui.linhaCampos}>
        <div>
          <label htmlFor="consulta-tipo">Tipo</label>
          <select id="consulta-tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="consulta">Consulta</option>
            <option value="retorno">Retorno</option>
          </select>
        </div>
        <div>
          <label htmlFor="consulta-data">Data e hora</label>
          <CampoDataHora id="consulta-data" value={data} onChange={setData} required />
        </div>
      </div>
      <div>
        <label htmlFor="consulta-anotacoes">Anotações</label>
        <textarea
          id="consulta-anotacoes"
          value={anotacoes}
          onChange={(e) => setAnotacoes(e.target.value)}
          placeholder="Queixas, exame físico, conduta…"
        />
      </div>

      <fieldset className={estilos.grupoPrescricoes}>
        <legend>Prescrições</legend>
        {prescricoes.length === 0 && <p className={ui.ajuda}>Nenhuma prescrição adicionada.</p>}
        {prescricoes.map((prescricao, indice) => (
          <div key={indice} className={estilos.linhaPrescricao}>
            <div>
              <label htmlFor={`presc-desc-${indice}`}>Medicamento / orientação</label>
              <input
                id={`presc-desc-${indice}`}
                value={prescricao.descricao}
                onChange={(e) => alterarPrescricao(indice, 'descricao', e.target.value)}
                placeholder="Ex.: Losartana 50 mg"
                required
                minLength={2}
                maxLength={255}
              />
            </div>
            <div>
              <label htmlFor={`presc-dos-${indice}`}>Dosagem</label>
              <input
                id={`presc-dos-${indice}`}
                value={prescricao.dosagem}
                onChange={(e) => alterarPrescricao(indice, 'dosagem', e.target.value)}
                placeholder="1 comp/dia"
                maxLength={120}
              />
            </div>
            <div>
              <label htmlFor={`presc-inst-${indice}`}>Instruções</label>
              <input
                id={`presc-inst-${indice}`}
                value={prescricao.instrucoes}
                onChange={(e) => alterarPrescricao(indice, 'instrucoes', e.target.value)}
                placeholder="Pela manhã"
              />
            </div>
            <button
              type="button"
              className={cn(ui.botaoPerigo, ui.botaoPequeno)}
              onClick={() => setPrescricoes((atuais) => atuais.filter((_, i) => i !== indice))}
            >
              Remover
            </button>
          </div>
        ))}
        <button
          type="button"
          className={cn(ui.botaoSecundario, ui.botaoPequeno)}
          onClick={() => setPrescricoes((atuais) => [...atuais, prescricaoVazia()])}
        >
          + Adicionar prescrição
        </button>
      </fieldset>

      <div className={ui.acoes}>
        <button type="submit" className={ui.botao} disabled={enviando}>
          {enviando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Salvar consulta'}
        </button>
        <button type="button" className={ui.botaoSecundario} onClick={aoCancelar} disabled={enviando}>
          Cancelar
        </button>
      </div>
    </form>
  )
}
