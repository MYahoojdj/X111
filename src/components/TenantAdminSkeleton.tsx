type TenantAdminSkeletonPage = 'dashboard' | 'users' | 'games' | 'finance' | 'accounts' | 'settings'

function SkeletonShape({ className = '' }: { className?: string }) {
  return <span className={`tenant-admin-skeleton-shape ${className}`} aria-hidden="true" />
}

function DashboardSkeleton() {
  return (
    <div className="tenant-admin-page tenant-admin-skeleton-page">
      <section className="tenant-admin-skeleton-hero">
        <div className="tenant-admin-skeleton-copy">
          <SkeletonShape className="is-eyebrow" />
          <SkeletonShape className="is-title" />
          <SkeletonShape className="is-description" />
        </div>
        <div className="tenant-admin-skeleton-hero-stats">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index}><SkeletonShape className="is-value" /><SkeletonShape className="is-label" /></div>
          ))}
        </div>
      </section>
      <section className="tenant-admin-skeleton-section">
        <SkeletonShape className="is-eyebrow" />
        <div className="tenant-admin-skeleton-stat-grid">
          {Array.from({ length: 6 }, (_, index) => (
            <article key={index}>
              <SkeletonShape className="is-label" />
              <SkeletonShape className="is-value" />
              <SkeletonShape className="is-description" />
            </article>
          ))}
        </div>
      </section>
      <section className="tenant-admin-skeleton-shortcuts">
        {Array.from({ length: 4 }, (_, index) => (
          <article key={index}>
            <SkeletonShape className="is-icon" />
            <div><SkeletonShape className="is-label" /><SkeletonShape className="is-description" /></div>
            <SkeletonShape className="is-arrow" />
          </article>
        ))}
      </section>
    </div>
  )
}

function UserSkeleton() {
  return (
    <div className="tenant-admin-page tenant-admin-skeleton-page">
      <div className="tenant-admin-skeleton-page-heading">
        <div className="tenant-admin-skeleton-copy">
          <SkeletonShape className="is-eyebrow" />
          <SkeletonShape className="is-title" />
          <SkeletonShape className="is-description" />
        </div>
        <SkeletonShape className="is-button" />
      </div>
      <section className="tenant-admin-directory tenant-admin-skeleton-directory">
        <div className="tenant-admin-skeleton-toolbar">
          <SkeletonShape className="is-search" />
          <SkeletonShape className="is-select" />
          <SkeletonShape className="is-select" />
        </div>
        <div className="tenant-admin-skeleton-pills">
          {Array.from({ length: 5 }, (_, index) => <SkeletonShape key={index} className="is-pill" />)}
        </div>
        <div className="tenant-admin-skeleton-user-table">
          <div className="tenant-admin-skeleton-user-row is-header">
            {Array.from({ length: 7 }, (_, index) => <SkeletonShape key={index} className="is-cell" />)}
          </div>
          {Array.from({ length: 5 }, (_, row) => (
            <div className="tenant-admin-skeleton-user-row" key={row}>
              {Array.from({ length: 7 }, (_, column) => <SkeletonShape key={column} className={`is-cell is-column-${column}`} />)}
            </div>
          ))}
        </div>
        <div className="tenant-admin-skeleton-user-cards">
          {Array.from({ length: 3 }, (_, index) => (
            <article key={index}>
              <div><SkeletonShape className="is-avatar" /><SkeletonShape className="is-user-name" /></div>
              <div className="tenant-admin-skeleton-card-details">
                <SkeletonShape className="is-detail" /><SkeletonShape className="is-detail" />
              </div>
            </article>
          ))}
        </div>
        <div className="tenant-admin-skeleton-pagination">
          <SkeletonShape className="is-description" />
          <SkeletonShape className="is-button" />
        </div>
      </section>
    </div>
  )
}

