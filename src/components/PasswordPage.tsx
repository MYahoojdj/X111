import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'

export function PasswordPage({ go, loggedIn }: { go: (path: string) => void; loggedIn: boolean }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  return <main className="password-page">
    <header className="password-page-header">
      <button onClick={() => go('/')} aria-label="X111 home"><img src="/brand/x111/logo.webp" alt="X111" /></button>
      <button className="password-header-action" onClick={() => go(loggedIn ? '/protected/profile' : '/auth/login')}>Login</button>
    </header>
    <div className="password-page-content">
      <section className="password-card">
        <div className="password-card-brand"><span aria-hidden="true" /><span aria-hidden="true" /><img src="/brand/x111/logo.webp" alt="X111.com" /></div>
        <div className="password-card-body"><h1>New password</h1>
        <form onSubmit={event => { event.preventDefault(); setError(password !== confirm ? 'Passwords do not match.' : 'Password updates are unavailable here. Please contact support.') }}>
          <label>New password<span className="password-input"><LockKeyhole size={16} /><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="New password (4+ characters)" minLength={4} value={password} onChange={event => setPassword(event.target.value)} required /><button type="button" aria-label={showPassword ? 'Hide new password' : 'Show new password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <Eye size={17} /> : <EyeOff size={17} />}</button></span></label>
          <label>Confirm new password<span className="password-input"><LockKeyhole size={16} /><input type={showConfirm ? 'text' : 'password'} autoComplete="new-password" placeholder="Confirm new password" minLength={4} value={confirm} onChange={event => setConfirm(event.target.value)} required /><button type="button" aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'} onClick={() => setShowConfirm(value => !value)}>{showConfirm ? <Eye size={17} /> : <EyeOff size={17} />}</button></span></label>
          {error && <p className="password-unavailable" role="alert">{error}</p>}
          <button className="password-save" type="submit">Save password</button>
        </form>
        </div>
      </section>
      <p className="password-disclaimer">18+ only. Play responsibly. Gambling can be addictive.</p>
    </div>
  </main>
}
