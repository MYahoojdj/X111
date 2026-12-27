import { useEffect, useRef } from 'react'
import { DoorOpen, X } from 'lucide-react'
import './game-exit-confirm.css'

export function GameExitConfirm({ onKeep, onLeave }: { onKeep: () => void; onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [])
  return <dialog ref={dialog} className="game-exit-dialog" role="alertdialog"
    aria-labelledby="game-exit-title" aria-describedby="game-exit-description"
    onCancel={e => { e.preventDefault(); onKeep() }}
    onClick={e => {
      if (e.target !== e.currentTarget) return
      const rect = e.currentTarget.getBoundingClientRect()
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) onKeep()
    }}>
    <div className="game-exit-heading">
      <span><DoorOpen size={21} aria-hidden /></span>
      <button onClick={onKeep} aria-label="Keep playing"><X size={18} /></button>
    </div>
    <h2 id="game-exit-title">Leave this game?</h2>
    <p id="game-exit-description">Your current game screen will close and you’ll return to the lobby.</p>
    <div className="game-exit-actions">
      <button autoFocus onClick={onKeep}>Keep playing</button>
      <button onClick={onLeave}>Leave game</button>
    </div>
  </dialog>
}
