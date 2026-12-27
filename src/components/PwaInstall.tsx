import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, Maximize2, Rocket, X } from 'lucide-react'
import { installDismissKey } from '../lib/pwa'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
export function PwaInstall({ open, onClose }: { open: boolean; onClose: () => void }) {
  const deferred = useRef<InstallEvent | null>(null)
  const [help, setHelp] = useState(false)
  useEffect(() => {
    const capture = (e: Event) => {
      e.preventDefault(); deferred.current = e as InstallEvent
    }
    const installed = () => { deferred.current = null; onClose() }
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', installed)
    return () => { window.removeEventListener('beforeinstallprompt', capture); window.removeEventListener('appinstalled', installed) }
  }, [onClose])
  function close() { localStorage.setItem(installDismissKey, String(Date.now())); setHelp(false); onClose() }
  async function install() {
    if (!deferred.current) { setHelp(true); return }
    await deferred.current.prompt()
    await deferred.current.userChoice
    deferred.current = null; close()
  }
  if (!open) return null
  return <div className="install-overlay" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
    <div className="install-dialog" role="dialog" aria-modal="true" aria-label="Install X111">
      <button className="install-close" onClick={close} aria-label="Close"><X size={18} /></button>
      <div className="install-brand"><img src="/brand/x111/logo.webp" alt="X111" /><div><small>X111 APP</small><p>The fastest way to play</p></div></div>
      <h2>X111, one tap away.</h2><p>Play faster in fullscreen - no browser bar, instant launch from your home screen.</p>
      <div className="install-features"><span><Maximize2 size={15} /> Fullscreen</span><span><Rocket size={15} /> Faster launch</span></div>
      <button className="install-action" onClick={() => void install()}><ArrowDownToLine size={17} /> Install X111</button>
      {help && <p className="install-help">Use your browser menu and choose “Install app” or “Add to Home Screen”.</p>}
      <button className="install-later" onClick={close}>Maybe later</button>
    </div>
  </div>
}
