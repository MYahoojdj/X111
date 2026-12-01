"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { createDiceEngine, MIN_ANTICIPATION_MS, type DiceEngine, type DiceValues } from "./dice-engine";
import { DieFace } from "./dice-faces";

export interface DiceController {
  roll(): void;
  reveal(dice: DiceValues): void;
  cancel(): void;
}

interface Props {
  initial: DiceValues;
  onSettled: () => void;
  controllerRef: MutableRefObject<DiceController | null>;
}

type FbPhase = "idle" | "rolling" | "landing";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

export function DicePairCanvas({ initial, onSettled, controllerRef }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const settledRef = useRef(onSettled);
  const initialRef = useRef(initial);
  const [fallback, setFallback] = useState(false);
  const [faces, setFaces] = useState<DiceValues>(initial);
  const [fbPhase, setFbPhase] = useState<FbPhase>("idle");

  useEffect(() => {
    settledRef.current = onSettled;
  }, [onSettled]);

  // The WebGL scene is created exactly once per mount.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const start = initialRef.current;

    let engine: DiceEngine | null = null;
    let useFallback = false;
    const fb = {
      timer: null as ReturnType<typeof setTimeout> | null,
      spin: null as ReturnType<typeof setInterval> | null,
      startedAt: 0,
      pending: null as DiceValues | null,
      armed: false,
      shown: start,
    };
    const clearFb = () => {
      if (fb.timer) clearTimeout(fb.timer);
      if (fb.spin) clearInterval(fb.spin);
      fb.timer = null;
      fb.spin = null;
    };
    const reduced = () => window.matchMedia(REDUCED_QUERY).matches;

    const switchToFallback = () => {
      useFallback = true;
      engine = null;
      queueMicrotask(() => setFallback(true));
    };

    try {
      engine = createDiceEngine(mount, {
        initial: start,
        onSettled: () => settledRef.current(),
        onContextLost: () => {
          engine?.dispose();
          switchToFallback();
        },
      });
    } catch {
      switchToFallback();
    }

    const fbReveal = () => {
      const values = fb.pending;
      if (!values) return;
      fb.pending = null;
      clearFb();
      fb.shown = values;
      setFaces(values);
      setFbPhase("landing");
      fb.timer = setTimeout(() => {
        fb.timer = null;
        setFbPhase("idle");
        if (fb.armed) {
          fb.armed = false;
          settledRef.current();
        }
      }, reduced() ? 0 : 420);
    };

    controllerRef.current = {
      roll() {
        if (!useFallback && engine) return engine.roll();
        clearFb();
        fb.armed = true;
        fb.pending = null;
        fb.startedAt = performance.now();
        setFbPhase("rolling");
        if (!reduced()) {
          fb.spin = setInterval(() => {
            setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]);
          }, 90);
        }
      },
      reveal(values) {
        if (!useFallback && engine) return engine.reveal(values);
        fb.pending = values;
        const wait = Math.max(0, (reduced() ? 350 : MIN_ANTICIPATION_MS) - (performance.now() - fb.startedAt));
        if (fb.timer) clearTimeout(fb.timer);
        fb.timer = setTimeout(fbReveal, wait);
      },
      cancel() {
        if (!useFallback && engine) return engine.cancel();
        clearFb();
        fb.armed = false;
        fb.pending = null;
        setFaces(fb.shown);
        setFbPhase("idle");
      },
    };

    return () => {
      controllerRef.current = null;
      clearFb();
      engine?.dispose();
      engine = null;
    };
  }, [controllerRef]);

  return (
    <div className="absolute inset-0">
      <div ref={mountRef} className="absolute inset-0" aria-hidden="true" />
      {fallback && (
        <div
          className="absolute inset-0 flex items-center justify-center gap-6"
          role="img"
          aria-label={`Dice showing ${faces[0]} and ${faces[1]}`}
        >
          <style>{`
            @keyframes ls-fb-shake{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-14px) rotate(-14deg)}50%{transform:translateY(0) rotate(10deg)}75%{transform:translateY(-8px) rotate(-6deg)}}
            @keyframes ls-fb-land{0%{transform:translateY(-18px) scale(1.08)}60%{transform:translateY(0) scale(.97)}100%{transform:translateY(0) scale(1)}}
            .ls-fb-rolling{animation:ls-fb-shake .42s ease-in-out infinite}
            .ls-fb-landing{animation:ls-fb-land .42s ease-out both}
            @media (prefers-reduced-motion: reduce){.ls-fb-rolling,.ls-fb-landing{animation:none}}
          `}</style>
          {faces.map((v, i) => (
            <div
              key={i}
              className={
                fbPhase === "rolling" ? "ls-fb-rolling" : fbPhase === "landing" ? "ls-fb-landing" : ""
              }
              style={{ animationDelay: fbPhase === "rolling" ? `${i * 90}ms` : undefined }}
            >
              <DieFace value={v} size={96} className="drop-shadow-[0_10px_14px_rgba(0,0,0,0.5)]" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
