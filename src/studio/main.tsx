import { createRoot } from 'react-dom/client'
import { Studio } from './Studio'
import { initialize } from '../project/session'
import '../styles/studio.css'
createRoot(document.getElementById('root')!).render(<Studio />)
void initialize(new URLSearchParams(window.location.search).get('demo'))
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('../sw.js').catch(() => {
    /* The online studio stays available. */
  })
}
