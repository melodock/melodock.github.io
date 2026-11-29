import { useEffect, useState } from 'react'
import { AppWindow } from 'lucide-react'
import { Dialog } from './controls'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let prompt: InstallPrompt | undefined
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  prompt = event as InstallPrompt
})

function standalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function InstallApp({ disabled }: { disabled: boolean }) {
  const [installed, setInstalled] = useState(standalone)
  const [help, setHelp] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)')
    const onDisplayMode = () => setInstalled(standalone())
    const onInstall = () => {
      prompt = undefined
      setInstalled(true)
      setHelp(false)
    }
    window.addEventListener('appinstalled', onInstall)
    media.addEventListener('change', onDisplayMode)
    return () => {
      window.removeEventListener('appinstalled', onInstall)
      media.removeEventListener('change', onDisplayMode)
    }
  }, [])
  async function install() {
    const current = prompt
    if (!current) {
      setHelp(true)
      return
    }
    prompt = undefined
    try {
      await current.prompt()
      if ((await current.userChoice).outcome === 'accepted') setInstalled(true)
    } catch {
      setHelp(true)
    }
  }
  if (installed) return null
  return (
    <>
      <button
        type="button"
        className="text-btn install-app"
        title="Install app"
        aria-label="Install app"
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => void install()}
      >
        <AppWindow aria-hidden="true" />
        <span>Install app</span>
      </button>
      {help && (
        <Dialog title="Install Melodock" className="install-dialog" close={() => setHelp(false)}>
          <p>
            Open your studio from its own app window. Once set up online, the studio can reopen
            offline.
          </p>
          <dl>
            <div>
              <dt>Chrome or Edge</dt>
              <dd>Choose Install in the address bar or browser menu.</dd>
            </div>
            <div>
              <dt>Safari on Mac</dt>
              <dd>Choose File → Add to Dock.</dd>
            </div>
            <div>
              <dt>iPhone or iPad</dt>
              <dd>In Safari, choose Share → Add to Home Screen.</dd>
            </div>
          </dl>
          <small>
            To move projects between separate browser profiles or app windows, use a project backup.
          </small>
        </Dialog>
      )}
    </>
  )
}
