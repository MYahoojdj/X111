"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { WheelEngine, type WheelPhase } from "./wheel-engine";

export interface WheelHandle {
  start: (quick: boolean) => void;
  resolve: (slot: number, id: number) => void;
  cancel: () => void;
}

interface Props {
  ref?: Ref<WheelHandle>;
  ariaLabel: string;
  onTick: (speed: number) => void;
  /** Fired when the wheel has physically stopped. id < 0 means cancelled. */
  onSettled: (id: number) => void;
  onPhase?: (phase: WheelPhase, slot: number | null) => void;
}

/**
 * Thin React shell around the long-lived WheelEngine. The engine is created
 * once; props only flow in through refs, so re-renders never touch the scene.
 */
export function WheelCanvas({ ref, ariaLabel, onTick, onSettled, onPhase }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const accentRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<WheelEngine | null>(null);
  const cbRef = useRef({ onTick, onSettled, onPhase });

  useEffect(() => {
    cbRef.current = { onTick, onSettled, onPhase };
  });

  useImperativeHandle(
    ref,
    () => ({
      start: (quick) => {
        const accent = accentRef.current;
        if (accent) engineRef.current?.setAccent(getComputedStyle(accent).color);
        engineRef.current?.start(quick);
      },
      resolve: (slot, id) => engineRef.current?.resolve(slot, id),
      cancel: () => engineRef.current?.cancel(),
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let engine: WheelEngine;
    try {
      engine = new WheelEngine(
        canvas,
        {
          onTick: (s) => cbRef.current.onTick(s),
          onSettled: (id) => cbRef.current.onSettled(id),
          onPhase: (p, slot) => cbRef.current.onPhase?.(p, slot),
        },
        mq.matches,
      );
    } catch {
      return;
    }
    engineRef.current = engine;
    if (accentRef.current) engine.setAccent(getComputedStyle(accentRef.current).color);

    const fit = () => {
      const r = host.getBoundingClientRect();
      const side = Math.floor(Math.min(r.width, r.height));
      engine.setSize(side, window.devicePixelRatio || 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    window.addEventListener("resize", fit);

    const onMq = () => engine.setReducedMotion(mq.matches);
    mq.addEventListener("change", onMq);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
      mq.removeEventListener("change", onMq);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return (
    <div ref={hostRef} className="absolute inset-0 flex items-center justify-center">
      <span ref={accentRef} aria-hidden className="pointer-events-none absolute h-0 w-0 text-bp-accent" />
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className="block touch-none select-none"
      />
    </div>
  );
}
