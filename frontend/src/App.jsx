import { Navigate, Route, Routes } from 'react-router-dom'

import Layout from './components/Layout'
import NaoEncontrada from './components/NaoEncontrada'
import RotaProtegida from './components/RotaProtegida'
import { useAuth } from './contexts/AuthContext'
import { DefinirSenha, EsqueciSenha, Login, RotasAcessoVisitante } from '@/features/Acesso'
import { Acompanhamento, Acompanhamentos } from '@/features/Acompanhamento'
import { Usuarios } from '@/features/Contas'
import { Financeiro } from '@/features/Financeiro'
import { Painel } from '@/features/Painel'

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
            <Route path="/financeiro" element={<Financeiro />} />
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
