import { useEffect, useRef, useState } from 'react'
import { Download, X } from 'lucide-react'

type DeferredPrompt = Event & {
  prompt: () => Promise<void> | void
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

declare global {
  interface Window {
    __pwaPrompt?: DeferredPrompt
    __pwaInstalled?: boolean
  }
}

function isInstalled() {
  return window.__pwaInstalled ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function PwaInstallPrompt() {
  const [hidden, setHidden] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [ios, setIos] = useState(false)
  const busy = useRef(false)
  const helpRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    setInstalled(Boolean(isInstalled()))
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
    try { setHidden(sessionStorage.getItem('x111:install-banner-dismissed') === '1') } catch {}

    const capture = (event: Event) => {
      event.preventDefault()
      window.__pwaPrompt = event as DeferredPrompt
    }
    const syncInstalled = () => {
      const next = Boolean(isInstalled())
      setInstalled(next)
      if (next) helpRef.current?.close()
    }
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', syncInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', syncInstalled)
    }
  }, [])

  async function install() {
    if (isInstalled() || busy.current) return
    const prompt = window.__pwaPrompt
    if (!prompt) {
      if (!helpRef.current?.open) helpRef.current?.showModal()
      return
    }
    busy.current = true
    window.__pwaPrompt = undefined
    try {
      await prompt.prompt()
      if ((await prompt.userChoice).outcome === 'accepted') setInstalled(true)
    } catch {
      if (!isInstalled() && !helpRef.current?.open) helpRef.current?.showModal()
    } finally {
      busy.current = false
    }
  }

  return <>
    {!hidden && !installed && <div className="x111-install-banner">
      <button type="button" onClick={() => {
        setHidden(true)
        try { sessionStorage.setItem('x111:install-banner-dismissed', '1') } catch {}
      }} aria-label="Dismiss app banner"><X size={17} /></button>
      <img src="/brand/x111/app-192.png" alt="" />
      <span>X111 app</span>
      <button type="button" className="x111-primary" onClick={() => void install()}><Download size={14} /> Download app</button>
    </div>}
    <dialog ref={helpRef} aria-labelledby="install-app-title" className="x111-install-dialog" onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close()
    }}>
      <div className="x111-install-dialog-header">
        <h2 id="install-app-title">Install X111</h2>
        <form method="dialog"><button aria-label="Close install instructions"><X size={17} /></button></form>
      </div>
      <p>{ios
        ? <>Open this page in Safari, tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong> and tap <strong>Add</strong>.</>
        : <>Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. If the option is missing, open this page in Chrome or Edge.</>}</p>
    </dialog>
  </>
}
