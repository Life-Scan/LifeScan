import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import App from './App'
import { ProvedorConfirmacao } from './components/Confirmacao'
import { AuthProvider } from './contexts/AuthContext'
import { TemaProvider } from './contexts/TemaContext'
// Manrope hospedada no projeto (sem Google Fonts); só baixa o subconjunto de caracteres usado
import '@fontsource-variable/manrope'
import './index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <TemaProvider>
        <AuthProvider>
          <ProvedorConfirmacao>
            <App />
          </ProvedorConfirmacao>
        </AuthProvider>
      </TemaProvider>
    </BrowserRouter>
  </StrictMode>,
)
