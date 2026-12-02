import { CircleCheck, Pencil, Plus, Search, Tags, Trash } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useConfirmar } from '../../../components/Confirmacao'
import {
  Alerta,
  BlocoEsqueleto,
  ErroCarregamento,
  EstadoVazio,
  Etiqueta,
  estilos as ui,
} from '../../../components/ui'
import { useAtualizacaoPeriodica } from '../../../hooks/useAtualizacaoPeriodica'
import { mensagemDeErro } from '../../../services/api/cliente'
import {
  excluirProcedimento,
  listarProcedimentos,
} from '../../../services/data/financeiro'
import { formatarMoeda } from '../../../utils/formatacao'
import { estilos } from '../estilosFinanceiro'
import { ModalProcedimento } from './ModalProcedimento'

/** Tabela de preços do médico: procedimentos, valores padrão e uso no histórico. */
export function TabelaPrecos({ versao = 0, aoAtualizar }) {
  const [textoBusca, setTextoBusca] = useState('')
  const [busca, setBusca] = useState('')
  const [modal, setModal] = useState(null) // { procedimento } ou { procedimento: null }
  const [erroAcao, setErroAcao] = useState('')
  const confirmar = useConfirmar()

  useEffect(() => {
    const temporizador = setTimeout(() => setBusca(textoBusca.trim()), 200)
    return () => clearTimeout(temporizador)
  }, [textoBusca])

  const { dados: procedimentos, erro, carregando, atualizar } = useAtualizacaoPeriodica(
    () => listarProcedimentos(busca ? { busca } : {}),
    undefined,
    [busca, versao],
    true,
  )

  const ativos = procedimentos?.filter((item) => item.ativo).length ?? 0

  async function remover(procedimento) {
    setErroAcao('')
    const resposta = await confirmar({
      titulo: 'Excluir procedimento?',
      mensagem: `"${procedimento.nome}" sai da tabela de preços. Procedimentos já usados em recebimentos não podem ser excluídos; nesse caso, desative-o.`,
      rotuloConfirmar: 'Excluir',
      rotuloCancelar: 'Voltar',
      perigo: true,
    })
    if (!resposta) return
    try {
      await excluirProcedimento(procedimento.id)
      atualizar()
      aoAtualizar?.()
    } catch (erroExclusao) {
      setErroAcao(mensagemDeErro(erroExclusao))
    }
  }

  return (
    <div className={estilos.gradePrecos}>
      <section className={ui.cartao} aria-labelledby="titulo-procedimentos">
        <div className={ui.cartaoCabecalho}>
          <div>
            <h2 id="titulo-procedimentos">Procedimentos</h2>
            <p className={ui.ajuda}>
              {procedimentos ? `${procedimentos.length} cadastrados · ${ativos} ativos` : 'Carregando…'}
            </p>
          </div>
          <button
            type="button"
            className={ui.botaoSecundario}
            onClick={() => setModal({ procedimento: null })}
          >
            <Plus size={16} aria-hidden="true" />
            Novo procedimento
          </button>
        </div>

        <div className={estilos.busca}>
          <Search size={16} className={estilos.iconeBusca} aria-hidden="true" />
          <label className="visualmente-oculto" htmlFor="busca-procedimentos">
            Buscar procedimentos
          </label>
          <input
            id="busca-procedimentos"
            type="search"
            value={textoBusca}
            onChange={(evento) => setTextoBusca(evento.target.value)}
            placeholder="Buscar por nome"
          />
        </div>

        <Alerta tipo="erro">{erroAcao}</Alerta>

        <div className="mt-3">
          {erro && !procedimentos ? (
            <ErroCarregamento erro={erro} />
          ) : carregando && !procedimentos ? (
            <ListaCarregando />
          ) : procedimentos.length === 0 ? (
            <EstadoVazio icone={Tags} titulo={busca ? 'Nenhum procedimento encontrado' : 'Tabela de preços vazia'}>
              {busca
                ? 'Ajuste a busca para encontrar o procedimento.'
                : 'Crie o primeiro procedimento para usá-lo nos lançamentos.'}
            </EstadoVazio>
          ) : (
            <ul className="m-0 list-none p-0">
              {procedimentos.map((item) => (
                <li key={item.id} className={`${estilos.itemPreco} ${item.ativo ? '' : 'opacity-60'}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{item.nome}</p>
                      {item.valor === 0 && <Etiqueta variante="primaria">Cortesia</Etiqueta>}
                      {!item.ativo && <Etiqueta>Inativo</Etiqueta>}
                    </div>
                    {item.descricao && (
                      <p className="mt-[0.15rem] text-[0.84rem] text-texto-suave">{item.descricao}</p>
                    )}
                    <p className="mt-[0.25rem] text-[0.78rem] text-texto-suave">
                      {item.duracao_minutos} min · {item.usos}{' '}
                      {item.usos === 1 ? 'lançamento' : 'lançamentos'}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className={estilos.preco}>{formatarMoeda(item.valor)}</p>
                    <p className="text-[0.75rem] text-texto-suave">
                      {item.valor === 0 ? 'sem cobrança' : 'valor padrão'}
                    </p>
                  </div>

                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className={estilos.acaoIcone}
                      onClick={() => setModal({ procedimento: item })}
                      title={`Editar ${item.nome}`}
                      aria-label={`Editar ${item.nome}`}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={`${estilos.acaoIcone} hover:bg-perigo-clara hover:text-perigo`}
                      onClick={() => remover(item)}
                      title={`Excluir ${item.nome}`}
                      aria-label={`Excluir ${item.nome}`}
                    >
                      <Trash size={15} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <aside className={ui.cartao} aria-labelledby="titulo-como-funciona">
        <div className={ui.cartaoCabecalho}>
          <h2 id="titulo-como-funciona">Como funciona</h2>
        </div>

        <ol className="m-0 list-none p-0">
          <li className={estilos.etapa}>
            <span className={estilos.etapaNumero} aria-hidden="true">1</span>
            <div>
              <p className="font-semibold">Valor padrão sugerido</p>
              <p className={ui.ajuda}>
                Ao lançar uma receita, o valor do procedimento já vem preenchido.
              </p>
            </div>
          </li>
          <li className={estilos.etapa}>
            <span className={estilos.etapaNumero} aria-hidden="true">2</span>
            <div>
              <p className="font-semibold">Ajuste caso a caso</p>
              <p className={ui.ajuda}>
                O valor pode ser alterado no lançamento, sem mudar a tabela padrão.
              </p>
            </div>
          </li>
          <li className={estilos.etapa}>
            <span className={estilos.etapaNumero} aria-hidden="true">3</span>
            <div>
              <p className="font-semibold">Histórico preservado</p>
              <p className={ui.ajuda}>
                Procedimentos já usados ficam no histórico: desative em vez de excluir.
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-4">
          <Alerta tipo="info">
            A tabela vale para novos lançamentos. Recebimentos já registrados mantêm o valor da época.
          </Alerta>
        </div>

        <div className="mt-4 flex items-center gap-[0.55rem] rounded-raio-pequeno bg-sucesso-clara px-[0.8rem] py-[0.65rem] text-[0.86rem] text-sucesso">
          <CircleCheck size={18} aria-hidden="true" />
          <span>
            {ativos} {ativos === 1 ? 'procedimento pronto' : 'procedimentos prontos'} para usar
          </span>
        </div>
      </aside>

      <ModalProcedimento
        aberto={Boolean(modal)}
        procedimento={modal?.procedimento ?? null}
        aoFechar={() => setModal(null)}
        aoSalvar={() => {
          atualizar()
          aoAtualizar?.()
        }}
      />
    </div>
  )
}

function ListaCarregando() {
  return (
    <div role="status">
      <span className="visualmente-oculto">Carregando os procedimentos</span>
      <div className="grid gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((linha) => (
          <div key={linha} className="flex items-center gap-4 border-t border-dashed border-borda py-4 first:border-t-0">
            <div className="grid flex-1 gap-2">
              <BlocoEsqueleto className="h-4 w-2/5" />
              <BlocoEsqueleto className="h-3 w-3/5" />
            </div>
            <BlocoEsqueleto className="h-5 w-24" />
            <BlocoEsqueleto className="size-8 rounded-raio-pequeno" />
          </div>
        ))}
      </div>
    </div>
  )
}
