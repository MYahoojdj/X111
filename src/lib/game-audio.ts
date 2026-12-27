const backgrounds: Record<string, string> = {
  coinflip: '/sounds/coin-flip/bg-sound.mp3',
  dice: '/sounds/dice-roll/bg-sound.mp3',
  'lucky-seven': '/sounds/dice-roll/bg-sound.mp3',
  'jhandi-munda': '/sounds/dice-roll/bg-sound.mp3',
  'hi-lo': '/sounds/hi-lo/bg-sound.mp3',
  limbo: '/sounds/limbo/bg-sound.mp3',
  mines: '/sounds/mines/bg-sound.mp3',
  skyrise: '/sounds/skyrise/bg-sound.mp3',
  aviator: '/sounds/skyrise/bg-sound.mp3',
  'dragon-tiger': '/sounds/dragon-tiger/bg-loop.mp3',
  'teen-patti': '/sounds/teen-patti/bg-loop.mp3',
  'tower-crash': '/sounds/tower-crash/music.wav',
}
const actions: Record<string, string> = {
  coinflip: '/sounds/coin-flip/coin-flip.mp3',
  dice: '/sounds/dice-roll/dice-roll.mp3',
  'lucky-seven': '/sounds/dice-roll/dice-roll.mp3',
  'jhandi-munda': '/sounds/dice-roll/dice-roll.mp3',
  'dragon-tiger': '/sounds/dragon-tiger/chip-place.mp3',
  'teen-patti': '/sounds/teen-patti/card-deal.wav',
  skyrise: '/sounds/button-click.mp3',
  'tower-crash': '/sounds/tower-crash/release.wav',
}
const muted = () => localStorage.getItem('nex11-muted') === 'true'
export function soundLevels() {
  const read = (key: string, fallback: number) => {
    const value = localStorage.getItem(key)
    return value === null ? fallback : Math.max(0, Math.min(1, Number(value) || 0))
  }
  return { music: read('nex11-music-volume', 0.25), effects: read('nex11-effects-volume', 0.55) }
}

type Background = { audio: HTMLAudioElement; refs: number; release: () => void; start: () => void }
const playing = new Map<string, Background>()

function acquireBackground(game: string): Background | undefined {
  if (!backgrounds[game]) return undefined
  const existing = playing.get(game)
  if (existing) { existing.refs++; existing.start(); return existing }
  const audio = new Audio(backgrounds[game])
  audio.loop = true
  let active = true
  const gestures = ['pointerdown', 'keydown', 'touchstart'] as const
  const removeGestures = () => gestures.forEach(event => window.removeEventListener(event, start))
  function start() {
    if (!active || muted() || document.hidden) return
    audio.volume = soundLevels().music * (game === 'skyrise' || game === 'aviator' ? 0.55 : 1)
    void audio.play().then(removeGestures).catch(() => {
      if (active && !muted()) gestures.forEach(event => window.addEventListener(event, start))
    })
  }
  function sync() {
    audio.volume = soundLevels().music * (game === 'skyrise' || game === 'aviator' ? 0.55 : 1)
    if (muted() || document.hidden) { audio.pause(); removeGestures() }
    else start()
  }
  window.addEventListener('nex11-sound-settings', sync)
  document.addEventListener('visibilitychange', sync)
  const background: Background = { audio, refs: 1, start, release() {
    if (--background.refs > 0) return
    active = false; audio.pause(); removeGestures()
    window.removeEventListener('nex11-sound-settings', sync)
    document.removeEventListener('visibilitychange', sync)
    playing.delete(game)
  } }
  playing.set(game, background)
  start()
  return background
}

export function createGameAudio(game: string) {
  const background = acquireBackground(game)
  let effect: HTMLAudioElement | null = null
  let chipEffect: HTMLAudioElement | null = null
  let chipStopTimer: ReturnType<typeof setTimeout> | null = null
  const sync = () => {
    if (muted()) { effect?.pause(); chipEffect?.pause() }
  }
  window.addEventListener('nex11-sound-settings', sync)
  function play(src: string, volume = soundLevels().effects) {
    if (muted() || document.hidden) return
    effect?.pause()
    effect = new Audio(src)
    effect.volume = volume
    void effect.play().catch(() => {})
  }
  return {
    activate() { background?.start() },
    action() { play(actions[game] ?? '/sounds/button-click.mp3') },
    skyCrash() { play('/sounds/skyrise/skyrise-sprite.mp3', soundLevels().effects * 0.7) },
    flyAway() { play('/sounds/skyrise/skyrise-sprite.mp3', soundLevels().effects * 0.7) },
    tableWinner(side: 'dragon' | 'tiger' | 'tie') {
      if (game === 'dragon-tiger' && side !== 'tie') play('/sounds/dragon-tiger/' + side + '-roar.mp3')
    },
    result(won: boolean) { play(won ? '/sounds/win.mp3' : '/sounds/loss.mp3') },
    tick() { play('/sounds/button-click.mp3', soundLevels().effects * 0.3) },
    chipPlace() {
      if (game !== 'dragon-tiger' || muted() || document.hidden) return
      if (!chipEffect) chipEffect = new Audio('/sounds/dragon-tiger/chip-place.mp3')
      if (!chipEffect.paused) return
      chipEffect.volume = soundLevels().effects * 0.7
      chipEffect.currentTime = 0
      void chipEffect.play().then(() => {
        if (chipStopTimer) clearTimeout(chipStopTimer)
        chipStopTimer = setTimeout(() => chipEffect?.pause(), 1200)
      }).catch(() => {})
    },
    dispose() {
      background?.release()
      effect?.pause()
      chipEffect?.pause()
      if (chipStopTimer) clearTimeout(chipStopTimer)
      window.removeEventListener('nex11-sound-settings', sync)
    },
  }
}
