import { useState } from 'react'
import { ArrowLeft, FileText } from 'lucide-react'
import { PlayerNavIcon } from './PlayerNavIcon'
import type { Profile } from '../lib/api/profile-wallet'
import { AccountPage } from './PlayerPages'
import { PaymentActionIcon } from './PaymentActionIcon'
import { ProfileInvitePanel } from './ProfileInvitePanel'
import { RecordsView } from './RecordsView'

export type ProfilePanelKind = 'profile' | 'records' | 'deposits' | 'withdrawals' | 'invite'

export function ProfilePanel({ token, profile, onProfile, kind, close, go }: {
  token: string
  profile: Profile | null
  onProfile: (profile: Profile) => void
  kind: ProfilePanelKind
  close: () => void
  go: (path: string) => void
}) {
  const [leaving, setLeaving] = useState(false)
  const title = kind === 'profile' ? 'Edit profile'
    : kind === 'records' ? 'My records'
    : kind === 'deposits' ? 'Deposits'
    : kind === 'withdrawals' ? 'Withdrawals'
    : 'Invite Friends'
  const subtitle = kind === 'invite' ? 'Earn every time a friend deposits and bets.'
    : undefined
  const icon = kind === 'records' ? <FileText size={22} />
    : kind === 'deposits' ? <PaymentActionIcon kind="deposit" className="size-6" />
    : kind === 'withdrawals' ? <PaymentActionIcon kind="withdraw" className="size-8" />
    : kind === 'profile' ? <PlayerNavIcon name="profile" className="size-6" />
    : undefined

  function back() {
    setLeaving(true)
    window.setTimeout(close, 220)
  }

  return <div className={'profile-panel-overlay' + (leaving ? ' is-leaving' : '')} role="presentation">
    <section className="profile-panel-shell" role="dialog" aria-modal="true" aria-label={title}>
      <header className="profile-panel-header">
        <button onClick={back} aria-label="Back"><ArrowLeft size={21} /></button>
        <h2>{title}</h2><span className="profile-panel-header-icon" aria-hidden="true">{icon}</span>
        {subtitle && <p>{subtitle}</p>}
      </header>
      <div className={'profile-panel-content' + (kind === 'profile' ? ' profile-edit-panel-content' : '')}>
        {kind === 'profile' && <AccountPage token={token} profile={profile} onProfile={onProfile} onBack={back} />}
        {kind === 'records' && <RecordsView token={token} kind="bets" />}
        {kind === 'deposits' && <RecordsView token={token} kind="deposits" />}
        {kind === 'withdrawals' && <RecordsView token={token} kind="withdrawals" />}
        {kind === 'invite' && <ProfileInvitePanel token={token} close={close} go={go} />}
      </div>
    </section>
  </div>
}
