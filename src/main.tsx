import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

declare global {
  interface Window {
    ipcRenderer?: {
      on: (channel: string, listener: (event: unknown, message: unknown) => void) => void
    }
  }
}

// Use contextBridge
window.ipcRenderer?.on('main-process-message', (_event: unknown, message: unknown) => {
  console.log(message)
})
