import { useEffect, useState, type CSSProperties } from 'react'
import { RESULT_FX_EVENT, type ResultEvent, type ResultFxGame } from './game-result-fx'

const skins: Record<ResultFxGame, { glyph: string; color: string; win: string; loss: string }> = {
  'hi-lo': { glyph: 'A', color: '#d9c3ff', win: 'READ IT RIGHT', loss: 'BAD READ' },
  'andar-bahar': { glyph: 'A/B', color: '#f2c46c', win: 'SIDE MATCH', loss: 'SIDE MISSED' },
  'dragon-tiger': { glyph: 'D/T', color: '#ff9561', win: 'TABLE DOMINANCE', loss: 'TABLE TURNED' },
  'teen-patti': { glyph: 'A♠', color: '#f1c56b', win: 'HAND TAKES POT', loss: 'TABLE CLAIMS IT' },
  'nex-slots': { glyph: '7', color: '#f6d27a', win: 'REELS ALIGNED', loss: 'REELS MISSED' },
  dice: { glyph: '⚄', color: '#4aa3ff', win: 'WINNING ROLL', loss: 'ROLL MISSED' },
  'dragon-tower': { glyph: '✦', color: '#34d399', win: 'TOWER CLIMBED', loss: 'DRAGON FOUND' },
  'neon-vault': { glyph: '◆', color: '#f3c76b', win: 'CORE RECOVERED', loss: 'VAULT SEALED' },
  'jhandi-munda': { glyph: '6', color: '#f6d27a', win: 'SYMBOLS ALIGNED', loss: 'NO MATCH' },
  'lucky-wheel': { glyph: '24', color: '#ff476e', win: 'POCKET HIT', loss: 'POCKET MISSED' },
  plinko: { glyph: '●', color: '#a78bfa', win: 'BALL LANDED', loss: 'DROP COMPLETE' },
  'colour-prediction': { glyph: '9', color: '#a78bfa', win: 'COLOUR HIT', loss: 'ROUND MISSED' },
  starfall: { glyph: '✦', color: '#9caeff', win: 'STARS ALIGNED', loss: 'DARK SKY' },
}

