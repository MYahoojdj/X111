import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, ChevronDown, ListStart, RefreshCw } from 'lucide-react'
import { getCurrentSession, signOut, type ApiSession } from './lib/api/auth'
import { ApiError } from './lib/api/client'
import type { CatalogueGame } from './lib/api/player'
import { withAviatorEntry } from './lib/aviator-catalogue'
import { AviatorRoom } from './components/aviator/AviatorRoom'
import { BlackjackRoom } from './components/BlackjackRoom'
import { withBlackjackEntry } from './lib/blackjack-catalogue'
import type { Profile } from './lib/api/profile-wallet'
import { playerQueryKeys, usePlayerCatalogue, usePlayerDepositStatus, usePlayerProfile, usePlayerPromotions, usePlayerWallet } from './lib/player-queries'
import { queryClient } from './lib/query-client'
import { clearApiSessionToken, readApiSessionToken, saveApiSessionToken } from './lib/auth/session'
import { PromotionsPage } from './components/PlayerPages'
import { GameView } from './components/GameView'
import { LuckyWheelRoom } from './components/LuckyWheelRoom'
import { NeonVaultRoom } from './components/NeonVaultRoom'
import { StarfallRoom } from './components/StarfallRoom'
import { JhandiMundaDedicated } from './components/JhandiMundaDedicated'
import { AndarBaharDedicated } from './components/AndarBaharDedicated'
import { LiveGameRoom } from './components/LiveGameRoom'
import { GameEntry } from './components/GameEntry'
import { NavigationLoader } from './components/NavigationLoader'
import { GameExitConfirm } from './components/GameExitConfirm'
import { PasswordPage } from './components/PasswordPage'
import { resumeDragonSettlements } from './lib/dragon-tiger-settlements'
import { Lobby } from './components/Lobby'
import { DailySpinWidget } from './components/DailySpinWidget'
import { AuthDialog } from './components/AuthDialog'
import { PwaInstall } from './components/PwaInstall'
import { PwaInstallPrompt } from './components/PwaInstallPrompt'
import { ProfileHome } from './components/ProfileHome'
import { BottomNav } from './components/BottomNav'
import { ContactWidget } from './components/ContactWidget'
import { LegalPages } from './components/LegalPages'
import { LobbyMenu } from './components/LobbyMenu'
import { HelpCenter } from './components/HelpCenter'
import { InvitePage } from './components/InvitePage'
import { FinanceSheet } from './components/FinanceSheet'
import { ProfilePanel } from './components/ProfilePanel'
import { ProfilePlayerSearch } from './components/ProfilePlayerSearch'
import { TenantAdminApp } from './components/TenantAdminApp'
import { GameResultFxLayer } from './components/GameResultFx'
import previewCatalogue from './legacy/catalogue.json'
import './App.css'
import './legacy.css'
import './game-room.css'
import './navigation-ui.css'

