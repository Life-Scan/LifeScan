import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import Layout from './components/Layout'
import RotaProtegida from './components/RotaProtegida'
import { RotasAcessoVisitante } from './components/TelaAcesso'
import { useAuth } from './context/AuthContext'
import DefinirSenha from './pages/DefinirSenha'
import EsqueciSenha from './pages/EsqueciSenha'
import Acompanhamento from './pages/acompanhamento/Acompanhamento'
import Acompanhamentos from './pages/Acompanhamentos'
import Login from './pages/Login'
import NaoEncontrada from './pages/NaoEncontrada'
import Painel from './pages/Painel'

// Só o médico usa: fora do bundle inicial. O Suspense fica no Layout.
const Usuarios = lazy(() => import('./pages/Usuarios'))

/** Login e "esqueci minha senha": quem já está logado vai direto para o painel. */
function SomenteVisitante({ children }) {
  const { usuario, carregando } = useAuth()
  if (carregando) return null
  return usuario ? <Navigate to="/painel" replace /> : children
}

export default function App() {
  return (
    <Routes>
      {/* Moldura compartilhada: na troca entre login e "esqueci a senha" os painéis deslizam (TelaAcesso) */}
      <Route element={<SomenteVisitante><RotasAcessoVisitante /></SomenteVisitante>}>
        <Route path="/login" element={<Login />} />
        <Route path="/esqueci-senha" element={<EsqueciSenha />} />
      </Route>
      <Route path="/cadastro" element={<Navigate to="/login" replace />} />

      <Route element={<RotaProtegida />}>
        {/* Fora do Layout: no primeiro acesso a pessoa só pode definir a senha */}
        <Route path="/definir-senha" element={<DefinirSenha />} />

        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/painel" replace />} />
          <Route path="/painel" element={<Painel />} />

          {/* O colaborador não participa dos acompanhamentos */}
          <Route element={<RotaProtegida tipos={['medico', 'paciente', 'parceiro']} />}>
            <Route path="/acompanhamentos" element={<Acompanhamentos />} />
            <Route path="/acompanhamentos/:id" element={<Acompanhamento />} />
          </Route>

          <Route element={<RotaProtegida tipos={['medico']} />}>
            <Route path="/pacientes" element={<Usuarios tipo="paciente" />} />
            <Route path="/parceiros" element={<Usuarios tipo="parceiro" />} />
            <Route path="/colaboradores" element={<Usuarios tipo="colaborador" />} />
            <Route path="/usuarios" element={<Navigate to="/pacientes" replace />} />
            {/* A antiga página virou o modal da lista (Acompanhamentos.jsx, ?novo) */}
            <Route path="/acompanhamentos/novo" element={<Navigate to="/acompanhamentos?novo" replace />} />
          </Route>

          <Route path="*" element={<NaoEncontrada />} />
        </Route>
      </Route>
    </Routes>
  )
}
