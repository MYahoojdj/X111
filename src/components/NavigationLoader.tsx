export function NavigationLoader() {
  return <div className="navigation-loader" role="status" aria-label="Loading X111">
    <span className="sr-only">Loading X111</span>
    <div className="navigation-loader-frame">
      <div className="navigation-loader-progress" aria-hidden="true" />
      <div className="navigation-loader-tile">
        <img src="/brand/x111/splash-logo.webp" alt="" loading="eager" fetchPriority="high" />
      </div>
    </div>
  </div>
}
