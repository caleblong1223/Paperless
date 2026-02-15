import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// PWA service worker registration (production builds)
// This enables installability + offline support and smooth updates.
import { registerSW } from 'virtual:pwa-register'

registerSW({
  immediate: true,
  onNeedRefresh() {
    // Auto-activate the updated service worker and refresh.
    // (Avoids users getting "stuck" on old cached code.)
    window.location.reload()
  },
  onOfflineReady() {
    console.log('✅ App is ready to work offline')
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
