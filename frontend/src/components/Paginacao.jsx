import { useRef } from 'react'

import { trocarConteudo } from '../utils/movimento'
import { estilos as ui } from './ui'

/** Anterior/Próxima de uma lista do servidor. Fica dentro do mesmo elemento que a lista, depois dela. */
export default function Paginacao({ dados, aoMudar, carregando = false }) {
  const nav = useRef(null)
  if (!dados || dados.paginas <= 1) return null

  // A lista esvazia até a página nova chegar: a área segura a altura e a tela volta ao começo dela
  function mudar(pagina) {
    trocarConteudo(nav.current?.parentElement)
    aoMudar(pagina)
  }

  return (
    <nav ref={nav} aria-label="Paginação" className={ui.acoes} style={{ marginTop: '1rem', justifyContent: 'space-between' }}>
      <button type="button" className={ui.botaoSecundario} disabled={carregando || dados.pagina <= 1} onClick={() => mudar(dados.pagina - 1)}>Anterior</button>
      <span role="status" className={ui.ajuda}>Página {dados.pagina} de {dados.paginas} · {dados.total} registros</span>
      <button type="button" className={ui.botaoSecundario} disabled={carregando || dados.pagina >= dados.paginas} onClick={() => mudar(dados.pagina + 1)}>Próxima</button>
    </nav>
  )
}
