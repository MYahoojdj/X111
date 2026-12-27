export const installDismissKey = 'X111-install-dismissed'

export function shouldSuggestInstall() {
  return !window.matchMedia('(display-mode: standalone)').matches &&
    Date.now() - Number(localStorage.getItem(installDismissKey) || 0) > 3600000
}
