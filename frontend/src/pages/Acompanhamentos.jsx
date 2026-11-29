import { Plus, Route } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'

import { obterPagina } from '../api/servicos'
import FormularioNovoAcompanhamento from '../components/FormularioNovoAcompanhamento'
import Modal from '../components/Modal'
import Paginacao from '../components/Paginacao'
import { Avatar, ErroCarregamento, EsqueletoLista, EstadoVazio, Etiqueta, Faixa, estilos as ui } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useAtualizacaoPeriodica } from '../hooks/useAtualizacaoPeriodica'
import { ROTULOS_PASSO, formatarData } from '../utils/formatacao'
import { estilos } from './estilosPaginas'

export default function Acompanhamentos() {
  const { ehMedico, ehParceiro } = useAuth()
  const [pagina, setPagina] = useState(1)
  // O modal "Novo acompanhamento" fica na URL (?novo): /acompanhamentos/novo redireciona para cá com ele
  // aberto, e o voltar do navegador fecha o modal
  const [parametros, setParametros] = useSearchParams()
  const novoAberto = ehMedico && parametros.has('novo')
  const { dados, erro, carregando } = useAtualizacaoPeriodica(() => obterPagina('/follow-ups', { pagina }), undefined, [pagina])
  const acompanhamentos = dados?.itens
  useEffect(() => { if (dados) setPagina(dados.pagina) }, [dados?.pagina])

  return (
    <div className={estilos.pilha}>
      <Faixa como="header" aria-labelledby="titulo-acompanhamentos">
        <div className={estilos.faixaTopo}>
          <div>
            <p className={ui.sobretituloFaixa}>Cuidado</p>
            <h1 id="titulo-acompanhamentos" className={estilos.tituloFaixa}>
              {ehMedico ? 'Acompanhamentos' : ehParceiro ? 'Pacientes' : 'Meu acompanhamento'}
            </h1>
            <p className={estilos.subtituloFaixa}>
              {ehMedico
                ? 'Acompanhe o tratamento de cada paciente.'
                : ehParceiro
                  ? 'Pacientes em cujo tratamento o médico incluiu você.'
                  : 'O acompanhamento do seu tratamento com o seu médico.'}
            </p>
          </div>
          {ehMedico && (
            <button type="button" className={ui.botaoFaixaPrimario} onClick={() => setParametros({ novo: '' })}>
              <Plus size={16} aria-hidden="true" />
              Novo acompanhamento
            </button>
          )}
        </div>
      </Faixa>

      <Modal
        aberto={novoAberto}
        aoFechar={() => setParametros({}, { replace: true })}
        icone={Route}
        titulo="Novo acompanhamento"
        descricao="Abra o acompanhamento de tratamento de um paciente cadastrado."
      >
        <FormularioNovoAcompanhamento aoCancelar={() => setParametros({}, { replace: true })} />
      </Modal>

      <ErroCarregamento erro={erro} />
      {carregando && !acompanhamentos && <EsqueletoLista avatar texto="Carregando acompanhamentos…" />}
      {acompanhamentos?.length === 0 && (
        <EstadoVazio
          icone={Route}
          titulo={ehMedico ? 'Nenhum acompanhamento aberto' : ehParceiro ? 'Nenhum paciente atribuído' : 'Nenhum acompanhamento ainda'}
        >
          {ehMedico ? (
            <>
              Cadastre um paciente no <Link to="/painel">Painel</Link> e abra o acompanhamento dele em &quot;Novo
              acompanhamento&quot;.
            </>
          ) : ehParceiro ? (
            'Quando um médico atribuir você a um tratamento, o paciente aparece aqui.'
          ) : (
            'Seu médico ainda não abriu um acompanhamento para você.'
          )}
        </EstadoVazio>
      )}
      {acompanhamentos?.length > 0 && (
        <ul className={ui.lista}>
          {acompanhamentos.map((acompanhamento) => (
            <li key={acompanhamento.id} className={ui.itemLista}>
              <div className={ui.cabecalhoItem}>
                <div className={ui.pessoa}>
                  <Avatar nome={acompanhamento.paciente.nome} />
                  <div>
                    <Link to={`/acompanhamentos/${acompanhamento.id}`} className={estilos.linkItem}>
                      {ehParceiro ? acompanhamento.paciente.nome : acompanhamento.titulo}
                    </Link>
                    <div className={estilos.meta}>
                      {ehParceiro && <span>{acompanhamento.titulo}</span>}
                      <span>{ehMedico ? acompanhamento.paciente.nome : `Médico(a): ${acompanhamento.medico.nome}`}</span>
                      <span>Aberto em {formatarData(acompanhamento.criado_em)}</span>
                      <span>Atualizado em {formatarData(acompanhamento.atualizado_em)}</span>
                    </div>
                  </div>
                </div>
                <div className={ui.acoes}>
                  <Etiqueta variante="primaria">Passo: {ROTULOS_PASSO[acompanhamento.passo_atual]}</Etiqueta>
                  {acompanhamento.status === 'encerrada' && <Etiqueta>Encerrada</Etiqueta>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Paginacao dados={dados} aoMudar={setPagina} carregando={carregando} />
    </div>
  )
}
