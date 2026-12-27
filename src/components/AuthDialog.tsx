import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, UserRound, X } from 'lucide-react'
import { registerAccount, signIn, type ApiSession } from '../lib/api/auth'
import { setupProfile } from '../lib/api/profile-wallet'

function rememberedEmail() {
  try {
    return localStorage.getItem('x111:remembered-email') ?? ''
  } catch {
    return ''
  }
}

export function AuthDialog({ mode, onMode, onClose, onSession, referralCode }: {
  mode: 'login' | 'signup' | 'forgot'; onMode: (mode: 'login' | 'signup' | 'forgot') => void; onClose: () => void; onSession: (s: ApiSession) => void; referralCode?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(false)
  const [email] = useState(rememberedEmail)
  const [rememberEmail, setRememberEmail] = useState(Boolean(email))
  const [created, setCreated] = useState<ApiSession | null>(null)
  const [skipReferral, setSkipReferral] = useState(false)
  const [recoverySentFor, setRecoverySentFor] = useState<'forgot' | null>(null)
  const recoverySent = recoverySentFor === 'forgot'
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    panel.current?.querySelector('input')?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose() }
    document.addEventListener('keydown', key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = overflow; previous?.focus() }
  }, [onClose, busy, mode])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    if (mode === 'signup' && form.get('password') !== form.get('confirm')) { setError('Passwords do not match.'); return }
    setBusy(true); setError('')
    try {
      const credentials = { email: String(form.get('email') ?? '').trim(), password: String(form.get('password') ?? '') }
      const s = created ?? await (mode === 'login' ? signIn(credentials) : registerAccount(credentials))
      if (mode === 'login') {
        try {
          if (rememberEmail) localStorage.setItem('x111:remembered-email', credentials.email)
          else localStorage.removeItem('x111:remembered-email')
        } catch {
          // Browser storage is optional.
        }
      }
      if (mode === 'signup') {
        setCreated(s)
        await setupProfile(s.sessionToken, skipReferral ? undefined : String(form.get('referral') ?? '').trim() || undefined)
      }
      onSession(s)
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to continue.') }
    finally { setBusy(false) }
  }
  return <div className="auth-overlay" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose() }}>
    <div className="auth-dialog-wrap" ref={panel}>
      <div className="x111-auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title" aria-busy={busy}>
        <div className="x111-auth-brand">
          <span aria-hidden />
          <span aria-hidden />
          <img src="/brand/x111/logo.webp" alt="X111" />
        </div>
        {busy && <div className="auth-submitting-overlay" data-auth-loading role="status" aria-live="polite">
          <LoaderCircle aria-hidden className="auth-submitting-spinner" />
          {mode === 'login' ? 'Signing you in' : 'Creating your account'}
        </div>}
        <div className="x111-auth-body">
        {mode !== 'forgot' && <h1 id="auth-title" className="sr-only">{mode === 'login' ? 'Login' : 'Register'}</h1>}
        {mode !== 'forgot' && <nav className="x111-auth-tabs" aria-label="Account access">
          <button type="button" aria-current={mode === 'signup' ? 'true' : undefined} onClick={() => mode !== 'signup' && onMode('signup')}>Register</button>
          <button type="button" aria-current={mode === 'login' ? 'true' : undefined} onClick={() => mode !== 'login' && onMode('login')}>Login</button>
        </nav>}
        {mode === 'forgot' && <>
          <h1 id="auth-title">Reset password</h1>
          <p className="x111-auth-description">Enter your account email to receive a reset code.</p>
        </>}
        {mode === 'forgot' ? <>
          {recoverySent
            ? <div className="auth-success" role="status">We’ll send you a reset code shortly.</div>
            : <form onSubmit={(event) => {
                event.preventDefault()
                setRecoverySentFor('forgot')
              }}>
                <label>Email address<div className="x111-auth-field"><Mail size={16} /><input name="email" type="email" placeholder="Email address" autoComplete="email" required /></div></label>
                <button className="auth-submit" type="submit">Send reset code</button>
              </form>}
          <button className="x111-auth-back" onClick={() => {
            setRecoverySentFor(null)
            onMode('login')
          }}>Back to login</button>
        </> : <><form onSubmit={e => void submit(e)}>
          {!created && <>
            <label>Email address<div className="x111-auth-field"><UserRound size={16} /><input name="email" type="email" placeholder="Email address" defaultValue={email} autoComplete="username" autoCapitalize="none" required /></div></label>
            <label>Password<div className="x111-auth-field"><LockKeyhole size={16} /><input name="password" type={visible ? 'text' : 'password'} placeholder={mode === 'signup' ? 'Password (4+ characters)' : 'Password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'signup' ? 4 : undefined} required />
              <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
            {mode === 'signup' && <label>Confirm password<div className="x111-auth-field"><LockKeyhole size={16} /><input name="confirm" type={visible ? 'text' : 'password'} placeholder="Confirm password" autoComplete="new-password" required />
              <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>}
          </>}
          {mode === 'login' && <label className="x111-auth-remember"><input type="checkbox" checked={rememberEmail} onChange={e => setRememberEmail(e.target.checked)} /> Remember email</label>}
          {mode === 'signup' && referralCode && !skipReferral && <input type="hidden" name="referral" value={referralCode} />}
          {error && <div className="auth-error" role="alert">{error}</div>}
          {created && <p>Account created. Complete profile setup to continue.</p>}
          {created && referralCode && !skipReferral && <button type="button" className="text-link" onClick={() => { setSkipReferral(true); setError('') }}>Continue without referral</button>}
          <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : created ? 'Finish setup' : mode === 'login' ? 'Login' : 'Register'}</button>
        </form>
        {!created && mode === 'login' && <div className="x111-auth-links">
          <button type="button">Customer Service</button>
          <button type="button" onClick={() => onMode('forgot')}>Forgot Password</button>
        </div>}</>}
        </div>
      </div>
      <button className="auth-close" onClick={onClose} disabled={busy} hidden={busy} aria-label="Close"><X size={21} /></button>
    </div>
  </div>
}
