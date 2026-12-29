import '@fontsource/epilogue/latin-400.css'
import '@fontsource/epilogue/latin-600.css'
import '@fontsource/epilogue/latin-700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/app.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
