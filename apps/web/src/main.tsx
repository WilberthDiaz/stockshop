import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/tokens.css'
import './styles/login.css'
import './styles/admin.css'
import './styles/inventory.css'
import './styles/audit.css'
import './styles/payroll.css'
import './styles/scan.css'
import './styles/inicio.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
