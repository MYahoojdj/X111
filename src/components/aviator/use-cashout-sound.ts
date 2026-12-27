import { useCallback, useEffect, useRef } from 'react'
import { soundLevels } from '../../lib/game-audio'

// Keep the win cue on its own audio channel so a flight ending cannot cut it off.
export function useCashoutSound() {
  const context = useRef<AudioContext | null>(null)
  const buffer = useRef<Promise<AudioBuffer> | null>(null)
  const fallback = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    let ctx: AudioContext | null = null
    try {
      ctx = new AudioContext()
      context.current = ctx
      buffer.current = fetch('/sounds/win.mp3').then(response => {
        if (!response.ok) throw new Error('Sound unavailable')
        return response.arrayBuffer()
      }).then(bytes => ctx!.decodeAudioData(bytes))
      void buffer.current.catch(() => {})
    } catch {
      fallback.current = new Audio('/sounds/win.mp3')
      fallback.current.preload = 'auto'
    }
    const unlock = () => {
      if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      if (ctx) void ctx.close().catch(() => {})
      fallback.current?.pause()
      context.current = null
      buffer.current = null
      fallback.current = null
    }
  }, [])
  return useCallback(() => {
    if (localStorage.getItem('nex11-muted') === 'true' || document.hidden) return
    const volume = soundLevels().effects
    const ctx = context.current
    if (ctx?.state === 'running' && buffer.current) {
      const requested = Date.now()
      void buffer.current.then(decoded => {
        if (context.current !== ctx || ctx.state !== 'running' || Date.now() - requested > 1000) return
        const source = ctx.createBufferSource()
        const gain = ctx.createGain()
        source.buffer = decoded
        gain.gain.value = volume
        source.connect(gain).connect(ctx.destination)
        source.onended = () => { source.disconnect(); gain.disconnect() }
        source.start()
      }).catch(() => {})
    } else if (fallback.current) {
      const audio = fallback.current
      audio.volume = volume
      audio.currentTime = 0
      void audio.play().catch(() => {})
    }
  }, [])
}