function GamesSkeleton() {
  return (
    <div className="tenant-admin-page tenant-admin-skeleton-page">
      <div className="tenant-admin-skeleton-page-heading">
        <div className="tenant-admin-skeleton-copy">
          <SkeletonShape className="is-eyebrow" />
          <SkeletonShape className="is-title" />
          <SkeletonShape className="is-description" />
        </div>
        <SkeletonShape className="is-button" />
      </div>
      <section className="tenant-admin-games-section tenant-admin-skeleton-games">
        <div className="tenant-admin-skeleton-games-heading">
          <SkeletonShape className="is-label" />
          <SkeletonShape className="is-description" />
        </div>
        <div className="tenant-admin-skeleton-games-table">
          <div className="is-header">{Array.from({ length: 6 }, (_, index) => <SkeletonShape key={index} className="is-cell" />)}</div>
          {Array.from({ length: 6 }, (_, row) => (
            <div key={row}>
              {Array.from({ length: 6 }, (_, column) => <SkeletonShape key={column} className={`is-cell is-column-${column}`} />)}
            </div>
          ))}
        </div>
        <div className="tenant-admin-skeleton-games-cards">
          {Array.from({ length: 3 }, (_, index) => (
            <article key={index}>
              <div><SkeletonShape className="is-avatar" /><SkeletonShape className="is-user-name" /></div>
              <div className="tenant-admin-skeleton-card-details">
                <SkeletonShape className="is-detail" /><SkeletonShape className="is-detail" />
              </div>
              <SkeletonShape className="is-button" />
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

function FinanceSkeleton() {
  return (
    <div className="tenant-admin-skeleton-finance" role="status" aria-label="Loading finance records">
      <div className="tenant-admin-skeleton-finance-table">
        <div className="tenant-admin-skeleton-finance-row is-header">
          {Array.from({ length: 8 }, (_, index) => <SkeletonShape key={index} className="is-cell" />)}
        </div>
        {Array.from({ length: 4 }, (_, row) => (
          <div className="tenant-admin-skeleton-finance-row" key={row}>
            {Array.from({ length: 8 }, (_, column) => <SkeletonShape key={column} className={`is-cell is-column-${column}`} />)}
          </div>
        ))}
      </div>
      <div className="tenant-admin-skeleton-finance-cards">
        {Array.from({ length: 3 }, (_, index) => (
          <article key={index}>
            <div><SkeletonShape className="is-avatar" /><SkeletonShape className="is-user-name" /></div>
            <div className="tenant-admin-skeleton-card-details">
              <SkeletonShape className="is-detail" /><SkeletonShape className="is-detail" />
              <SkeletonShape className="is-detail" /><SkeletonShape className="is-detail" />
            </div>
          </article>
        ))}
      </div>
      <span className="tenant-admin-skeleton-sr-only">Loading finance records…</span>
    </div>
  )
}

function AccountsSkeleton() {
  return (
    <div className="tenant-payment-account-list tenant-admin-skeleton-accounts" role="status" aria-label="Loading payment accounts">
      {Array.from({ length: 3 }, (_, index) => (
        <article className="tenant-payment-account-card" key={index}>
          <div className="tenant-payment-account-copy">
            <div className="tenant-payment-badges">
              <SkeletonShape className="is-pill" /><SkeletonShape className="is-pill is-small" />
              <SkeletonShape className="is-pill is-small" />
            </div>
            <SkeletonShape className="is-account-name" />
            <SkeletonShape className="is-account-detail" />
          </div>
          <div className="tenant-payment-usage">
            <div><SkeletonShape className="is-detail" /><SkeletonShape className="is-detail is-short" /></div>
            <SkeletonShape className="is-progress" />
            <div className="tenant-admin-skeleton-account-actions">
              <SkeletonShape className="is-button" /><SkeletonShape className="is-button" />
              <SkeletonShape className="is-button" /><SkeletonShape className="is-button" />
            </div>
          </div>
        </article>
      ))}
      <span className="tenant-admin-skeleton-sr-only">Loading payment accounts…</span>
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div className="tenant-admin-skeleton-settings-stack" role="status" aria-label="Loading tenant settings">
      <section className="tenant-admin-settings-card tenant-admin-skeleton-discord">
        <div className="tenant-admin-skeleton-discord-heading">
          <div className="tenant-admin-skeleton-settings-copy">
            <SkeletonShape className="is-eyebrow" />
            <SkeletonShape className="is-label" />
            <SkeletonShape className="is-description" />
          </div>
          <SkeletonShape className="is-button" />
        </div>
        <div className="tenant-admin-skeleton-discord-grid">
          {Array.from({ length: 2 }, (_, index) => (
            <div className="tenant-admin-skeleton-discord-channel" key={index}>
              <SkeletonShape className="is-label" />
              <SkeletonShape className="is-input" />
              <SkeletonShape className="is-description" />
              <SkeletonShape className="is-event" />
              <SkeletonShape className="is-event" />
              <SkeletonShape className="is-event" />
              <SkeletonShape className="is-button" />
            </div>
          ))}
        </div>
        <div className="tenant-admin-skeleton-settings-footer">
          <SkeletonShape className="is-button" />
        </div>
      </section>
      <section className="tenant-admin-settings-card tenant-admin-skeleton-settings">
        <div className="tenant-admin-settings-intro">
          <SkeletonShape className="is-settings-icon" />
          <div className="tenant-admin-skeleton-settings-copy">
            <SkeletonShape className="is-label" />
            <SkeletonShape className="is-description" />
          </div>
        </div>
        <div className="tenant-admin-skeleton-settings-grid">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index}><SkeletonShape className="is-label" /><SkeletonShape className="is-input" /></div>
          ))}
        </div>
        <div className="tenant-admin-skeleton-settings-footer">
          <SkeletonShape className="is-description" />
          <SkeletonShape className="is-button" />
        </div>
      </section>
      <span className="tenant-admin-skeleton-sr-only">Loading tenant settings…</span>
    </div>
  )
}

export function TenantAdminSkeleton({ page }: { page: TenantAdminSkeletonPage }) {
  if (page === 'dashboard') return <DashboardSkeleton />
  if (page === 'users') return <UserSkeleton />
  if (page === 'games') return <GamesSkeleton />
  if (page === 'finance') return <FinanceSkeleton />
  if (page === 'accounts') return <AccountsSkeleton />
  return <SettingsSkeleton />
}
