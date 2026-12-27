import PrivacyPage from '../legacy/legal/privacy'
import TermsPage from '../legacy/legal/terms'
import ResponsiblePage from '../legacy/legal/responsible'

const links = [['Terms', '/legal/terms'], ['Privacy', '/legal/privacy'], ['Responsible', '/legal/responsible']] as const
export function LegalPages({ path, go }: { path: string; go: (path: string) => void }) {
  return <div className="legal-layout">
    <header><button onClick={() => go('/')}><img src="/brand/x111/logo.webp" alt="X111" /></button>
      <nav aria-label="Legal pages">{links.map(([label, href]) => <button key={href} className={path === href ? 'active' : ''} onClick={() => go(href)}>{label}</button>)}</nav>
    </header>
    <main>{path === '/legal/privacy' ? <PrivacyPage /> : path === '/legal/responsible' ? <ResponsiblePage /> : <TermsPage />}</main>
    <footer><button onClick={() => go('/')}>← Home</button><button onClick={() => go('/auth/login')}>Login</button><button onClick={() => go('/auth/sign-up')}>Sign Up</button><span>© 2026 X111</span></footer>
  </div>
}
