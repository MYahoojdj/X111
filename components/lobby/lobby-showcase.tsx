"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { BRAND_ASSETS, INSTALL_APP_EVENT } from "@/lib/brand";

const slides = [
  "PakFun referral promotion",
  "X111 agent commission promotion",
  "X111 sign-up and app promotion",
  "X111 VIP member privileges",
  "X111 slot games promotion",
];

const highlights = [
  [88, "ZS777"], [89, "877bet"], [90, "288win"], [91, "388win"], [92, "588win"],
  [93, "788win"], [94, "988win"], [95, "HM777"], [96, "HB777"], [97, "AT777"],
  [78, "C555"], [79, "AP999"], [80, "BV999"], [81, "CT999"], [82, "ZS999"],
  [83, "WC777"], [84, "ZC777"], [85, "TG777"], [86, "CZ777"], [87, "GT777"],
] as const;

export function LobbyShowcase() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [highlightsPlaying, setHighlightsPlaying] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const touchStart = useRef<number | null>(null);
  const rail = useRef<HTMLUListElement>(null);
  const railHovered = useRef(false);
  const resumeHighlightsAt = useRef(0);
  const drag = useRef<{ x: number; scrollLeft: number } | null>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setPlaying(!preference.matches);
      setHighlightsPlaying(!preference.matches);
    };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!playing || interacting) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % slides.length), 5500);
    return () => window.clearTimeout(timer);
  }, [index, interacting, playing]);

  useEffect(() => {
    const element = rail.current;
    if (!element || !highlightsPlaying) return;

    let frame: number;
    let previousTime = 0;
    let remainder = 0;
    let direction = 1;

    function animate(time: number) {
      if (!element) return;
      const elapsed = previousTime ? Math.min(time - previousTime, 50) : 0;
      previousTime = time;

      if (time >= resumeHighlightsAt.current && !railHovered.current && !drag.current && document.activeElement !== element && !document.hidden) {
        const last = element.scrollWidth - element.clientWidth;
        if (last > 0) {
          if (element.scrollLeft >= last - 1) direction = -1;
          if (element.scrollLeft <= 0) direction = 1;
          const distance = remainder + elapsed * 0.032;
          const pixels = Math.floor(distance);
          remainder = distance - pixels;
          if (pixels) element.scrollLeft += pixels * direction;
        }
      }

      frame = requestAnimationFrame(animate);
    }

    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [highlightsPlaying]);

  const autoplaying = playing || highlightsPlaying;

  return (
    <>
      <section
        aria-label="Featured promotions"
        className="relative !mt-0 overflow-hidden rounded-xl border border-[#2a3b52] bg-[#070e18]"
        onMouseEnter={() => setInteracting(true)}
        onMouseLeave={() => setInteracting(false)}
        onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
        onTouchCancel={() => { touchStart.current = null; }}
        onTouchEnd={(event) => {
          if (touchStart.current === null) return;
          const distance = touchStart.current - event.changedTouches[0].clientX;
          touchStart.current = null;
          if (Math.abs(distance) >= 40) {
            setPlaying(false);
            setIndex((current) => (current + Math.sign(distance) + slides.length) % slides.length);
          }
        }}
      >
        <div className="relative aspect-[17/5]">
          {slides.map((title, slide) => (
            <Image
              key={title}
              src={`${BRAND_ASSETS}/slide-${slide + 1}.webp`}
              alt={title}
              aria-hidden={slide !== index}
              fill
              priority={slide === 0}
              sizes="(min-width: 486px) 462px, calc(100vw - 24px)"
              className={`object-contain transition-opacity duration-300 motion-reduce:transition-none ${slide === index ? "opacity-100" : "opacity-0"}`}
            />
          ))}
          {index === 2 && (
            <button
              type="button"
              aria-label="Install the X111 app"
              onClick={() => { setPlaying(false); window.dispatchEvent(new Event(INSTALL_APP_EVENT)); }}
              className="absolute inset-0 rounded-t-xl focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400"
            />
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex min-h-6 items-center justify-center gap-0.5 bg-gradient-to-t from-black/65 to-transparent">
          {slides.map((title, slide) => (
            <button key={title} type="button" aria-label={`Show ${title}`} aria-pressed={slide === index} onClick={() => { setPlaying(false); setIndex(slide); }} className="grid h-6 min-w-6 place-items-center">
              <span className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${slide === index ? "w-4 bg-sky-300" : "w-1.5 bg-slate-500"}`} />
            </button>
          ))}
          <button type="button" aria-label={autoplaying ? "Pause automatic promotions" : "Play automatic promotions"} onClick={() => { setPlaying(!autoplaying); setHighlightsPlaying(!autoplaying); }} className="absolute bottom-0 right-1 grid h-6 w-8 place-items-center text-slate-300 hover:text-white">
            {autoplaying ? <Pause size={13} /> : <Play size={13} />}
          </button>
        </div>
      </section>

      <section aria-label="Marketing highlights">
        <ul
          ref={rail}
          tabIndex={0}
          aria-label="Scroll through marketing artwork"
          className="flex select-none gap-2.5 overflow-x-auto rounded-lg [overflow-anchor:none] [scrollbar-width:none] [@media(pointer:fine)]:cursor-grab [@media(pointer:fine)]:active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
          onPointerEnter={(event) => { if (event.pointerType === "mouse") railHovered.current = true; }}
          onPointerLeave={() => { railHovered.current = false; }}
          onTouchStart={() => { resumeHighlightsAt.current = Infinity; }}
          onTouchEnd={(event) => { if (!event.touches.length) resumeHighlightsAt.current = performance.now() + 900; }}
          onTouchCancel={() => { resumeHighlightsAt.current = performance.now() + 900; }}
          onPointerDown={(event) => {
            if (event.pointerType !== "mouse" || event.button !== 0) return;
            drag.current = { x: event.clientX, scrollLeft: event.currentTarget.scrollLeft };
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (event.pointerType === "mouse" && drag.current) {
              event.currentTarget.scrollLeft = drag.current.scrollLeft + drag.current.x - event.clientX;
            }
          }}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onLostPointerCapture={() => { drag.current = null; }}
        >
          {highlights.map(([id, name]) => (
            <li key={id} className="shrink-0 overflow-hidden rounded-lg bg-bp-mid">
              <Image src={`${BRAND_ASSETS}/marketing-image-${id}.webp`} alt={name} width={220} height={220} draggable={false} className="size-[clamp(46px,14.8vw,59px)] object-cover" />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
