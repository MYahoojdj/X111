import type { CSSProperties } from 'react'
import './cashout-flash.css'

const colors = ['#10b981', '#34d399', '#6ee7b7', '#ffffff']

export function CashoutFlash({ amount, round }: { amount: number; round?: number }) {
  return <div className="cashout-flash" role="status" aria-label={'Cashed out ' + amount.toFixed(2) + (round === undefined ? '' : ', round ' + round)}>
    <div className="cashout-flash-glow" aria-hidden />
    <div className="cashout-confetti" aria-hidden>
      {Array.from({ length: 32 }, (_, i) => {
        const angle = (i / 31) * Math.PI
        const distance = 70 + (i * 37 % 95)
        const style = {
          '--dx': Math.cos(angle) * distance + 'px',
          '--dy': -Math.sin(angle) * distance - 25 + 'px',
          '--spin': (i % 2 ? 1 : -1) * (180 + i * 31) + 'deg',
          '--piece-color': colors[i % colors.length],
          '--delay': (i % 5) * 12 + 'ms',
        } as CSSProperties
        return <i key={i} style={style} />
      })}
    </div>
    <div className="cashout-flash-amount" aria-hidden>+{amount.toFixed(2)}
      {round !== undefined && <small className="cashout-flash-round">Round {round.toLocaleString('en')}</small>}
    </div>
  </div>
}
