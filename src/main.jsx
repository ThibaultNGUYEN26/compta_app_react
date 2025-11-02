import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import appIconUrl from './assets/compta_app_logo.png'
// Ensure favicon uses our compta_app_logo across dev/prod
try {
  const link = document.querySelector('link[rel="icon"]') || document.createElement('link')
  link.setAttribute('rel', 'icon')
  link.setAttribute('type', 'image/png')
  link.setAttribute('href', appIconUrl)
  if (!link.parentNode) {
    document.head.appendChild(link)
  }
} catch (e) {
  // non-fatal if favicon swap fails
  // eslint-disable-next-line no-console
  console.warn('Failed to set favicon:', e)
}
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
