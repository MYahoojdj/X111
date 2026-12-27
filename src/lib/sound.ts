let clickAudio: HTMLAudioElement | null = null

export function playClick() {
  if (typeof window === 'undefined' || document.hidden || localStorage.getItem('nex11-muted') === 'true') return

  clickAudio ??= new Audio('/sounds/button-click.mp3')
  clickAudio.preload = 'auto'
  clickAudio.volume = 0.55
  clickAudio.currentTime = 0
  void clickAudio.play().catch(() => {})
}
