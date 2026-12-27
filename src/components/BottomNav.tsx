import { PlayerNavIcon, type PlayerNavIconName } from './PlayerNavIcon'
import { usePlayerSpinStatus } from '../lib/player-queries'

export function BottomNav({ path, loggedIn, token, go, requireLogin }: {
  path: string; loggedIn: boolean; token?: string; go: (path: string) => void; requireLogin: (path: string) => void
}) {
  const spinAvailable = usePlayerSpinStatus(token, loggedIn).data?.available
  function item(label: string, icon: PlayerNavIconName | 'promo', active: boolean, click: () => void, badge?: string) {
    return <button type="button" className={'dock-item' + (active ? ' active' : '')} aria-label={label} aria-current={active ? 'page' : undefined} onClick={click}>
      <span className={'dock-icon' + (icon === 'promo' ? ' dock-promo-icon' : '')}>
        {icon === 'promo' ? <img src="/brand/x111/promo-gift.webp" alt="" /> : <PlayerNavIcon name={icon} />}
        {badge && <b className={'dock-badge' + (badge === '1' ? ' is-count' : '')}>{badge}</b>}
      </span><span>{label}</span>
    </button>
  }
  return <nav className="dock-wrap" aria-label="Bottom navigation"><div className="dock">
    {item('Home', 'home', path === '/' || path === '/protected', () => go('/'))}
    {item('Promo', 'promo', path.startsWith('/protected/offers'), () => requireLogin('/protected/offers'), spinAvailable ? '1' : undefined)}
    {item('Deposit', 'deposit', false, () => requireLogin('/protected/profile?panel=deposits&action=deposit'), '+7%')}
    {item('Support', 'support', path.startsWith('/protected/support'), () => requireLogin('/protected/support'))}
    {item('Profile', 'profile', path.startsWith('/protected/profile'), () => requireLogin('/protected/profile'))}
  </div></nav>
}