const previewGames: CatalogueGame[] = withBlackjackEntry(withAviatorEntry(previewCatalogue.map(g => ({ ...g, status: ['keno','tower-crash'].includes(g.slug) ? 'hidden' : 'live' }))))
const current = () => window.location.pathname + window.location.search + window.location.hash
const isGameRoute = (route: string) => {
  const url = new URL(route, window.location.origin)
  return Boolean(url.searchParams.get('game') || url.pathname.startsWith('/protected/games/'))
}
function App() {
  const [route, setRoute] = useState(current)
  const routeRef = useRef(route)
  const gameGuard = useRef(false)
  const [exitConfirm, setExitConfirm] = useState(false)
  const [session, setSession] = useState<ApiSession | null>(null)
  const [ready, setReady] = useState(() => !readApiSessionToken())
  const [pendingDepositId, setPendingDepositId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)
  const [depositMenuOpen, setDepositMenuOpen] = useState(false)
  const depositMenuRef = useRef<HTMLDivElement>(null)
  const [installOpen, setInstallOpen] = useState(false)
  const [finance, setFinance] = useState<'menu' | 'deposit' | 'withdraw' | null>(null)
  const [navigating, setNavigating] = useState(false)
  const navigationTimer = useRef<number | undefined>(undefined)
  const showNavigation = useCallback(() => {
    setNavigating(true)
    clearTimeout(navigationTimer.current)
    navigationTimer.current = window.setTimeout(() => setNavigating(false), 450)
  }, [])
  useEffect(() => () => clearTimeout(navigationTimer.current), [])
  const token = session?.sessionToken
  const isPlayer = session?.role === 'player'
  const profileQuery = usePlayerProfile(token, isPlayer)
  const walletQuery = usePlayerWallet(token, isPlayer)
  const catalogueQuery = usePlayerCatalogue(token, isPlayer)
  const promotionsQuery = usePlayerPromotions(token, isPlayer)
  const depositStatusQuery = usePlayerDepositStatus(token, pendingDepositId, isPlayer)
  const profile = profileQuery.data ?? null
  const wallet = walletQuery.data ?? null
  const games = catalogueQuery.data ? withBlackjackEntry(withAviatorEntry(catalogueQuery.data)) : []
  const promotions = promotionsQuery.data ?? []
  const playerError = profileQuery.error ?? walletQuery.error ?? catalogueQuery.error ?? promotionsQuery.error
  const visibleError = error || (playerError instanceof Error ? playerError.message : '')
  const setProfile = useCallback((next: Profile) => {
    queryClient.setQueryData(playerQueryKeys.profile, next)
  }, [])
  const url = new URL(route, window.location.origin)
  const path = url.pathname
  const isAdminRoute = path === '/admin' || path.startsWith('/admin/')
  const panel = url.searchParams.get('panel')
  const authQuery = url.searchParams.get('auth')
  const gameSlug = url.searchParams.get('game') || (path.startsWith('/protected/games/') ? decodeURIComponent(path.split('/').pop() || '') : null)
  gameGuard.current = Boolean(token && gameSlug)
  const authMode = path === '/auth/sign-up' || authQuery === 'signup' ? 'signup' : path === '/auth/forgot-password' || authQuery === 'forgot' ? 'forgot' : path === '/auth/login' || authQuery === 'login' || (!token && ready && (gameSlug || path.startsWith('/protected/') || isAdminRoute)) ? 'login' : null
  const selected = (token ? games : previewGames).find(g => g.slug === gameSlug && g.status === 'live')
  const go = useCallback((next: string, state: object = {}) => {
    const target = new URL(next, window.location.origin)
    if (target.pathname !== window.location.pathname && !target.searchParams.has('game') && !target.pathname.startsWith('/protected/games/')) showNavigation()
    window.history.pushState(isGameRoute(next) ? { ...state, gameRoom: true } : state, '', next)
    routeRef.current = current(); setRoute(routeRef.current); setMenu(false); window.scrollTo(0,0)
    if (next.includes('#')) window.setTimeout(() => document.getElementById(next.split('#')[1])?.scrollIntoView(), 50)
  }, [showNavigation])
  const closeAuth = useCallback(() => {
    const back = (window.history.state as { returnTo?: string } | null)?.returnTo
    go(back && !back.startsWith('/auth/') ? back : '/')
  }, [go])
  const closeInstall = useCallback(() => setInstallOpen(false), [])
  const leaveGame = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    window.history.replaceState({}, '', '/protected')
    routeRef.current = current(); setRoute(routeRef.current)
    setExitConfirm(false); setMenu(false); showNavigation(); window.scrollTo(0, 0)
  }, [showNavigation])
  useEffect(() => {
    // Give directly opened game links a lobby entry to return to.
    if (isGameRoute(current()) && !window.history.state?.gameRoom) {
      const gameUrl = current()
      window.history.replaceState({}, '', '/protected')
      window.history.pushState({ gameRoom: true }, '', gameUrl)
      routeRef.current = current()
    }
    const pop = () => {
      if (gameGuard.current) {
        window.history.pushState({ gameRoom: true }, '', routeRef.current)
        setExitConfirm(true)
        return
      }
      routeRef.current = current()
      showNavigation(); setRoute(routeRef.current); setMenu(false)
    }
    window.addEventListener('popstate', pop)
    const saved = readApiSessionToken()
    if (saved) {
      void getCurrentSession(saved).then(s => setSession({ sessionToken: saved, ...s })).catch(e => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) clearApiSessionToken()
        else setError(e instanceof Error ? e.message : 'Unable to restore session.')
      }).finally(() => setReady(true))
    }
    return () => { window.removeEventListener('popstate', pop) }
  }, [showNavigation])
  useEffect(() => {
    const openInstall = () => setInstallOpen(true)
    window.addEventListener('x111:install-app', openInstall)
    return () => window.removeEventListener('x111:install-app', openInstall)
  }, [])
  useEffect(() => {
    if (!ready || !token || !session?.role) return
    if (session.role === 'superadmin' || session.role === 'admin') {
      if (!isAdminRoute || !['/admin', '/admin/users', '/admin/games', '/admin/accounts', '/admin/finance', '/admin/settings'].includes(path)) go('/admin')
    } else if (isAdminRoute) {
      go('/protected')
    }
  }, [ready, token, session?.role, isAdminRoute, path, go])
  const pendingDepositStorageKey = session?.userId ? `nex11-pending-deposit:${session.userId}` : null
  useEffect(() => {
    if (!pendingDepositStorageKey || !isPlayer) {
      setPendingDepositId(null)
      return
    }
    try {
      setPendingDepositId(localStorage.getItem(pendingDepositStorageKey))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to restore pending deposit status.')
    }
  }, [pendingDepositStorageKey, isPlayer])
  useEffect(() => {
    const status = depositStatusQuery.data?.status
    if (!pendingDepositId || !status || status === 'pending') return
    void queryClient.invalidateQueries({ queryKey: playerQueryKeys.walletRecords })
    if (status === 'confirmed') {
      void queryClient.invalidateQueries({ queryKey: playerQueryKeys.wallet })
    }
    if (pendingDepositStorageKey) {
      try {
        if (localStorage.getItem(pendingDepositStorageKey) === pendingDepositId) {
          localStorage.removeItem(pendingDepositStorageKey)
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to clear pending deposit status.')
      }
    }
    setPendingDepositId(null)
  }, [depositStatusQuery.data?.status, pendingDepositId, pendingDepositStorageKey])
  const refreshWallet = useCallback(async () => {
    if (token && session?.role === 'player') {
      await queryClient.invalidateQueries({ queryKey: playerQueryKeys.wallet })
    }
  }, [token, session?.role])
  useEffect(() => {
    if (!depositMenuOpen) return
    const closeOutside = (event: PointerEvent) => {
      if (!depositMenuRef.current?.contains(event.target as Node)) setDepositMenuOpen(false)
    }
    const closeEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setDepositMenuOpen(false) }
    window.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeEscape)
    return () => { window.removeEventListener('pointerdown', closeOutside); window.removeEventListener('keydown', closeEscape) }
  }, [depositMenuOpen])
  useEffect(() => {
    if (!token || session?.role !== 'player') return
    resumeDragonSettlements(token)
    const settled = (event: Event) => {
      if ((event as CustomEvent<{ token: string }>).detail.token === token) void refreshWallet().catch(() => {})
    }
    window.addEventListener('dragon-settled', settled)
    return () => window.removeEventListener('dragon-settled', settled)
  }, [token, session?.role, refreshWallet])
  function requireLogin(target: string) {
    const action = new URL(target, window.location.origin).searchParams.get('action')
    if (token && (action === 'deposit' || action === 'withdraw')) setFinance(action)
    else if (token) go(target)
    else go('/auth/login', { next: target, returnTo: '/' })
  }
  function navigate(target: string) {
    if (token && target.startsWith('/protected/profile?') && new URL(target, window.location.origin).searchParams.has('action')) requireLogin(target)
    else go(target)
  }
  const routeAction = path === '/protected/profile' ? url.searchParams.get('action') : null
  const sheetAction = finance || (routeAction === 'deposit' || routeAction === 'withdraw' ? routeAction : null)
  function closeFinance() {
    setFinance(null)
    if (routeAction) go('/protected/profile')
  }
  function authNavigate(mode: 'login' | 'signup' | 'forgot') {
    const state = window.history.state as { next?: string; returnTo?: string; ref?: string } | null
    const ref = url.searchParams.get('ref') || state?.ref || undefined
    go(mode === 'login' ? '/auth/login' : mode === 'forgot' ? '/auth/forgot-password' : '/auth/sign-up', { returnTo: '/', ...state, ref })
  }
  function onSession(s: ApiSession) {
    queryClient.removeQueries({ queryKey: playerQueryKeys.all })
    saveApiSessionToken(s.sessionToken); setSession(s); setError('')
    if (s.role === 'superadmin' || s.role === 'admin') {
      go('/admin')
      return
    }
    const requested = (window.history.state as { next?: string } | null)?.next ||
      (gameSlug ? '/?game=' + encodeURIComponent(gameSlug) : path.startsWith('/protected/') ? current() : undefined)
    const next = requested && requested.startsWith('/') && !requested.startsWith('//') &&
      !requested.startsWith('/admin')
      ? requested
      : '/protected'
    go(next)
  }
  async function logout() {
    if (token) { try { await signOut(token) } catch { /* Clear local session. */ } }
    queryClient.removeQueries({ queryKey: playerQueryKeys.all })
    if (pendingDepositStorageKey) {
      try { localStorage.removeItem(pendingDepositStorageKey) } catch { /* Session can still be cleared. */ }
    }
    setPendingDepositId(null)
    clearApiSessionToken(); setSession(null); setError(''); go('/')
  }
  const lobby = !gameSlug && (path === '/' || path === '/protected' || (path.startsWith('/auth/') && path !== '/auth/update-password'))
  let content
  if (isAdminRoute && token && (session?.role === 'superadmin' || session?.role === 'admin')) {
    content = <TenantAdminApp
      path={path}
      sessionToken={token}
      userId={session.userId}
      role={session.role}
      profileName={profile?.displayName || profile?.username || undefined}
      onNavigate={go}
      onLogout={logout}
    />
  }
  else if (isAdminRoute || session?.role === 'superadmin' || session?.role === 'admin') content = null
  else if (path.startsWith('/legal/')) content = <LegalPages path={path} go={go} />
  else if (token && gameSlug) {
    const roomProps = { token, currency: wallet?.currency ?? 'PKR', balance: wallet?.balance,
      onBalance: refreshWallet, onBack: () => setExitConfirm(true), onDeposit: () => setFinance('deposit'),
      playerName: profile?.displayName ?? profile?.username ?? undefined, avatarUrl: profile?.avatarUrl ?? undefined }
    content = selected ? <GameEntry key={selected.slug} game={selected}>
      {selected.slug === 'blackjack' ? <BlackjackRoom game={selected} {...roomProps} /> : selected.slug === 'aviator' ? <AviatorRoom game={selected} {...roomProps} /> : selected.gameType === 'lucky-wheel' ? <LuckyWheelRoom game={selected} {...roomProps} /> : selected.gameType === 'neon-vault' ? <NeonVaultRoom game={selected} {...roomProps} /> : selected.gameType === 'starfall' ? <StarfallRoom game={selected} {...roomProps} /> : selected.gameType === 'jhandi-munda' ? <JhandiMundaDedicated game={selected} {...roomProps} /> : selected.gameType === 'andar-bahar' ? <AndarBaharDedicated game={selected} {...roomProps} /> : selected.gameType === 'skyrise' || selected.gameType === 'dragon-tiger'
      ? <LiveGameRoom game={selected} {...roomProps} />
      : <div className="wide-game-page"><GameView game={selected} userId={session?.userId} {...roomProps} /></div>}
      </GameEntry>
      : <NavigationLoader />
  }
  else if (token && path === '/protected/profile') {
    if (panel === 'deposits' || panel === 'withdrawals') {
      const action = url.searchParams.get('action')
      if (action) content = <ProfileHome token={token} profile={profile} wallet={wallet} walletRefreshing={walletQuery.isFetching} go={navigate} logout={logout} onBalance={refreshWallet} />
      else content = <><ProfileHome token={token} profile={profile} wallet={wallet} walletRefreshing={walletQuery.isFetching} go={navigate} logout={logout} onBalance={refreshWallet} />
        <ProfilePanel token={token} profile={profile} onProfile={setProfile} kind={panel} close={() => go('/protected/profile')} go={go} /></>
    } else if (panel === 'profile' || panel === 'records' || panel === 'invite') {
      content = <><ProfileHome token={token} profile={profile} wallet={wallet} walletRefreshing={walletQuery.isFetching} go={navigate} logout={logout} onBalance={refreshWallet} />
        <ProfilePanel token={token} profile={profile} onProfile={setProfile} kind={panel} close={() => go('/protected/profile')} go={go} /></>
    } else if (panel === 'search') {
      content = <><ProfileHome token={token} profile={profile} wallet={wallet} walletRefreshing={walletQuery.isFetching} go={navigate} logout={logout} onBalance={refreshWallet} />
        <ProfilePlayerSearch token={token} close={() => go('/protected/profile')} /></>
    } else content = <ProfileHome token={token} profile={profile} wallet={wallet} walletRefreshing={walletQuery.isFetching} go={navigate} logout={logout} onBalance={refreshWallet} />
  } else if (token && path === '/protected/invite') content = <InvitePage token={token} name={profile?.displayName} />
  else if (token && path === '/protected/support') content = <HelpCenter token={token} go={go} />
  else if (token && path === '/protected/offers') content = <div className="destination offers-page"><PromotionsPage promotions={promotions} token={token} onWallet={() => requireLogin('/protected/profile?panel=deposits&action=deposit')} onDeposit={() => requireLogin('/protected/profile?panel=deposits&action=deposit')} onLogin={() => requireLogin('/protected')} onBalance={refreshWallet} /></div>
  else if (path === '/auth/update-password') content = <PasswordPage go={go} loggedIn={Boolean(token)} />
  else content = <Lobby games={token ? games : previewGames} gamesLoading={Boolean(token && isPlayer && catalogueQuery.isPending)} name={profile?.displayName} token={token} onBalance={token ? refreshWallet : undefined} onLogin={() => requireLogin('/protected')} onGame={g => requireLogin('/?game=' + encodeURIComponent(g.slug))}
    onDeposit={() => requireLogin('/protected/profile?panel=deposits&action=deposit')} onWithdraw={() => requireLogin('/protected/profile?panel=withdrawals&action=withdraw')} />
  return <div className={'legacy-app' + (isAdminRoute ? ' tenant-admin-legacy' : '')}>
    {exitConfirm && token && gameSlug && <GameExitConfirm onKeep={() => setExitConfirm(false)} onLeave={leaveGame} />}
    <div className={'legacy-column' + (token && gameSlug ? ' game-column' : '') + (isAdminRoute ? ' tenant-admin-column' : '')}>
      {isAdminRoute ? content : <>
      {lobby && <header className="x111-header">
        <PwaInstallPrompt />
        <div className="x111-header-inner">
        <button className="x111-menu-button" onClick={() => setMenu(true)} aria-label="Open menu"><ListStart size={22} /></button>
        <button className="x111-logo-button" onClick={() => go('/')} aria-label="X111 home"><img src="/brand/x111/logo.webp" alt="X111" /></button>
        {!token ? <div className="x111-header-actions"><button className="x111-login" onClick={() => authNavigate('login')}>Log in</button><button className="x111-register" onClick={() => authNavigate('signup')}>Register</button></div> :
          <div className="x111-header-actions">
            <div className="x111-wallet">
              <button type="button" className="x111-wallet-balance" onClick={() => setFinance('menu')} aria-label="Open wallet">
                {wallet?.currency ?? 'PKR'} {wallet ? Number(wallet.balance).toLocaleString('en-PK', { maximumFractionDigits: 2 }) : '...'}
              </button>
              <button type="button" className="x111-wallet-refresh" onClick={() => { if (!walletQuery.isFetching) void refreshWallet() }} disabled={walletQuery.isFetching} aria-label={walletQuery.isFetching ? 'Refreshing wallet balance' : 'Refresh wallet balance'}>
                <RefreshCw size={14} className={walletQuery.isFetching ? 'is-spinning' : ''} />
              </button>
            </div>
            <div className="header-deposit-wrap" ref={depositMenuRef}>
              <button type="button" className="x111-register header-deposit-trigger" aria-haspopup="menu" aria-expanded={depositMenuOpen} onClick={() => setDepositMenuOpen(open => !open)}>
                Deposit <ChevronDown size={14} className={depositMenuOpen ? 'deposit-chevron-open' : ''} /><b className="header-deposit-bonus">+7%</b>
              </button>
              {depositMenuOpen && <div className="header-deposit-menu" role="menu" aria-label="Wallet actions">
                <button type="button" role="menuitem" onClick={() => { setDepositMenuOpen(false); setFinance('deposit') }}><ArrowDownToLine size={16} />Deposit</button>
                <button type="button" role="menuitem" onClick={() => { setDepositMenuOpen(false); setFinance('withdraw') }}><ArrowUpFromLine size={16} />Withdraw</button>
              </div>}
            </div>
          </div>}
      </div></header>}
      {visibleError && <div className="app-error" role="alert">{visibleError}</div>}
      {content}
    {!gameSlug && (lobby || path.startsWith('/protected/')) && <BottomNav path={path} loggedIn={Boolean(token)} token={token} go={go} requireLogin={requireLogin} />}
    {lobby && !gameSlug && !authMode && <ContactWidget key={token ?? 'guest'} token={token} onSupport={() => token ? go('/protected/support#faq') : go('/auth/login', { next: '/protected/support#faq', returnTo: '/' })} />}
    {lobby && !gameSlug && token && <DailySpinWidget token={token} onBalance={refreshWallet} onDeposit={() => setFinance('deposit')} hideTrigger />}
    {menu && <LobbyMenu close={() => setMenu(false)} loggedIn={Boolean(token)}
      onInstall={() => setInstallOpen(true)}
      balance={wallet ? `${wallet.currency} ${Number(wallet.balance).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : undefined}
      userName={profile?.displayName || profile?.username || profile?.email || undefined} avatarUrl={profile?.avatarUrl}
      refreshing={walletQuery.isFetching} onRefresh={() => { void refreshWallet() }} onWallet={() => setFinance('menu')}
      onDeposit={() => setFinance('deposit')} onWithdraw={() => setFinance('withdraw')}
      requireLogin={p => requireLogin(p)} />}
    {token && sheetAction && <FinanceSheet token={token} wallet={wallet} refresh={refreshWallet} action={sheetAction} close={closeFinance} openDeposit={() => setFinance('deposit')} openWithdraw={() => setFinance('withdraw')} onNavigate={go}
      onDepositSubmitted={id => {
        setPendingDepositId(id)
        if (pendingDepositStorageKey) {
          try { localStorage.setItem(pendingDepositStorageKey, id) } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Unable to save pending deposit status.')
          }
        }
      }} />}
    <PwaInstall open={installOpen && !authMode && !gameSlug} onClose={closeInstall} />
      </>}
    </div>
    <GameResultFxLayer />
    {authMode && ready && <AuthDialog key={authMode} mode={authMode} onMode={authNavigate} onClose={closeAuth} onSession={onSession} referralCode={url.searchParams.get('ref') || (window.history.state as { ref?: string } | null)?.ref} />}
    {(!ready || navigating) && <NavigationLoader />}
  </div>
}
export default App

