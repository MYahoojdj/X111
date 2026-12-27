import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import { apiRequest } from '../lib/api/client'

type Wallet = {
  balance: string
  total_deposited: string
  total_withdrawn: string
  currency: string
}

type Player = {
  id: string
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  role: string
  kycStatus: string
  isBanned: boolean
  createdAt: string
  wallet: Wallet | null
  betCount: number
}

const money = (value: string | number, currency = 'PKR') => `${currency} ${Number(value).toLocaleString('en-PK')}`

export function ProfilePlayerSearch({ token, close }: { token: string; close: () => void }) {
  const [query, setQuery] = useState('')
  const [players, setPlayers] = useState<Player[]>([])
  const [selected, setSelected] = useState<Player | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const value = query.trim()
    if (value.length < 2) return
    let active = true
    const timer = window.setTimeout(() => {
      void apiRequest<{ players: Player[] }>('/players/search?q=' + encodeURIComponent(value), { sessionToken: token })
        .then(result => { if (active) setPlayers(result.players) })
        .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to search players.') })
        .finally(() => { if (active) setLoading(false) })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [query, token])

  return <div className="player-search-overlay" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget) close()
  }}>
    <section className="player-search-dialog" role="dialog" aria-modal="true" aria-label="Search player">
      <header>
        <div><h2>{selected ? 'Player Profile' : 'Search Player'}</h2></div>
        <button className="player-search-close" onClick={close} aria-label="Close search"><X size={17} /></button>
      </header>
      {selected ? <div className="player-detail">
        <div className="player-detail-identity">
          {selected.avatarUrl ? <img src={selected.avatarUrl} alt="" /> : <b>{(selected.displayName || selected.username || '?')[0].toUpperCase()}</b>}
          <strong>{selected.displayName || selected.username || 'Unknown'}</strong>
          {selected.isBanned && <span className="player-search-badge banned">BANNED</span>}
          {selected.username && <small>@{selected.username}</small>}
          <small>ID: {selected.id.slice(0, 16)}…</small>
        </div>
        <div className="player-detail-stats">
          <article><strong>{selected.wallet ? money(selected.wallet.balance, selected.wallet.currency) : '—'}</strong><small>Balance</small></article>
          <article><strong>{selected.wallet ? money(selected.wallet.total_deposited, selected.wallet.currency) : '—'}</strong><small>Deposited</small></article>
          <article><strong>{selected.wallet ? money(selected.wallet.total_withdrawn, selected.wallet.currency) : '—'}</strong><small>Withdrawn</small></article>
          <article><strong>{selected.betCount.toLocaleString('en-PK')}</strong><small>Total bets</small></article>
        </div>
        <div className="player-detail-meta"><span>KYC status <b>{selected.kycStatus}</b></span><span>Member since <b>{new Date(selected.createdAt).toLocaleDateString('en-PK', { month: 'short', year: 'numeric' })}</b></span></div>
      </div> : <>
        <label className="player-search-input"><Search size={16} /><input autoFocus value={query} onChange={event => {
          const value = event.target.value
          setQuery(value)
          setError('')
          setLoading(value.trim().length >= 2)
        }} placeholder="Username or player ID…" /><button type="button" onClick={() => { setQuery(''); setLoading(false); setError('') }} aria-label="Clear search"><X size={14} /></button></label>
        <div className="player-search-results">
          {query.trim().length < 2 ? <p className="player-search-hint">Enter at least 2 characters to search.</p>
            : loading ? <p className="player-search-hint">Searching…</p>
            : error ? <p className="player-search-error" role="alert">{error}</p>
            : players.length ? players.map(player => <button key={player.id} className="player-search-row" onClick={() => setSelected(player)}>
              {player.avatarUrl ? <img src={player.avatarUrl} alt="" /> : <b>{(player.displayName || player.username || '?')[0].toUpperCase()}</b>}
              <span><strong>{player.displayName || player.username || 'Unknown'}{player.isBanned && <i className="player-search-badge banned">BANNED</i>}</strong><small>{player.username ? '@' + player.username + ' · ' : ''}ID: {player.id.slice(0, 8)}…</small></span>
              {player.wallet && <em>{money(player.wallet.balance, player.wallet.currency)}</em>}
            </button>) : <p className="player-search-hint">No players found.</p>}
        </div>
      </>}
    </section>
  </div>
}
