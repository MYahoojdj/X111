import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

const slides = [
  'PakFun referral promotion',
  'X111 agent commission promotion',
  'X111 sign-up and app promotion',
  'X111 VIP member privileges',
  'X111 slot games promotion',
]

const highlights = [
  [88, 'ZS777'], [89, '877bet'], [90, '288win'], [91, '388win'], [92, '588win'],
  [93, '788win'], [94, '988win'], [95, 'HM777'], [96, 'HB777'], [97, 'AT777'],
  [78, 'C555'], [79, 'AP999'], [80, 'BV999'], [81, 'CT999'], [82, 'ZS999'],
  [83, 'WC777'], [84, 'ZC777'], [85, 'TG777'], [86, 'CZ777'], [87, 'GT777'],
] as const

export function LobbyShowcase() {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [highlightsPlaying, setHighlightsPlaying] = useState(false)
  const [interacting, setInteracting] = useState(false)
  const touchStart = useRef<number | null>(null)
  const rail = useRef<HTMLUListElement>(null)
  const railHovered = useRef(false)
  const resumeHighlightsAt = useRef(0)
  const drag = useRef<{ x: number; scrollLeft: number } | null>(null)

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      setPlaying(!preference.matches)
      setHighlightsPlaying(!preference.matches)
    }
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!playing || interacting) return
    const timer = window.setTimeout(() => setIndex(current => (current + 1) % slides.length), 5500)
    return () => window.clearTimeout(timer)
  }, [index, interacting, playing])

  useEffect(() => {
    const element = rail.current
    if (!element || !highlightsPlaying) return
    let frame: number
    let previousTime = 0
    let remainder = 0
    let direction = 1
    const animate = (time: number) => {
      const elapsed = previousTime ? Math.min(time - previousTime, 50) : 0
      previousTime = time
      if (time >= resumeHighlightsAt.current && !railHovered.current && !drag.current && document.activeElement !== element && !document.hidden) {
        const last = element.scrollWidth - element.clientWidth
        if (last > 0) {
          if (element.scrollLeft >= last - 1) direction = -1
          if (element.scrollLeft <= 0) direction = 1
          const distance = remainder + elapsed * 0.032
          const pixels = Math.floor(distance)
          remainder = distance - pixels
          if (pixels) element.scrollLeft += pixels * direction
        }
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [highlightsPlaying])

  const autoplaying = playing || highlightsPlaying

  return <>
    <section className="lobby-showcase" aria-label="Featured promotions"
      onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
      onTouchStart={event => { touchStart.current = event.touches[0].clientX }}
      onTouchCancel={() => { touchStart.current = null }}
      onTouchEnd={event => {
        if (touchStart.current === null) return
        const distance = touchStart.current - event.changedTouches[0].clientX
        touchStart.current = null
        if (Math.abs(distance) >= 40) {
          setPlaying(false)
          setIndex(current => (current + Math.sign(distance) + slides.length) % slides.length)
        }
      }}>
      <div className="showcase-slide">
        {slides.map((title, slide) => <img key={title} src={`/brand/x111/slide-${slide + 1}.webp`} alt={title} aria-hidden={slide !== index} className={slide === index ? 'active' : ''} />)}
        {index === 2 && <button type="button" className="showcase-install" aria-label="Install the X111 app" onClick={() => {
          setPlaying(false)
          window.dispatchEvent(new Event('x111:install-app'))
        }} />}
      </div>
      <div className="showcase-controls">
        {slides.map((title, slide) => <button type="button" key={title} aria-label={`Show ${title}`} aria-pressed={slide === index} onClick={() => { setPlaying(false); setIndex(slide) }}><i className={slide === index ? 'active' : ''} /></button>)}
        <button type="button" className="showcase-play" aria-label={autoplaying ? 'Pause automatic promotions' : 'Play automatic promotions'} onClick={() => {
          const next = !autoplaying
          setPlaying(next)
          setHighlightsPlaying(next)
        }}>{autoplaying ? <Pause size={13} /> : <Play size={13} />}</button>
      </div>
    </section>
    <section aria-label="Marketing highlights">
      <ul ref={rail} tabIndex={0} aria-label="Scroll through marketing artwork" className="lobby-highlight-rail"
        onPointerEnter={event => { if (event.pointerType === 'mouse') railHovered.current = true }}
        onPointerLeave={() => { railHovered.current = false }}
        onTouchStart={() => { resumeHighlightsAt.current = Infinity }}
        onTouchEnd={event => { if (!event.touches.length) resumeHighlightsAt.current = performance.now() + 900 }}
        onTouchCancel={() => { resumeHighlightsAt.current = performance.now() + 900 }}
        onPointerDown={event => {
          if (event.pointerType !== 'mouse' || event.button !== 0) return
          drag.current = { x: event.clientX, scrollLeft: event.currentTarget.scrollLeft }
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={event => {
          if (event.pointerType === 'mouse' && drag.current) event.currentTarget.scrollLeft = drag.current.scrollLeft + drag.current.x - event.clientX
        }}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
        onLostPointerCapture={() => { drag.current = null }}>
        {highlights.map(([id, name]) => <li key={id}><img src={`/brand/x111/marketing-image-${id}.webp`} alt={name} draggable={false} loading="lazy" /></li>)}
      </ul>
    </section>
  </>
}
