import { useState } from 'react'
import { Gift, Share2, Users } from 'lucide-react'
import { usePlayerReferrals } from '../lib/player-queries'

export function InvitePage({ token, name }: { token: string; name?: string | null }) {
  const referralsQuery = usePlayerReferrals(token)
  const data = referralsQuery.data
  const [notice, setNotice] = useState('')
  const link = data ? `${window.location.origin}/auth/sign-up?ref=${encodeURIComponent(data.code)}` : ''
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice('Copied.') } catch { setNotice('Copy is unavailable in this browser.') }
  }
  async function share() {
    if (navigator.share) { try { await navigator.share({ title: 'X111', url: link }) } catch { /* Sharing was dismissed. */ } }
    else await copy(link)
  }
  return <main className="destination invite-page">
    <span className="destination-tag"><Gift size={13} /> Invite Program</span><h1>Bring players in.<br /><em>Keep earning.</em></h1>
    <p className="destination-intro">Share your personal code and earn a 5% lifetime commission from every referral&apos;s activity.</p>
    <section className="invite-ticket"><div><small>Your referral code</small><span>{name || 'Player'}</span></div>
      <strong>{data?.code || '--------'}</strong><hr /><p>{link || 'Loading invite link…'}</p>
      <footer><button disabled={!data} onClick={() => void copy(data!.code)}>Copy code</button><button disabled={!data} onClick={() => void copy(link)}>Copy link</button><button disabled={!data} onClick={() => void share()}><Share2 size={14} /> Share</button></footer>
    </section>
    {notice && <p role="status">{notice}</p>}
    {referralsQuery.error && <p role="status">{referralsQuery.error instanceof Error ? referralsQuery.error.message : 'Unable to load referrals.'}</p>}
    {data && <div className="invite-stats">{[['Commission','5%'],['Players',data.summary.total],['Earned',Number(data.summary.earned).toLocaleString('en-PK')]].map(([label,value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>}
    <section className="invite-steps"><h2>How it works</h2><div className="invite-step-list"><span aria-hidden="true" />{[['Share your code','Send your code or invite link to players you trust.'],['They register','New users sign up using your referral code.'],['You earn automatically','Referral earnings accumulate as eligible activity is settled.']].map(([title,desc],i) => <article key={title}><b>0{i+1}</b><div><strong>{title}</strong><p>{desc}</p></div></article>)}</div></section>
    <section className="invite-recent"><h2>Recent referrals</h2>{data?.referrals.length ? data.referrals.map(r => <article key={r.id}><b>{(r.username || 'P')[0].toUpperCase()}</b><span>{r.username || 'New player'}<small>Joined {new Date(r.created_at).toLocaleDateString()}</small></span><strong>PKR {Number(r.total_earned).toLocaleString('en-PK')}<small> {r.status}</small></strong></article>) : <div className="invite-empty"><span><Users size={24} /></span><strong>No referrals yet</strong><small>Start sharing your code to unlock commission earnings</small></div>}</section>
  </main>
}
