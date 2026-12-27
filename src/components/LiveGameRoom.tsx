import { useCallback, useEffect, useRef, useState } from 'react'
import type { CatalogueGame } from '../lib/api/player'
import { createGameAudio } from '../lib/game-audio'
import { GameToolbar } from './GameToolbar'
import { SkyRoom } from './SkyRoom'
import { DragonRoom } from './DragonRoom'
import { dragonTotal, pendingDragonBets } from '../lib/dragon-tiger-settlements'

type Props = {
  game: CatalogueGame; token: string; balance?: string; currency: string
  onBack: () => void; onDeposit: () => void; onBalance: () => Promise<void>
  playerName?: string; avatarUrl?: string
}
const format = (n: number) => n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function LiveGameRoom(props: Props) {
  const [muted, setMuted] = useState(() => localStorage.getItem('nex11-muted') === 'true')
  const [offset, setOffset] = useState(0)
  const [reserved, setReserved] = useState(() => pendingDragonBets(props.token).reduce((n, p) => n + dragonTotal(p.bets), 0))
  useEffect(() => {
    const update = () => setReserved(pendingDragonBets(props.token).reduce((n, p) => n + dragonTotal(p.bets), 0))
    window.addEventListener('dragon-bets-changed', update)
    return () => window.removeEventListener('dragon-bets-changed', update)
  }, [props.token])
  const onOffset = useCallback((delta: number) => setOffset(n => Math.round((n + delta) * 100) / 100), [])
  const shownBalance = props.balance == null ? undefined : format(Number(props.balance.replaceAll(',', '')) + offset - (props.game.gameType === 'dragon-tiger' ? reserved : 0))
  const audio = useRef<ReturnType<typeof createGameAudio> | null>(null)
  useEffect(() => {
    audio.current = createGameAudio(props.game.gameType)
    return () => { audio.current?.dispose(); audio.current = null }
  }, [props.game.gameType])
  function toggleSound() {
    const next = !muted
    setMuted(next); localStorage.setItem('nex11-muted', String(next))
    window.dispatchEvent(new Event('nex11-sound-settings'))
    if (!next) audio.current?.activate()
  }
  function sound(won?: boolean) {
    audio.current?.activate()
    if (won === undefined) audio.current?.action()
    else if (props.game.gameType === 'skyrise' && !won) audio.current?.skyCrash()
    else audio.current?.result(won)
  }
  const compactSky = props.game.slug === 'skyrise'
  return <main className={'live-room live-room-' + props.game.gameType + (compactSky ? ' sky-aviator-room' : '')}>
    <GameToolbar game={props.game} token={props.token} muted={muted} toggleSound={toggleSound}
      onBack={props.onBack} wide compact={props.game.gameType === 'dragon-tiger'} compactSky={compactSky} balance={shownBalance} currency={props.currency} onDeposit={props.onDeposit} />
    {props.game.gameType === 'skyrise' ? <SkyRoom {...props} balance={shownBalance} sound={sound} onOffset={onOffset} /> :
      <DragonRoom {...props} balance={shownBalance} sound={sound}
        chipPlace={() => audio.current?.chipPlace()} tick={() => audio.current?.tick()}
        playWinner={side => audio.current?.tableWinner(side)} />}
  </main>
}

