"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Building2, Check, ChevronDown, Coins, Dumbbell, Flame, Gauge, Loader2, Pause, Play, RotateCcw, Settings2, Shield, Target, Trophy, Volume2, VolumeX, Wallet, Zap } from "lucide-react";
import GamesWrapper from "@/components/games/games-wrapper";
import { GameModal } from "@/components/games/game-modal";
import { useGameExit } from "@/components/lobby/game-exit-context";
import { TowerCrashScene, type SceneAction, type ScenePlacement } from "./tower-scene";
import { TowerAudio } from "./tower-audio";
import { MIN_BET, MAX_BET } from "@/lib/finance-limits";
import { TOWER_CRASH_RISKS, formatMultiplier, formatPkrMinor, parsePkrMinor, towerCrashMultiplierScaled, type TowerCrashRisk } from "@/lib/games/tower-crash";
import { practiceDrop, type PracticePlacement } from "@/lib/games/tower-crash-practice";
import { towerApi, TowerRequestError, towerErrorMessage, clearLegacyTowerStorage, advanceTowerInBrowser, collectTowerInBrowser, isRetryableTowerError, towerRequestId, type MoneyPlacement, type TowerLocalStep, type TowerRound, type TowerSettleRequest, type TowerStartRequest } from "@/lib/games/tower-crash-client";
import { toggleMasterMute } from "@/lib/audio-manager";
import { getSoundSettings, isSoundMuted, onSoundSettingsChange } from "@/lib/sound-settings";
import { hapticTap, hapticWin, hapticLoss, hapticCashout } from "@/lib/haptics";
import { fireCashoutConfetti } from "@/lib/confetti";
import "./tower-crash.css";

