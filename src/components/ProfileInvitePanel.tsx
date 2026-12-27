import { useState } from 'react'
import { ArrowRight, Check, Copy, Users } from 'lucide-react'
import { usePlayerReferrals } from '../lib/player-queries'

export function ProfileInvitePanel({ token, close, go }: { token: string; close: () => void; go: (path: string) => void }) {
  const referralsQuery = usePlayerReferrals(token)
  const data = referralsQuery.data
  const [copyError, setCopyError] = useState('')
  const error = copyError || (referralsQuery.error instanceof Error ? referralsQuery.error.message : '')
  const [copied, setCopied] = useState(false)

  async function copy() {
    if (!data) return
    try {
      await navigator.clipboard.writeText(data.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch { setCopyError('Copy is unavailable in this browser.') }
  }

  return <div className="profile-invite-panel">
    <article className="profile-invite-ticket">
      <div><small>Earn per referral</small><strong>Rs 600</strong></div>
      <hr />
      <section><small>Your referral code</small><strong>{data?.code ?? '————————'}</strong>
        <button onClick={() => void copy()} disabled={!data}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy code'}</button>
      </section>
    </article>
    <button className="profile-invite-link" onClick={() => { close(); go('/protected/invite') }}>
      <span>Open invite page</span><i><ArrowRight size={16} /></i>
    </button>
    {error && <p className="profile-invite-error" role="alert">{error}</p>}
    <section className="profile-invite-recent">
      <h3>Recent referrals</h3>
      {data?.referrals.length ? data.referrals.slice(0, 5).map((referral, index) => <article key={referral.id}>
        <b>{index + 1}</b><span>Referral #{index + 1}<small>{new Date(referral.created_at).toLocaleDateString('en-PK')}</small></span>
        <strong>PKR {Number(referral.total_earned).toLocaleString('en-PK')}<small>{referral.status}</small></strong>
      </article>) : !data && !error ? <div className="profile-invite-loading">Loading referrals…</div>
        : <div className="profile-invite-empty"><Users size={20} /><span>No referrals yet. Share your code to start earning.</span></div>}
    </section>
  </div>
}
