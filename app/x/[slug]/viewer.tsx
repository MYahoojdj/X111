"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { roundAt, type SharedRound } from "@/lib/skyrise-sequence";
import { ACCENT_GRADIENT, SignalCard, SignalTile } from "./signal-chrome";

type BetRound = {
  id: string;
  crashAt: number | null;
  status: string;
  stale: boolean;
  createdAt: string;
};

type Shown =
  | { kind: "bet"; round: BetRound }
  | { kind: "spectator"; round: SharedRound };

const POLL_MS = 400;
const CLOCK_MS = 100;
const SCAN_MS = 900;

export function PeekViewer({ slug }: { slug: string }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [live, setLive] = useState<boolean | null>(null);
  const [dropped, setDropped] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const scanTimerRef = useRef(0);
  const [, setClockTick] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const pendingBetRef = useRef<BetRound | null>(null);
  const shownRef = useRef<Shown | null>(null);
  const skewRef = useRef(0);
  const serverNow = useCallback(() => Date.now() + skewRef.current, []);

  const reveal = useCallback(() => {
    window.clearTimeout(scanTimerRef.current);
    shownRef.current = null;
    setShown(null);
    setDropped(null);
    setScanning(true);

    scanTimerRef.current = window.setTimeout(() => {
      const bet = pendingBetRef.current;
      const next: Shown = bet
        ? { kind: "bet", round: bet }
        : { kind: "spectator", round: roundAt(serverNow()) };
      shownRef.current = next;
      setShown(next);
      setScanning(false);
    }, SCAN_MS);
  }, [serverNow]);

  useEffect(() => () => window.clearTimeout(scanTimerRef.current), []);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    const tick = async () => {
      try {
        const current = shownRef.current;
        const watch = current?.kind === "bet" ? current.round.id : null;
        const res = await fetch(
          `/api/x/${slug}/feed${watch ? `?watch=${watch}` : ""}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error(String(res.status));

        const data = await res.json();
        if (cancelled) return;

        if (typeof data.now === "number") skewRef.current = data.now - Date.now();
        setLive(true);
        pendingBetRef.current = data.pending ?? null;

        if (watch && (data.watchedMissing || data.watched?.stale)) {
          shownRef.current = null;
          setShown(null);
          setDropped(
            data.watchedMissing
              ? "That round's record is gone."
              : "Round abandoned — player left mid-flight.",
          );
        }
      } catch {
        if (!cancelled) setLive(false);
      }
      if (!cancelled) timer = window.setTimeout(tick, POLL_MS);
    };

    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug]);

  useEffect(() => {
    const id = window.setInterval(() => setClockTick((n) => n + 1), CLOCK_MS);
    return () => window.clearInterval(id);
  }, []);

  const now = serverNow();
  const clockRound = mounted ? roundAt(now) : null;
  let crashAt: number | null = null;
  let queued = false;
  if (shown?.kind === "spectator") {
    crashAt = shown.round.crashAt;
    queued = now < shown.round.flightAt;
  } else if (shown?.kind === "bet") {
    crashAt = shown.round.crashAt;
  }

  const statusLabel =
    live == null ? "CONNECTING" : live ? "ONLINE" : "RECONNECTING";
  const busy = scanning || Boolean(shown && queued);
  const readoutState = busy
    ? "Scanning airspace"
    : shown
      ? "Signal acquired"
      : "Ready to scan";

  return (
    <SignalCard>
      <header className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#f5ca63]/20 bg-[#f5ca63]/[0.06] text-[11px] font-black tracking-tight text-[#f5ca63]">
            N11
          </div>
          <div>
            <div className="text-[12px] font-black uppercase tracking-[0.17em] text-white/90">
              Flight Intelligence
            </div>
            <div className="mt-0.5 text-[9px] uppercase tracking-[0.2em] text-white/30">
              Aviator signal desk
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-3 py-2">
          <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-[#35e5aa] shadow-[0_0_9px_#35e5aa]" : "bg-[#ff3154]"}`} />
          <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/50">
            {statusLabel}
          </span>
        </div>
      </header>

      <div className="grid lg:grid-cols-[1.22fr_0.78fr]">
        <div className="relative border-b border-white/[0.07] p-5 sm:p-7 lg:border-b-0 lg:border-r">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.22em] text-[#f5ca63]/70">
                <span className="h-px w-6 bg-[#f5ca63]/50" /> Live round scanner
              </div>
              <h1
                className="text-[27px] font-black leading-[1.03] tracking-[-0.04em] text-white sm:text-[34px]"
                style={{ fontFamily: "var(--font-orbitron), ui-sans-serif, sans-serif" }}
              >
                Find the flight. <span className="text-white/35">Read the signal.</span>
              </h1>
            </div>
            <div className="hidden rounded-lg border border-white/[0.06] px-2.5 py-2 font-mono text-[9px] text-white/30 sm:block">
              SYNC / 0.4s
            </div>
          </div>

          <SignalRadar busy={busy} shown={Boolean(shown)} crashAt={crashAt} />

          {dropped ? (
            <p className="mt-4 rounded-xl border border-[#ff3154]/25 bg-[#ff3154]/[0.08] px-3 py-2.5 text-center text-[9px] font-bold uppercase tracking-[0.14em] text-[#ff8ba0]">
              {dropped}
            </p>
          ) : null}

          <button
            type="button"
            onClick={reveal}
            disabled={scanning}
            className="group mt-4 flex w-full items-center justify-between overflow-hidden rounded-2xl border border-[#ff5672]/30 px-5 py-4 text-left transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.992] disabled:cursor-wait disabled:opacity-60"
            style={{
              background: ACCENT_GRADIENT,
              boxShadow: "0 14px 36px rgba(224,17,58,0.20)",
            }}
          >
            <span>
              <span className="block text-[12px] font-black uppercase tracking-[0.16em] text-white">
                {scanning ? "Scanning flight path" : "Run signal scan"}
              </span>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.12em] text-white/55">
                {scanning ? "Locking onto current round" : "Analyse the active round"}
              </span>
            </span>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-black/20 text-lg text-white transition-transform group-hover:translate-x-1">
              {scanning ? "···" : "↗"}
            </span>
          </button>
        </div>

        <aside className="flex flex-col bg-gradient-to-b from-white/[0.018] to-transparent p-5 sm:p-7">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-white/35">
                  Session telemetry
                </div>
                <div className="mt-1.5 text-[14px] font-bold text-white/85">Live environment</div>
              </div>
              <div className="grid h-10 w-10 place-items-center rounded-full border border-[#6f36d9]/30 bg-[#6f36d9]/10 text-[#a979ff]">
                ⌁
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-1">
              <SignalTile label="Date" value={mounted ? new Date(now).toLocaleDateString() : "—"} />
              <SignalTile label="Local time" value={mounted ? new Date(now).toLocaleTimeString() : "—"} />
              <SignalTile label="Round index" value={clockRound ? `#${clockRound.roundNumber}` : "—"} />
              <SignalTile label="Network" value={statusLabel} accent />
            </div>
          </div>

          <div className="mt-5 border-t border-white/[0.07] pt-5 lg:mt-auto">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[9px] font-bold uppercase tracking-[0.19em] text-white/25">Scanner state</div>
                <div className="mt-1.5 text-[12px] font-semibold text-white/65">{readoutState}</div>
              </div>
              <div className="flex gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`h-5 w-1 rounded-full ${i < (busy ? 3 : shown ? 4 : 1) ? "bg-[#f5ca63]" : "bg-white/10"}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </SignalCard>
  );
}

function SignalRadar({
  busy,
  shown,
  crashAt,
}: {
  busy: boolean;
  shown: boolean;
  crashAt: number | null;
}) {
  return (
    <div className="relative min-h-[280px] overflow-hidden rounded-[24px] border border-white/[0.08] bg-[#090a0f] sm:min-h-[310px]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(111,54,217,0.14),transparent_64%)]" />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between border-b border-white/[0.05] px-4 py-3 text-[8px] font-bold uppercase tracking-[0.19em] text-white/25">
        <span>Vector / AV-11</span>
        <span className="text-[#f5ca63]/60">Altitude lock</span>
      </div>

      <div className="absolute left-1/2 top-[56%] h-[228px] w-[228px] -translate-x-1/2 -translate-y-1/2 sm:h-[250px] sm:w-[250px]">
        {["inset-0", "inset-[17%]", "inset-[34%]"].map((position) => (
          <span key={position} className={`absolute ${position} rounded-full border border-white/[0.07]`} />
        ))}
        <span className="absolute left-1/2 top-0 h-full w-px bg-white/[0.05]" />
        <span className="absolute left-0 top-1/2 h-px w-full bg-white/[0.05]" />
        <span className="absolute inset-[3px] rounded-full border border-dashed border-[#f5ca63]/15" />
        <span
          className="sig-animated absolute inset-0 rounded-full bg-[conic-gradient(from_20deg,transparent_0deg,transparent_285deg,rgba(245,202,99,0.20)_345deg,rgba(245,202,99,0.02)_360deg)]"
          style={{ animation: "sig-scan-sweep 5.5s linear infinite" }}
        />
        <span className="absolute left-[67%] top-[19%] h-1.5 w-1.5 rounded-full bg-[#ff3154] shadow-[0_0_12px_#ff3154]" />
        <span className="absolute bottom-[24%] left-[20%] h-1 w-1 rounded-full bg-[#f5ca63] shadow-[0_0_10px_#f5ca63]" />
      </div>

      <div className="absolute inset-0 flex items-center justify-center pt-9 text-center">
        {busy ? (
          <div className="flex flex-col items-center">
            <div className="relative h-[76px] w-[76px]">
              <span className="sig-animated absolute inset-0 rounded-full border border-[#f5ca63]/15 border-t-[#f5ca63]" style={{ animation: "sig-spin .85s linear infinite" }} />
              <span className="sig-animated absolute inset-3 rounded-full border border-[#ff3154]/15 border-b-[#ff3154]" style={{ animation: "sig-spin 1.2s linear infinite reverse" }} />
              <span className="absolute inset-0 grid place-items-center text-[18px] text-white/50">⌁</span>
            </div>
            <div className="mt-4 text-[9px] font-black uppercase tracking-[0.28em] text-white/45">Tracking round</div>
          </div>
        ) : shown ? (
          <div className="relative">
            <PlaneMark />
            <div className="mt-1 text-[9px] font-black uppercase tracking-[0.26em] text-[#f5ca63]/65">Flight signal</div>
            <div
              className="mt-2 text-[54px] font-black leading-none tracking-[-0.06em] text-white sm:text-[64px]"
              style={{
                fontFamily: "var(--font-orbitron), ui-monospace, monospace",
                textShadow: "0 0 40px rgba(245,202,99,.18)",
              }}
            >
              {crashAt?.toFixed(2) ?? "—"}<span className="ml-1 text-[20px] text-[#f5ca63]">x</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <div className="sig-animated relative grid h-[74px] w-[74px] place-items-center rounded-full border border-white/[0.08] bg-white/[0.025]" style={{ animation: "sig-breathe 2.8s ease-in-out infinite" }}>
              <PlaneMark muted />
            </div>
            <div className="mt-4 text-[9px] font-black uppercase tracking-[0.28em] text-white/40">Airspace idle</div>
            <div className="mt-2 text-[11px] text-white/25">Run a scan to acquire the current flight</div>
          </div>
        )}
      </div>
    </div>
  );
}

function PlaneMark({ muted = false }: { muted?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 48 48"
      className={`sig-animated mx-auto h-10 w-10 ${muted ? "text-white/30" : "text-[#ff3154] drop-shadow-[0_0_12px_rgba(255,49,84,.5)]"}`}
      fill="none"
      style={{ animation: "sig-plane-drift 3.2s ease-in-out infinite" }}
    >
      <path d="M42.5 7.2c-1.5-1.5-4-.8-5.5.1L27 13.4 10.3 9.6 6.9 12l12.5 7L11 25.6l-6.2-1.1-2.3 2.2 7.5 4.1 4.1 7.5 2.2-2.3-1.1-6.2 6.6-8.4 7 12.5 2.4-3.4-3.8-16.7 6.1-10c.9-1.5 1.6-4 .1-5.5Z" fill="currentColor" />
    </svg>
  );
}
