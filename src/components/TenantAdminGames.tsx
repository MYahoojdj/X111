import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Pencil, RefreshCw, X } from 'lucide-react'
import {
  getTenantAdminGames,
  updateTenantAdminGame,
  type TenantAdminGame,
  type TenantAdminGameStatus,
} from '../lib/api/admin'
import { TenantAdminSkeleton } from './TenantAdminSkeleton'

const gameStatuses: Array<{ value: TenantAdminGameStatus; label: string }> = [
  { value: 'live', label: 'Live' },
  { value: 'coming_soon', label: 'Coming Soon' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'hidden', label: 'Hidden' },
]

function GameEditor({
  game,
  saving,
  error,
  onClose,
  onSave,
}: {
  game: TenantAdminGame
  saving: boolean
  error: string
  onClose: () => void
  onSave: (game: TenantAdminGame) => Promise<void>
}) {
  const [draft, setDraft] = useState(game)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, saving])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSave({ ...draft, title: draft.title.trim() })
  }

  return (
    <div
      className="tenant-admin-modal-backdrop tenant-admin-game-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <section
        className="tenant-admin-proof-modal tenant-admin-game-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tenant-admin-game-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="tenant-admin-eyebrow">Lobby setup</p>
            <h2 id="tenant-admin-game-title">Edit · {game.title}</h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close game editor">
            <X size={18} />
          </button>
        </header>
        <form className="tenant-admin-game-edit-form" onSubmit={(event) => void submit(event)}>
          <div className="tenant-admin-game-edit-grid">
            <label>
              <span>Title</span>
              <input
                required
                maxLength={120}
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <label>
              <span>Sort order</span>
              <input
                type="number"
                min="0"
                max="100000"
                step="1"
                value={draft.sortOrder}
                onChange={(event) => setDraft((current) => ({ ...current, sortOrder: Number(event.target.value) }))}
              />
            </label>
          </div>
          {error && <p className="tenant-admin-error" role="alert">{error}</p>}
          <div className="tenant-admin-game-edit-actions">
            <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" disabled={saving || !draft.title.trim()}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export function TenantAdminGames({ sessionToken }: { sessionToken: string }) {
  const [games, setGames] = useState<TenantAdminGame[]>([])
  const [reloadKey, setReloadKey] = useState(0)
  const [loadedKey, setLoadedKey] = useState('')
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null)
  const [actionError, setActionError] = useState('')
  const [savingSlug, setSavingSlug] = useState<string | null>(null)
  const [editingGame, setEditingGame] = useState<TenantAdminGame | null>(null)
  const closeEditor = useCallback(() => setEditingGame(null), [])
  const requestKey = `${sessionToken}:${reloadKey}`
  const loading = loadedKey !== requestKey
  const error = loadError?.key === requestKey ? loadError.message : ''

  useEffect(() => {
    let active = true
    void getTenantAdminGames(sessionToken)
      .then(({ games: nextGames }) => {
        if (active) {
          setGames([...nextGames].sort((a, b) => a.sortOrder - b.sortOrder))
          setLoadError(null)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setLoadError({
            key: requestKey,
            message: requestError instanceof Error ? requestError.message : 'Unable to load games.',
          })
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => { active = false }
  }, [requestKey, sessionToken])

  async function saveGame(game: TenantAdminGame): Promise<boolean> {
    setActionError('')
    setSavingSlug(game.slug)
    try {
      await updateTenantAdminGame(sessionToken, game)
      setGames((current) => current
        .map((item) => item.slug === game.slug ? game : item)
        .sort((a, b) => a.sortOrder - b.sortOrder))
      return true
    } catch (requestError) {
      setActionError(requestError instanceof Error ? requestError.message : 'Unable to save game settings.')
      return false
    } finally {
      setSavingSlug(null)
    }
  }

  async function saveFromModal(game: TenantAdminGame) {
    if (await saveGame(game)) setEditingGame(null)
  }

  const liveCount = games.filter((game) => game.status === 'live').length

  return (
    <div className="tenant-admin-page tenant-admin-games-page">
      <div className="tenant-admin-page-heading">
        <div>
          <p className="tenant-admin-eyebrow">Admin panel</p>
          <h1>Games</h1>
          <p>{liveCount} live · {games.length} total · control the lobby and what players can open.</p>
        </div>
        <button
          className="tenant-admin-refresh"
          onClick={() => setReloadKey((current) => current + 1)}
          disabled={loading}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {actionError && (
        <div className="tenant-admin-error" role="alert">
          <span>{actionError}</span>
          <button onClick={() => setActionError('')}>Dismiss</button>
        </div>
      )}
      {loading && games.length === 0
        ? <TenantAdminSkeleton page="games" />
        : error
          ? (
            <div className="tenant-admin-error" role="alert">
              <span>{error}</span>
              <button onClick={() => setReloadKey((current) => current + 1)}>Try again</button>
            </div>
          )
          : (
            <>
              <section className="tenant-admin-games-section">
                <div>
                  <h2>Lobby games</h2>
                  <p>Game logic stays in code. Status, order, labels, featured state, and images are editable here.</p>
                </div>
                {games.length === 0
                  ? <p className="tenant-admin-empty">No games are available in this catalogue.</p>
                  : <>
                      <div className="tenant-admin-table-wrap tenant-admin-games-table-wrap">
                        <table className="tenant-admin-table tenant-admin-games-table">
                          <thead>
                            <tr>
                              <th>#</th><th>Game</th><th>Status</th><th>Featured</th><th>Payout</th><th className="is-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {games.map((game) => (
                              <tr key={game.slug} className={game.status === 'hidden' ? 'is-hidden' : ''}>
                                <td>{game.sortOrder}</td>
                                <td>
                                  <div className="tenant-admin-game-identity">
                                    <span>{game.emoji}</span>
                                    <div><strong>{game.title}</strong><small>{game.slug}</small></div>
                                  </div>
                                </td>
                                <td>
                                  <select
                                    aria-label={`${game.title} status`}
                                    value={game.status}
                                    disabled={savingSlug === game.slug}
                                    onChange={(event) => {
                                      const status = gameStatuses.find((option) => option.value === event.target.value)?.value
                                      if (status) void saveGame({ ...game, status })
                                    }}
                                  >
                                    {gameStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                                  </select>
                                </td>
                                <td>
                                  <button
                                    className={`tenant-admin-game-feature-toggle${game.featured ? ' is-featured' : ''}`}
                                    aria-pressed={game.featured}
                                    disabled={savingSlug === game.slug}
                                    onClick={() => void saveGame({ ...game, featured: !game.featured })}
                                  >
                                    {game.featured ? '★ Featured' : '☆ Feature'}
                                  </button>
                                </td>
                                <td>{game.payoutLabel || '—'}</td>
                                <td className="is-right">
                                  <button className="tenant-admin-game-edit-button" onClick={() => setEditingGame(game)}>
                                    <Pencil size={13} /> Edit
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="tenant-admin-games-cards">
                        {games.map((game) => (
                          <article className={`tenant-admin-game-card${game.status === 'hidden' ? ' is-hidden' : ''}`} key={game.slug}>
                            <header>
                              <div className="tenant-admin-game-identity">
                                <span>{game.emoji}</span>
                                <div><strong>{game.title}</strong><small>{game.slug}</small></div>
                              </div>
                              <span className="tenant-admin-game-order">#{game.sortOrder}</span>
                            </header>
                            <div className="tenant-admin-game-card-meta">
                              <span><small>Payout</small><strong>{game.payoutLabel || '—'}</strong></span>
                              <span><small>Featured</small><strong>{game.featured ? 'Yes' : 'No'}</strong></span>
                            </div>
                            <div className="tenant-admin-game-card-actions">
                              <label>
                                <span>Status</span>
                                <select
                                  aria-label={`${game.title} status`}
                                  value={game.status}
                                  disabled={savingSlug === game.slug}
                                  onChange={(event) => {
                                    const status = gameStatuses.find((option) => option.value === event.target.value)?.value
                                    if (status) void saveGame({ ...game, status })
                                  }}
                                >
                                  {gameStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                                </select>
                              </label>
                              <button
                                className={`tenant-admin-game-feature-toggle${game.featured ? ' is-featured' : ''}`}
                                aria-pressed={game.featured}
                                disabled={savingSlug === game.slug}
                                onClick={() => void saveGame({ ...game, featured: !game.featured })}
                              >
                                {game.featured ? '★ Featured' : '☆ Feature'}
                              </button>
                              <button className="tenant-admin-game-edit-button" onClick={() => setEditingGame(game)}>
                                <Pencil size={13} /> Edit
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    </>}
              </section>
              <p className="tenant-admin-game-status-note">
                <strong>Statuses:</strong> Live is playable; Coming Soon and Maintenance are visible but not playable; Hidden is removed from the lobby. Existing rounds can finish if a game changes status.
              </p>
            </>
          )}
      {editingGame && (
        <GameEditor
          key={editingGame.slug}
          game={editingGame}
          saving={savingSlug === editingGame.slug}
          error={actionError}
          onClose={closeEditor}
          onSave={saveFromModal}
        />
      )}
    </div>
  )
}