type Settlement = { request: TowerSettleRequest; status: "pending" | "failed" | "rejected" };
const pkr = (value: string | number) => `${Number(value).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const id = towerRequestId;
const MONEY_PALETTES: MoneyPlacement["palette"][] = ["green", "charcoal", "yellow", "red"];
const initialPractice = () => ({ placements: [] as PracticePlacement[], score: 0, combo: 0, best: 0, failed: false, paused: false });
const asRequestError = (error: unknown) => error instanceof TowerRequestError ? error : new TowerRequestError("CONNECTION_LOST", 0);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const RISK_ICONS = { easy: Shield, normal: Gauge, hard: Flame, extreme: Zap } as const;

export function TowerCrashGame({ initialBalance = 0 }: { initialBalance?: number }) {
  const router = useRouter(), lobbyExit = useGameExit();
  const [mode, setMode] = useState<"money" | "practice">("money");
  const [balance, setBalance] = useState(initialBalance), [amount, setAmount] = useState("100"), [risk, setRisk] = useState<TowerCrashRisk>("normal");
  const [round, setRound] = useState<TowerRound | null>(null);
  const [pending, setPending] = useState<"start" | "build" | "collect" | null>(null);
  const [startError, setStartError] = useState<string | null>(null), [retryStart, setRetryStart] = useState<TowerStartRequest | null>(null);
  const [settlement, setSettlement] = useState<Settlement | null>(null), [notice, setNotice] = useState("");
  const [practice, setPractice] = useState(initialPractice), [swingX, setSwingX] = useState(0);
  const [action, setAction] = useState<SceneAction | null>(null), [resetKey, setResetKey] = useState(0), [sceneReady, setSceneReady] = useState(false);
  const [quality, setQuality] = useState<"high" | "low">("high"), [reducedMotion, setReducedMotion] = useState(false), [muted, setMuted] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false), [dialog, setDialog] = useState<"rules" | "leave" | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false), [rulesPage, setRulesPage] = useState(0);
  const pausedBeforeControls = useRef(false);
  const mounted = useRef(false), inFlight = useRef(false), audio = useRef<TowerAudio | null>(null);
  const localSteps = useRef<TowerLocalStep[]>([]), roundSession = useRef("");
  const swing = useRef(0), practiceClock = useRef(0), lastTime = useRef(0);
  const completeAnimation = useRef<{ id: string; resolve: () => void } | null>(null);
  const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = round?.phase === "active", busy = pending !== null || action !== null;
  const payoutUnconfirmed = settlement !== null && settlement.status !== "rejected";
  const roundOpen = active || payoutUnconfirmed || retryStart !== null;
  const blocked = overlayOpen || dialog !== null || controlsOpen;
  let stakeValid = false, canonicalAmount = "";
  try { const cents = parsePkrMinor(amount); stakeValid = cents >= BigInt(MIN_BET * 100) && cents <= BigInt(MAX_BET * 100); canonicalAmount = formatPkrMinor(cents); } catch {}
  const exceedsBalance = stakeValid && Number(amount) > balance;
  const effectiveRisk = active && round ? round.risk : risk;
  const nextMultiplier = formatMultiplier(towerCrashMultiplierScaled(effectiveRisk, (round?.floorsCleared ?? 0) + 1));
  // Money crates stack square; the committed x offsets stay in the round record only.
  const placements: ScenePlacement[] = mode === "money" ? (round?.placements ?? []).map((p) => ({ ...p, x: 0 })) : practice.placements;
  const nextPalette = mode === "money" ? MONEY_PALETTES[(round?.floorsCleared ?? 0) % MONEY_PALETTES.length] : undefined;

  const refreshBalance = useCallback(async () => {
    try { const response = await fetch("/api/wallet/summary", { cache: "no-store" }); if (response.ok) { const data = await response.json(); if (mounted.current && Number.isFinite(Number(data.balance))) setBalance(Number(data.balance)); } } catch {}
  }, []);
  useEffect(() => {
    mounted.current = true; audio.current = new TowerAudio(); setMuted(isSoundMuted());
    clearLegacyTowerStorage();
    const viewport = document.querySelector('meta[name="viewport"]'), previousViewport = viewport?.getAttribute("content");
    const accessibleViewport = "width=device-width, initial-scale=1, viewport-fit=cover"; viewport?.setAttribute("content", accessibleViewport);
    const unsubscribe = onSoundSettingsChange(() => setMuted(isSoundMuted()));
    const media = matchMedia("(prefers-reduced-motion: reduce)"), sync = () => setReducedMotion(media.matches); sync(); media.addEventListener("change", sync);
    const pause = () => { if (document.hidden) setPractice((s) => ({ ...s, paused: true })); };
    const blur = () => setPractice((s) => ({ ...s, paused: true }));
    const pageShow = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener("blur", blur); window.addEventListener("pageshow", pageShow); document.addEventListener("visibilitychange", pause);
    return () => { mounted.current = false; if (viewport?.getAttribute("content") === accessibleViewport && previousViewport) viewport.setAttribute("content", previousViewport); if (animationTimer.current) clearTimeout(animationTimer.current); completeAnimation.current?.resolve(); completeAnimation.current = null; audio.current?.dispose(); unsubscribe(); media.removeEventListener("change", sync); window.removeEventListener("blur", blur); window.removeEventListener("pageshow", pageShow); document.removeEventListener("visibilitychange", pause); };
  }, []);
  useEffect(() => { if (blocked) setPractice((s) => s.paused ? s : { ...s, paused: true }); }, [blocked]);
  useEffect(() => { audio.current?.setPaused(mode === "practice" && practice.paused || busy); }, [mode, practice.paused, busy]);
  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => { const delta = lastTime.current ? Math.min(.04, (now - lastTime.current) / 1000) : 0; lastTime.current = now;
      if (mode === "practice" && !practice.paused && !practice.failed && !blocked && !busy && !document.hidden) { practiceClock.current += delta; const x = Math.sin(practiceClock.current * Math.min(2.6, 1.6 + practice.placements.length * .025)) * 1.15; swing.current = x; setSwingX(x); }
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    const resume = () => { if (!document.hidden) { lastTime.current = 0; cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); } };
    frame = requestAnimationFrame(tick); document.addEventListener("visibilitychange", resume);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("visibilitychange", resume); };
  }, [mode, practice.paused, practice.failed, practice.placements.length, blocked, busy]);

  const animationComplete = useCallback((actionId: string) => {
    if (completeAnimation.current?.id !== actionId) return;
    if (animationTimer.current) clearTimeout(animationTimer.current);
    animationTimer.current = null;
    const completion = completeAnimation.current; completeAnimation.current = null;
    completion.resolve();
  }, []);
  const animate = useCallback((value: SceneAction) => new Promise<void>((resolve) => {
    completeAnimation.current = { id: value.id, resolve }; setAction(value);
    if (value.kind === "drop") { audio.current?.cue("release"); audio.current?.cue("fall"); }
    // A lost rendering callback must never lock the buttons indefinitely.
    const finish = () => {
      if (document.hidden) { animationTimer.current = setTimeout(finish, 250); return; }
      animationComplete(value.id);
    };
    animationTimer.current = setTimeout(finish, value.safe ? 1200 : 2200);
  }), [animationComplete]);
  useEffect(() => {
    if (mode !== "practice" || blocked || !sceneReady) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>('.tc-world')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [mode, blocked, sceneReady]);
  const contact = useCallback((value: SceneAction) => {
    if (value.kind === "collect") { audio.current?.cue("collect"); hapticCashout(); if (!reducedMotion) fireCashoutConfetti(); }
    else if (!value.safe) { audio.current?.cue("crash"); hapticLoss(); }
    else { audio.current?.cue(value.perfect && mode === "practice" ? "perfect" : `land-${value.floor % 3 + 1}`); if (value.perfect && mode === "practice") hapticWin(); else if (getSoundSettings().vibration) hapticTap(); }
  }, [mode, reducedMotion]);

  // Local results are shown at once; the server's settled state replaces them when it
  // arrives (never mid-animation, never over a newer round). Retries reuse the request
  // id, so the server applies a settlement at most once.
  const settle = useCallback(async (request: TowerSettleRequest, after: Promise<unknown>) => {
    const payout = request.result === "collect";
    if (payout) setSettlement({ request, status: "pending" });
    for (let attempt = 0; ; attempt++) {
      try {
        const confirmed = await towerApi<TowerRound>("settle", request);
        await after;
        if (!mounted.current) return;
        setRound((current) => current?.roundId === confirmed.roundId ? confirmed : current);
        if (Number.isFinite(Number(confirmed.latestBalance))) setBalance(Number(confirmed.latestBalance));
        if (payout) setSettlement(null);
        return;
      } catch (e) {
        const error = asRequestError(e);
        if (!mounted.current) return;
        if (isRetryableTowerError(error) && attempt < 3) { await wait(700 * 2 ** attempt); continue; }
        // A loss needs no confirmation: the stake was taken at start.
        if (payout) setSettlement({ request, status: isRetryableTowerError(error) ? "failed" : "rejected" });
        if (!isRetryableTowerError(error)) void refreshBalance();
        return;
      }
    }
  }, [refreshBalance]);
  const start = useCallback(async () => {
    if (inFlight.current || blocked || !sceneReady || active || payoutUnconfirmed) return;
    // A retried start reuses its ids, so an accepted-but-unanswered start is never charged twice.
    const request = retryStart ?? (stakeValid && !exceedsBalance ? { requestId: id(), prepareRequestId: id(), sessionId: id(), amount: canonicalAmount, risk, clientSeed: id() } : null);
    if (!request) return;
    inFlight.current = true; setPending("start"); setStartError(null); setRetryStart(request); audio.current?.gesture();
    try {
      const registered = await towerApi<TowerRound>("start", request);
      if (!mounted.current) return;
      setRetryStart(null);
      if (registered.phase === "active" && !registered.localSteps?.length) throw new TowerRequestError("INVALID_RESPONSE", 502);
      localSteps.current = registered.localSteps ?? []; roundSession.current = request.sessionId;
      setRound(registered); setSettlement(null); setResetKey((n) => n + 1);
      if (Number.isFinite(Number(registered.latestBalance))) setBalance(Number(registered.latestBalance));
      setNotice("Round started. Drop the first block when you are ready.");
    } catch (e) {
      const error = asRequestError(e);
      if (!mounted.current) return;
      setStartError(towerErrorMessage(error.code));
      if (!isRetryableTowerError(error)) setRetryStart(null);
    } finally { inFlight.current = false; if (mounted.current) setPending(null); }
  }, [blocked, sceneReady, active, payoutUnconfirmed, retryStart, stakeValid, exceedsBalance, canonicalAmount, risk]);
  const build = useCallback(async () => {
    if (inFlight.current || blocked || !sceneReady || !round || round.phase !== "active") return;
    const step = localSteps.current[round.floorsCleared];
    if (!step) return;
    inFlight.current = true; setPending("build"); audio.current?.gesture();
    try {
      const next = advanceTowerInBrowser(round, localSteps.current);
      const animation = animate({ id: id(), kind: "drop", floor: step.floor, x: step.safe ? 0 : step.x, palette: step.palette, safe: step.safe });
      if (next.phase === "completed") void settle({ requestId: id(), roundId: round.roundId, sessionId: roundSession.current, floorsPlayed: step.floor, result: next.event === "crashed" ? "lose" : "collect" }, animation);
      await animation;
      if (!mounted.current) return;
      setRound((current) => current?.roundId === next.roundId && current.version < next.version ? next : current);
      setNotice(next.event === "crashed" ? "The tower came down." : `Floor ${next.floorsCleared} placed.`);
      if (next.event === "auto-collected") { audio.current?.cue("top-reached"); if (!reducedMotion) fireCashoutConfetti(); }
    } finally { inFlight.current = false; if (mounted.current) { setPending(null); setAction(null); } }
  }, [blocked, sceneReady, round, animate, settle, reducedMotion]);
  const collect = useCallback(async () => {
    if (inFlight.current || blocked || !sceneReady || !round || round.phase !== "active" || round.floorsCleared < 1) return;
    inFlight.current = true; setPending("collect"); audio.current?.gesture();
    try {
      const next = collectTowerInBrowser(round), last = round.placements.at(-1);
      const animation = animate({ id: id(), kind: "collect", floor: round.floorsCleared, x: 0, palette: last?.palette ?? "green", safe: true });
      void settle({ requestId: id(), roundId: round.roundId, sessionId: roundSession.current, floorsPlayed: round.floorsCleared, result: "collect" }, animation);
      await animation;
      if (!mounted.current) return;
      setRound((current) => current?.roundId === next.roundId && current.phase === "active" ? next : current);
      setNotice("Return collected.");
    } finally { inFlight.current = false; if (mounted.current) { setPending(null); setAction(null); } }
  }, [blocked, sceneReady, round, animate, settle]);
  const buildOrStart = useCallback(() => { if (active) void build(); else void start(); }, [active, build, start]);
  const retrySettlement = () => { if (settlement?.status === "failed") void settle(settlement.request, Promise.resolve()); };
  const dropPractice = useCallback(async () => {
    if (mode !== "practice" || inFlight.current || busy || blocked || practice.failed || practice.paused || !sceneReady) return;
    inFlight.current = true; audio.current?.gesture();
    const result = practiceDrop(practice.placements, swing.current, practice.combo);
    await animate({ id: id(), kind: "drop", floor: result.placement.floor, x: result.placement.x, palette: result.placement.palette, safe: result.safe, perfect: result.perfect });
    inFlight.current = false; if (!mounted.current) return;
    const score = practice.score + result.points, best = Math.max(practice.best, score);
    setPractice((current) => ({ ...current, placements: result.safe ? [...practice.placements, result.placement] : practice.placements, score, best, combo: result.combo, failed: !result.safe }));
    setAction(null); setNotice(result.safe ? result.perfect ? `Perfect placement · +${result.points}` : `Stable landing · +${result.points}` : "The block lost its support.");
  }, [mode, busy, blocked, practice, sceneReady, animate]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const root = document.querySelector('.tc-shell');
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || blocked || document.querySelector('[role="alertdialog"]') || [...document.querySelectorAll('[aria-modal="true"]:not([aria-hidden="true"]):not([inert])')].some((modal) => !modal.contains(root))) return;
      const target = event.target as HTMLElement | null;
      if (!root?.contains(target)) return;
      if (target && (/INPUT|TEXTAREA|SELECT/.test(target.tagName) || target.isContentEditable)) return;
      const name = event.key.toLowerCase();
      if (name === "m") { audio.current?.gesture(); toggleMasterMute(); }
      if (name === "b" || event.code === "Space" && target?.getAttribute("role") === "application") { event.preventDefault(); if (mode === "money") { if (!busy) buildOrStart(); } else void dropPractice(); }
      if (name === "c") { if (mode === "money") void collect(); else setPractice((s) => ({ ...s, paused: true })); }
      if (event.key === "Escape" && mode === "practice") { event.preventDefault(); event.stopPropagation(); setPractice((s) => ({ ...s, paused: !s.paused })); }
      else if (event.key === "Escape" && (roundOpen || busy)) { event.preventDefault(); event.stopPropagation(); if (!busy) setDialog("leave"); }
    };
    window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, [blocked, mode, buildOrStart, collect, dropPractice, roundOpen, busy]);
  const switchMode = (next: "money" | "practice") => { if (busy || roundOpen) return; audio.current?.gesture(); audio.current?.cue("button"); setMode(next); setControlsOpen(false); setNotice(""); setStartError(null); setResetKey((n) => n + 1); if (next === "practice") setPractice((s) => ({ ...s, paused: false })); };
  const resetPractice = () => { if (busy) return; practiceClock.current = 0; swing.current = 0; setSwingX(0); setPractice((s) => ({ ...initialPractice(), best: s.best })); setResetKey((n) => n + 1); setNotice(""); audio.current?.gesture(); };
  const newRound = () => { if (active || busy || payoutUnconfirmed) return; localSteps.current = []; setRound(null); setSettlement(null); setResetKey((n) => n + 1); setStartError(null); setNotice(""); };
  const exitNow = () => { setDialog(null); if (lobbyExit) lobbyExit(); else router.push("/"); };
  const requestExit = useCallback(() => { if (roundOpen || mode === "practice" && practice.placements.length > 0 && !practice.failed) { setDialog("leave"); setPractice((s) => ({ ...s, paused: true })); return true; } return false; }, [roundOpen, mode, practice.placements.length, practice.failed]);
  const sceneReadyCallback = useCallback(() => setSceneReady(true), []);
  const completed = round?.phase === "completed";
  const openControls = () => { pausedBeforeControls.current = practice.paused; setControlsOpen(true); };
  const closeControls = () => { setControlsOpen(false); setPractice((s) => ({ ...s, paused: pausedBeforeControls.current })); };
  const openRules = () => { setControlsOpen(false); setRulesPage(0); setDialog("rules"); };
  const settingsLocked = active || busy || retryStart !== null || payoutUnconfirmed;
  const buildLabel = pending === "start" ? "Starting…" : pending === "build" ? "Dropping…" : active ? round?.floorsCleared ? "Build next" : "Drop first block" : retryStart ? "Retry start" : "Start round";
  const RiskIcon = mode === "practice" ? Dumbbell : RISK_ICONS[effectiveRisk];
  const floorsLabel = `${placements.length} ${placements.length === 1 ? "floor" : "floors"}`;

  return <GamesWrapper balance={balance} name="Tower Crash" subtitle={mode === "practice" ? "Practice · No money" : "Build. Balance. Collect."} gameType="tower-crash" headerTheme="arcade-industrial" layout="responsive" isPlaying={busy && mode === "money"} onOverlayChange={setOverlayOpen} onRequestExit={requestExit} onDepositClose={refreshBalance} onRulesRequest={openRules}>
    <div className="tc-game tc-immersive" data-mode={mode} data-wallet-refresh="manual">
      <section className="tc-stage" aria-label="Tower Crash scene">
        <TowerCrashScene placements={placements} hangingX={mode === "practice" ? swingX : 0} nextPalette={nextPalette} action={action} paused={mode === "practice" && (practice.paused || blocked)} crashed={mode === "money" ? round?.event === "crashed" : practice.failed} freeSway={mode === "money"} hookEmpty={mode === "money" && completed} resetKey={resetKey} reducedMotion={reducedMotion} quality={quality} onDrop={mode === "practice" ? () => void dropPractice() : undefined} onReady={sceneReadyCallback} onContact={contact} onComplete={animationComplete}/>
        <div className="tc-scene-top">
          <div className="tc-hud-group">
            <button className="tc-control-toggle" aria-label="Open tower controls" title="Controls" aria-expanded={controlsOpen} disabled={busy} onClick={openControls}><Settings2 size={19}/></button>
            <span className="tc-hud-chip" data-risk={mode === "practice" ? "practice" : effectiveRisk} aria-label={mode === "practice" ? "Practice mode, no money" : `${TOWER_CRASH_RISKS[effectiveRisk].label} risk`}><span className="tc-hud-icon"><RiskIcon size={16} aria-hidden/></span><span aria-hidden><small>{mode === "practice" ? "No money" : "Risk"}</small><b>{mode === "practice" ? "Practice" : TOWER_CRASH_RISKS[effectiveRisk].label}</b></span></span>
          </div>
          <span className="tc-hud-chip tc-floor-chip" aria-label={floorsLabel}><span className="tc-hud-icon"><Building2 size={16} aria-hidden/></span><span aria-hidden><small>Floors</small><b>{placements.length}</b></span></span>
        </div>
        {mode === "practice" && !practice.failed && <button className="tc-pause-toggle" aria-label={practice.paused ? "Resume practice" : "Pause practice"} onClick={() => setPractice((s) => ({ ...s, paused: !s.paused }))}>{practice.paused ? <Play size={18}/> : <Pause size={18}/>}</button>}
        <div className="tc-scene-bottom">
          <div className="tc-hud-stat"><span className="tc-hud-icon">{mode === "practice" ? <Trophy size={16} aria-hidden/> : <Wallet size={16} aria-hidden/>}</span><span><small>{mode === "practice" ? "Score" : "Collectable"}</small><strong>{mode === "practice" ? practice.score.toLocaleString() : pkr(round?.collectablePayout ?? 0)}</strong></span></div>
          <i className="tc-hud-divider" aria-hidden/>
          <div className="tc-hud-stat"><span className="tc-hud-icon tc-hud-icon-alt">{mode === "practice" ? <Zap size={16} aria-hidden/> : completed ? <Check size={16} aria-hidden/> : <Target size={16} aria-hidden/>}</span><span><small>{mode === "practice" ? practice.combo ? "Perfect combo" : "Best" : completed ? "Round" : "Next landing"}</small><strong>{mode === "practice" ? practice.combo ? `${practice.combo}×` : practice.best.toLocaleString() : completed ? "Complete" : `${nextMultiplier}×`}</strong></span></div>
        </div>
        {mode === "money" && startError && !active && <div className="tc-connection-banner" role="alert"><AlertTriangle size={16}/><div><strong>Couldn&apos;t start the round</strong><p>{startError}</p>{retryStart ? <button disabled={busy || blocked} onClick={() => void start()}>Try again</button> : <><button onClick={() => setStartError(null)}>Dismiss</button><button onClick={() => switchMode("practice")}>Play practice</button></>}</div></div>}
        {mode === "money" && !completed && <div className="tc-action-dock"><button className="tc-blue" disabled={!sceneReady || !active || !round?.floorsCleared || busy || blocked} onClick={() => void collect()}><span>{pending === "collect" ? "Collecting…" : "Collect"}</span><strong><Wallet size={13} aria-hidden/>{pkr(round?.collectablePayout ?? 0)}</strong></button><button className="tc-yellow" disabled={!sceneReady || busy || blocked || !active && !retryStart && (!stakeValid || exceedsBalance)} onClick={buildOrStart}><span>{buildLabel}</span><strong>{active ? <><Target size={13} aria-hidden/>{nextMultiplier}× next</> : <><Coins size={13} aria-hidden/>{pkr(stakeValid ? amount : 0)}</>}</strong></button></div>}
        {mode === "money" && pending === "start" && <div className="tc-busy-layer" role="status" aria-live="polite"><div className="tc-busy-card"><Loader2 size={24} className="tc-spin" aria-hidden/><strong>Starting round…</strong><span>Placing your stake</span></div></div>}
        {mode === "practice" && !practice.failed && !practice.paused && <button className="tc-scene-drop tc-yellow" aria-label="Drop block on playfield" disabled={busy || blocked || !sceneReady} onClick={() => void dropPractice()}>{busy ? "Dropping…" : "Drop block"}</button>}
        {(mode === "practice" ? practice.failed : completed) && <div className="tc-result-layer"><div className="tc-stage-result" role="status" data-outcome={(mode === "practice" || round?.event === "crashed") ? "crashed" : "collected"}><span className="tc-result-icon" aria-hidden>{(mode === "practice" || round?.event === "crashed") ? <AlertTriangle size={22}/> : <Trophy size={22}/>}</span><small>{mode === "practice" ? "Tower down" : round?.event === "crashed" ? "Tower down" : "Safely collected"}</small><strong>{mode === "practice" ? `${practice.score.toLocaleString()} points` : pkr(round?.terminalPayout ?? 0)}</strong>{mode === "money" && <span>{round?.event === "crashed" ? `Stake ${pkr(round.stake)}` : `Profit ${pkr(round?.profit ?? 0)}`}</span>}
          {mode === "money" && settlement?.status === "pending" && <p className="tc-settle-note">Confirming payout…</p>}
          {mode === "money" && settlement?.status === "failed" && <p className="tc-settle-note">Payout not confirmed yet. Keep the game open and retry.</p>}
          {mode === "money" && settlement?.status === "rejected" && <p className="tc-settle-note">This round was already closed. Your balance has been refreshed.</p>}
          {mode === "money" && settlement?.status === "failed" ? <button className="tc-yellow" onClick={retrySettlement}><RotateCcw size={16}/>Retry payout</button> : <button className="tc-yellow" disabled={mode === "money" && payoutUnconfirmed} onClick={mode === "practice" ? resetPractice : newRound}><RotateCcw size={16}/>{mode === "practice" ? "Try again" : "New round"}</button>}</div></div>}
        {mode === "practice" && practice.paused && !practice.failed && !controlsOpen && <div className="tc-pause-overlay"><Pause size={26}/><strong>Take your time</strong><span>Your tower is paused.</span><button className="tc-yellow" onClick={() => { audio.current?.gesture(); setPractice((s) => ({ ...s, paused: false })); }} disabled={blocked}><Play size={16}/>Resume practice</button></div>}
        <div className="sr-only" aria-live="polite">{notice || (round ? `${round.event}, floor ${round.floorsCleared}` : "Ready to build")}</div>
      </section>
    </div>
    <GameModal open={controlsOpen} onClose={closeControls} title="Tower controls" variant="info">
      <div className="tc-panel tc-controls">
        <div className="tc-tabs" role="tablist" aria-label="Game mode"><button role="tab" aria-selected={mode === "money"} disabled={busy || roundOpen} onClick={() => switchMode("money")}>Build / Collect</button><button role="tab" aria-selected={mode === "practice"} disabled={busy || roundOpen} onClick={() => switchMode("practice")}>Practice</button></div>
        {mode === "money" ? <div className="tc-settings-grid"><div>
          <label className="tc-label" htmlFor="tc-stake">Stake <span>{MIN_BET.toLocaleString()}–{MAX_BET.toLocaleString()}</span></label>
          <div className={`tc-stake ${!stakeValid ? "tc-invalid" : ""}`}><span>Bet</span><input id="tc-stake" inputMode="decimal" autoComplete="off" value={amount} disabled={settingsLocked} onChange={(e) => setAmount(e.target.value)} aria-invalid={!stakeValid}/></div>
          <div className="tc-shortcuts">{[["Min",MIN_BET],["½",Math.max(MIN_BET,Number(amount)/2)],["2×",Math.min(MAX_BET,Number(amount)*2)],["Max",Math.min(MAX_BET,Math.max(MIN_BET,balance))]].map(([label,value]) => <button key={label} disabled={settingsLocked} onClick={() => setAmount(Number.isFinite(Number(value)) ? Number(value).toFixed(2) : String(MIN_BET))}>{label}</button>)}</div>
          {!stakeValid && <p className="tc-validation">Use up to two decimals within the displayed limits.</p>}{exceedsBalance && !active && <p className="tc-validation">This stake is above your balance.</p>}
        </div><div><label className="tc-label">Risk <span>Higher risk, bigger steps</span></label><div className="tc-risks">{(Object.keys(TOWER_CRASH_RISKS) as TowerCrashRisk[]).map((value) => <button key={value} aria-pressed={effectiveRisk === value} disabled={settingsLocked} onClick={() => setRisk(value)}>{TOWER_CRASH_RISKS[value].label}</button>)}</div><p className="tc-tip">{active ? "Stake and risk are locked for this tower." : `Next safe landing: ${nextMultiplier}×. One stake starts your tower.`}</p></div></div> : <div className="tc-practice-settings">
          <div className="tc-practice-stats"><div><small>Score</small><strong>{practice.score.toLocaleString()}</strong></div><div><small>Personal best</small><strong>{practice.best.toLocaleString()}</strong></div><div><small>Perfect combo</small><strong>{practice.combo}×</strong></div></div>
          <p className="tc-practice-intro">Tap the scene or Drop block. Centre your landing for bonus points.</p>
          <div className="tc-practice-menu-actions"><button className="tc-yellow" onClick={() => { setControlsOpen(false); setPractice((s) => ({ ...s, paused: false })); }}>Return to practice</button><button className="tc-secondary" onClick={() => { resetPractice(); setControlsOpen(false); }} disabled={busy}>Start fresh</button></div>
          <div className="tc-practice-note"><Check size={16}/><span>Free practice. No stake, no cash payout.</span></div>
        </div>}
        <div className="tc-panel-footer"><button className="tc-icon" aria-label={muted ? "Unmute sound" : "Mute sound"} onClick={() => { audio.current?.gesture(); toggleMasterMute(); }}>{muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button><label className="tc-quality"><Settings2 size={15}/><select aria-label="Visual quality" value={quality} disabled={busy} onChange={(e) => { setSceneReady(false); setQuality(e.target.value as "high" | "low"); }}><option value="high">High quality</option><option value="low">Low quality</option></select><ChevronDown size={13}/></label><button className="tc-text-button" onClick={openRules}>Rules</button></div>
      </div>
    </GameModal>
    <GameModal open={dialog === "rules"} onClose={() => setDialog(null)} title="How to play Tower Crash" variant="info"><div className="tc-rules-copy tc-paged-rules"><div className="tc-rules-tabs" role="tablist" aria-label="Rules sections">{["Wallet play","Practice","Keys","Fairness"].map((name,index)=><button key={name} role="tab" aria-selected={rulesPage===index} onClick={()=>setRulesPage(index)}>{name}</button>)}</div>
      {rulesPage===0 && <><h3>Build higher or collect</h3><p>Choose a stake and risk in Controls. Start round places one stake. After a safe landing, collect the return or risk the next build.</p><p>A crash loses the stake. Leaving, closing, or refreshing the game also loses the stake. Towers cannot be resumed. Later builds add no new stake. Timing never changes a round result.</p></>}
      {rulesPage===1 && <><h3>Find your balance</h3><p>Tap the scene or Drop block to release the swinging block. Keep it over the tower. Centre placements earn perfect combos.</p><p>A miss or unstable stack ends the run. Practice never changes your wallet.</p></>}
      {rulesPage===2 && <><h3>Keyboard and touch</h3><p>B or Space drops a practice block. B builds in wallet play; C collects. Escape pauses practice. M toggles sound.</p><p>Shortcuts pause while a menu is open or you are typing. Controls opens stake, risk, mode, quality, and sound.</p></>}
      {rulesPage===3 && <><h3>Round commitment</h3><p>The server commits the seed and policy before accepting the stake. The first build combines your round probability and the selected risk chance; the 1% step formula is not the overall return rate.</p></>}
    </div></GameModal>
    <GameModal open={dialog === "leave"} onClose={() => setDialog(null)} title={roundOpen ? "Leave and lose the stake?" : "Leave practice?"} variant="info"><div className="tc-rules-copy"><p>{payoutUnconfirmed ? "Your payout has not been confirmed yet. Leaving now ends this tower as a loss." : roundOpen ? "Leaving ends this tower as a loss. Your stake will not be returned and this tower cannot be resumed." : "This practice tower and its score will end when you leave."}</p><button className="tc-yellow" onClick={exitNow}>{roundOpen ? "Leave and lose stake" : "Leave practice"}</button><button className="tc-secondary" onClick={() => setDialog(null)}>Keep playing</button></div></GameModal>
  </GamesWrapper>;
}
