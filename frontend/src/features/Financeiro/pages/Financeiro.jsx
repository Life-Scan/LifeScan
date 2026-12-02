import { ChartColumn, Download, LayoutDashboard, Plus, Tags, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { estilos as paginas } from '../../../components/estilosPaginas'
import { Alerta, estilos as ui } from '../../../components/ui'
import { mensagemDeErro } from '../../../services/api/cliente'
import { listarTodosRecebimentos } from '../../../services/data/financeiro'
import { formatarDataSemHora } from '../../../utils/formatacao'
import { ModalRecebimento } from '../components/ModalRecebimento'
import { Recebimentos } from '../components/Recebimentos'
import { Relatorios } from '../components/Relatorios'
import { TabelaPrecos } from '../components/TabelaPrecos'
import { VisaoGeral } from '../components/VisaoGeral'
import { estilos } from '../estilosFinanceiro'
import { baixarCsv, ROTULOS_FORMA, SITUACOES } from '../utils'

const ABAS = [
  { id: 'visao', rotulo: 'Visão geral', icone: LayoutDashboard },
  { id: 'recebimentos', rotulo: 'Recebimentos', icone: Wallet },
  { id: 'precos', rotulo: 'Tabela de preços', icone: Tags },
  { id: 'relatorios', rotulo: 'Relatórios', icone: ChartColumn },
]

const IDS_ABAS = ABAS.map((aba) => aba.id)

/**
 * Financeiro do consultório (receita particular). Cada aba é uma visão do mesmo dado; a aba fica na
 * URL (?aba=recebimentos) para poder ser aberta e recarregada direto.
 */
export default function Financeiro() {
  const [parametros, setParametros] = useSearchParams()
  const abaDaUrl = parametros.get('aba')
  const aba = IDS_ABAS.includes(abaDaUrl) ? abaDaUrl : 'visao'
  const [filtroInicial, setFiltroInicial] = useState('')
  const [modalAberto, setModalAberto] = useState(false)
  const [versao, setVersao] = useState(0)
  const [exportando, setExportando] = useState(false)
  const [erroExportacao, setErroExportacao] = useState('')

  function abrirAba(id) {
    setFiltroInicial('')
    setParametros(id === 'visao' ? {} : { aba: id }, { replace: true })
  }

  function verAtrasados() {
    setFiltroInicial('atrasado')
    setParametros({ aba: 'recebimentos' }, { replace: true })
  }

  function atualizarTudo() {
    setVersao((atual) => atual + 1)
  }

  async function exportar() {
    setErroExportacao('')
    setExportando(true)
    try {
      const recebimentos = await listarTodosRecebimentos()
      const linhas = [
        ['Paciente', 'Procedimento', 'Competência', 'Vencimento', 'Valor (R$)', 'Situação', 'Forma de pagamento'],
        ...recebimentos.map((item) => [
          item.paciente.nome,
          item.procedimento.nome,
          formatarDataSemHora(item.competencia),
          formatarDataSemHora(item.vencimento),
          item.valor.toFixed(2).replace('.', ','),
          SITUACOES[item.situacao].rotulo,
          item.forma_pagamento ? ROTULOS_FORMA[item.forma_pagamento] : '',
        ]),
      ]
      baixarCsv('recebimentos-lifescan.csv', linhas)
    } catch (erro) {
      setErroExportacao(mensagemDeErro(erro, 'Não foi possível exportar os recebimentos.'))
    } finally {
      setExportando(false)
    }
  }

  return (
    <div className={estilos.pagina}>
      <header className={estilos.cabecalho}>
        <div className="min-w-0">
          <p className={ui.sobretitulo}>Gestão</p>
          <h1>Financeiro</h1>
          <p className="mt-1 max-w-[62ch] text-texto-suave">
            Acompanhe recebimentos, preços e resultados do consultório.
          </p>
        </div>

        <div className={`${estilos.acoesCabecalho} print:hidden`}>
          <button
            type="button"
            className={ui.botaoSecundario}
            onClick={exportar}
            disabled={exportando}
            title="Baixar todos os lançamentos em CSV"
          >
            <Download size={16} aria-hidden="true" />
            {exportando ? 'Exportando…' : 'Exportar'}
          </button>
          <button type="button" className={ui.botao} onClick={() => setModalAberto(true)}>
            <Plus size={16} aria-hidden="true" />
            Lançar receita
          </button>
        </div>
      </header>

      <Alerta tipo="erro">{erroExportacao}</Alerta>

      <div className={`${paginas.abas} mt-6 print:hidden`} role="tablist" aria-label="Seções do financeiro">
        {ABAS.map((item) => {
          const Icone = item.icone
          const ativa = aba === item.id
          return (
            <button
              key={item.id}
              id={`aba-${item.id}`}
              type="button"
              role="tab"
              aria-selected={ativa}
              aria-controls={`painel-${item.id}`}
              className={ativa ? paginas.abaAtiva : paginas.aba}
              onClick={() => abrirAba(item.id)}
            >
              <Icone size={16} aria-hidden="true" />
              {item.rotulo}
            </button>
          )
        })}
      </div>

      <div
        key={aba}
        id={`painel-${aba}`}
        role="tabpanel"
        aria-labelledby={`aba-${aba}`}
        className={estilos.conteudo}
      >
        {aba === 'visao' && (
          <VisaoGeral
            aoVerRecebimentos={() => abrirAba('recebimentos')}
            aoVerRelatorios={() => abrirAba('relatorios')}
            aoVerAtrasados={verAtrasados}
            versao={versao}
          />
        )}
        {aba === 'recebimentos' && (
          <Recebimentos filtroInicial={filtroInicial} versao={versao} aoAtualizar={atualizarTudo} />
        )}
        {aba === 'precos' && <TabelaPrecos versao={versao} aoAtualizar={atualizarTudo} />}
        {aba === 'relatorios' && <Relatorios versao={versao} />}
      </div>

      <ModalRecebimento
        aberto={modalAberto}
        aoFechar={() => setModalAberto(false)}
        aoSalvar={atualizarTudo}
      />
    </div>
  )
}
