import '@fontsource-variable/geist/index.css'
import '@fontsource-variable/geist-mono/index.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/source-serif-4/index.css'
import './styles/app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { toast } from './components/notify'
import { Moved } from './features/pages/Moved'
import { hasProgress, isOldSite, receiveFromOldSite, redirectToNew } from './lib/move'
import { applySettings } from './lib/settings'
import { Store } from './lib/storage'
import { Sync } from './lib/sync'

Store.init()
applySettings()

if (isOldSite() && !hasProgress()) redirectToNew()
else if (isOldSite())
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Moved />
    </StrictMode>,
  )
else {
  Sync.init()
  receiveFromOldSite((ok) => toast(ok ? 'Your progress from the old address is here.' : 'Your progress couldn’t be moved. Use a backup code instead.'))
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )
}