const style = `
@keyframes fx-wash{0%{opacity:0}14%{opacity:.7}100%{opacity:0}}
@keyframes fx-ring{0%{transform:translate(-50%,-50%) scale(.2);opacity:0}22%{opacity:.8}100%{transform:translate(-50%,-50%) scale(1.7) rotate(32deg);opacity:0}}
@keyframes fx-mark{0%{opacity:0;transform:translate(-50%,-50%) scale(.12) rotate(-28deg)}28%{opacity:1;transform:translate(-50%,-50%) scale(1.18) rotate(4deg)}52%{transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-68%) scale(.78)}}
@keyframes fx-particle{0%{opacity:0;transform:translate(-50%,-50%) scale(.15)}15%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(.2) rotate(240deg)}}
@keyframes fx-caption{0%,12%{opacity:0;letter-spacing:.42em;transform:translate(-50%,8px)}28%,70%{opacity:1;letter-spacing:.22em;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-8px)}}
.game-result-fx{position:fixed;inset:0;z-index:130;overflow:hidden;pointer-events:none;display:grid;place-items:center;isolation:isolate;color:var(--fx-color)}
.game-result-fx .fx-wash{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,color-mix(in srgb,var(--fx-color) 22%,transparent),transparent 62%);animation:fx-wash 1.45s ease-out both}
.game-result-fx .fx-ring{position:absolute;left:50%;top:50%;width:min(42vw,380px);aspect-ratio:1;border:2px solid color-mix(in srgb,var(--fx-color) 70%,transparent);border-radius:50%;box-shadow:0 0 38px color-mix(in srgb,var(--fx-color) 26%,transparent);animation:fx-ring 1.25s cubic-bezier(.14,.7,.24,1) both}
.game-result-fx .fx-ring+.fx-ring{width:min(58vw,520px);animation-delay:70ms;opacity:.45}
.game-result-fx .fx-mark{position:absolute;left:50%;top:48%;width:clamp(74px,12vw,132px);height:clamp(74px,12vw,132px);display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--fx-color) 75%,transparent);border-radius:22px;background:radial-gradient(circle at 35% 25%,#ffffff30,#070a15ed 68%);box-shadow:0 0 48px color-mix(in srgb,var(--fx-color) 45%,transparent);font:900 clamp(24px,4vw,42px)/1 ui-monospace,monospace;text-shadow:0 0 28px currentColor;animation:fx-mark 1.35s cubic-bezier(.16,.8,.2,1) both}
.game-result-fx .fx-caption{position:absolute;left:50%;top:calc(48% + 90px);white-space:nowrap;font:900 11px/1 ui-monospace,monospace;text-transform:uppercase;animation:fx-caption 1.45s ease-out both}
.game-result-fx .fx-particle{position:absolute;left:50%;top:48%;width:8px;height:8px;border-radius:2px;background:currentColor;box-shadow:0 0 16px currentColor;animation:fx-particle 1.2s cubic-bezier(.14,.7,.2,1) both}
.game-result-fx.is-loss{color:#ff6c7b}.game-result-fx.is-loss .fx-wash{background:radial-gradient(ellipse at 50% 50%,#ff345233,transparent 66%)}
.game-result-fx.is-loss .fx-ring{border-color:#ff495cad;box-shadow:0 0 36px #ff284633}
.game-result-fx.is-loss .fx-mark{border-color:#ff5d73a6;animation:fx-mark .72s ease-out both}
.game-result-fx.is-loss .fx-particle{background:#ff6574;animation-duration:.7s}
.game-result-fx.is-loss .fx-caption{color:#ff8792}
.game-result-fx.game-hi-lo .fx-mark,.game-result-fx.game-andar-bahar .fx-mark,.game-result-fx.game-teen-patti .fx-mark{border-radius:14px 14px 26px 14px;animation-name:fx-card}
.game-result-fx.game-dragon-tiger .fx-mark{border-radius:50% 18% 50% 18%}
.game-result-fx.game-nex-slots .fx-mark{border-radius:50%;border-width:4px;outline:7px dotted color-mix(in srgb,var(--fx-color) 65%,transparent)}
.game-result-fx.game-dice .fx-mark{border-radius:20px;transform:rotate(8deg)}
.game-result-fx.game-dragon-tower .fx-mark{border-radius:50% 50% 18% 18%}
.game-result-fx.game-neon-vault .fx-mark{border-radius:10px;border-width:3px;outline:3px double color-mix(in srgb,var(--fx-color) 60%,transparent)}
.game-result-fx.game-plinko .fx-mark{border-radius:50%;width:clamp(64px,9vw,108px);height:clamp(64px,9vw,108px)}
@keyframes fx-card{0%{transform:translate(-50%,-50%) rotateY(90deg) rotateZ(-16deg) scale(.3)}45%{transform:translate(-50%,-50%) rotateY(0) rotateZ(4deg) scale(1.1)}100%{transform:translate(-50%,-72%) rotateY(-35deg) scale(.65);opacity:0}}
@media(prefers-reduced-motion:reduce){.game-result-fx *{animation-duration:.01ms!important;animation-iteration-count:1!important}}
`

export function GameResultFxLayer() {
  const [event, setEvent] = useState<ResultEvent | null>(null)

  useEffect(() => {
    const handle = (raw: Event) => {
      const detail = (raw as CustomEvent<ResultEvent>).detail
      if (detail && detail.game in skins) setEvent(detail)
    }
    window.addEventListener(RESULT_FX_EVENT, handle)
    return () => window.removeEventListener(RESULT_FX_EVENT, handle)
  }, [])

  useEffect(() => {
    if (!event) return
    const timeout = window.setTimeout(() => setEvent(null), 1500)
    return () => window.clearTimeout(timeout)
  }, [event])

  if (!event) return null
  const skin = skins[event.game]
  const particles = Array.from({ length: 18 }, (_, index) => {
    const angle = (index / 18) * Math.PI * 2
    const distance = 100 + (index % 4) * 42
    return {
      x: `${Math.cos(angle) * distance}px`,
      y: `${Math.sin(angle) * distance}px`,
      delay: `${(index % 6) * 24}ms`,
    }
  })

  return <div key={event.id} aria-hidden="true"
    className={`game-result-fx ${event.won ? 'is-win' : 'is-loss'} game-${event.game}`}
    style={{ '--fx-color': skin.color } as CSSProperties & { '--fx-color': string }}>
    <style>{style}</style>
    <div className="fx-wash" /><div className="fx-ring" /><div className="fx-ring" />
    <div className="fx-mark">{skin.glyph}</div>
    <div className="fx-caption">{event.won ? skin.win : skin.loss}</div>
    {particles.map((particle, index) => <span key={`${event.id}-${index}`} className="fx-particle"
      style={{ '--x': particle.x, '--y': particle.y, animationDelay: particle.delay } as CSSProperties & { '--x': string; '--y': string }} />)}
  </div>
}
