"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, ChevronDown, CircleHelp, History, Menu, MessageCircle, Minus, PanelLeft, Plus, Volume2, VolumeX, X } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRouter } from "next/navigation";
import { useGameExit } from "@/components/lobby/game-exit-context";
import { playEffect, playSynthCue, preloadAudio, startBackground, stopBackground, stopEffects } from "@/lib/audio-manager";
import { fireCashoutConfetti } from "@/lib/confetti";
import { FLIGHT_DECK } from "@/lib/games-catalogue";
import { CASHOUT_FLASH_MS, CashoutFlash } from "../_shared/cashout-flash";
import { ActionButton as BetActionButton } from "../skyrise/bet-card";
import { demoBets, type DemoBet } from "./flight-deck-demo";
import { DemoBetList, FlightDemoRoom } from "./flight-deck-room";
import { DeckAvatar } from "./flight-deck-aircraft";
import styles from "./flight-deck.module.css";
import { BOARDING_MS, MAX_STAKE, MIN_STAKE, type BetSlot } from "@/lib/games/flight-deck";
import type { DeckPanel, FlightDeckAction, FlightDeckState } from "./flight-deck-state";
import { useFlightDeck } from "./use-flight-deck";

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const stakeNumber = new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const targetChoices = [1.25, 1.5, 2, 3, 5, 10];
const statusText = { boarding: "Boarding", flying: "In flight", ended: "Flight ended" };
const backgroundMusic = "/sounds/skyrise/bg-sound.mp3";
const flyAwaySound = "/sounds/skyrise/skyrise-sprite.mp3";

function MultiplierStrip({ rounds, logId, logOpen, onToggleLog, onOpenHistory }: {
  rounds: FlightDeckState["rounds"];
  logId: string;
  logOpen: boolean;
  onToggleLog: () => void;
  onOpenHistory: () => void;
}) {
  return (
    <section aria-label="Recent round results" className={`${styles.roundStrip} flex min-w-0 shrink-0 items-center gap-2 px-2`}>
      <button type="button" aria-label={logOpen ? "Hide flight log" : "Show flight log"} aria-expanded={logOpen} aria-controls={logOpen ? logId : undefined} onClick={onToggleLog} className={`grid size-7 shrink-0 place-items-center text-[var(--deck-muted)] hover:text-white ${focus}`}>
        <PanelLeft size={16} aria-hidden />
      </button>
      {rounds.length ? (
        <ol
          aria-label="Most recent first"
          tabIndex={0}
          className={`flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto overscroll-x-contain py-1 text-xs tabular-nums [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${focus}`}
        >
          {rounds.map(({ round, multiplier }, index) => (
            <li
              key={round}
              aria-label={`Round ${round}, ${multiplier.toFixed(2)} times`}
              className={`shrink-0 whitespace-nowrap ${index === 0 ? "font-bold" : "font-medium"} ${multiplier >= 5 ? "text-[var(--deck-pink)]" : multiplier >= 2 ? "text-[var(--deck-purple)]" : "text-[var(--deck-blue)]"}`}
            >
              {multiplier.toFixed(2)}×
            </li>
          ))}
        </ol>
      ) : <span className="min-w-0 flex-1 text-xs text-[var(--deck-muted)]">Round results appear after the first flight</span>}
      <button
        type="button"
        onClick={onOpenHistory}
        aria-label="View previous rounds"
        className={`flex min-h-7 shrink-0 items-center gap-1.5 px-1 text-xs font-medium text-[var(--deck-muted)] hover:text-white ${focus}`}
      >
        <History size={15} aria-hidden /> <span className="hidden sm:inline">Rounds</span>
      </button>
    </section>
  );
}

function FlightChart({ state, children }: { state: FlightDeckState; children?: React.ReactNode }) {
  const fillId = useId();
  const { phase, round, multiplier } = state;
  const seconds = Math.max(0, (BOARDING_MS - state.now + state.startsAt) / 1000);
  const chartWidth = 920;
  const chartHeight = 300;
  const launchX = 34;
  const runwayY = 282;
  const flightRange = 724;
  const rightClearance = (1 - (launchX + flightRange) / chartWidth) * 100;
  const progress = 1 - Math.pow(multiplier, -2);
  const distance = flightRange * progress;
  const lift = 214 * Math.pow(progress, .86);
  const x = launchX + distance;
  const y = runwayY - lift;
  const curve = `M ${launchX} ${runwayY} C ${launchX + distance * .4} ${runwayY} ${launchX + distance * .68} ${runwayY - lift * .48} ${x} ${y}`;

  // Attach the curve to the painted tail and use that point as the rotation origin.
  const aircraftWidth = 150;
  const aircraftHeight = 74;
  const tailLeft = `${9 / aircraftWidth * 100}%`;
  const tailTop = `${66 / aircraftHeight * 100}%`;

  return (
    <section aria-label="Flight chart" data-phase={phase} className={`${styles.chart} relative isolate grid flex-1 place-items-center overflow-hidden border border-[var(--deck-edge)]`}>
      <div aria-hidden className={`${styles.chartRays} pointer-events-none absolute inset-0 -z-10`} />
      <div aria-hidden className={`${styles.chartGlow} pointer-events-none absolute inset-0 -z-10`} />
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full">
        <defs>
          <linearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop stopColor="#ed214e" stopOpacity=".62" />
            <stop offset="100%" stopColor="#9c1131" stopOpacity=".38" />
          </linearGradient>
        </defs>
        {phase !== "boarding" && progress > 0 && (
          <g opacity={phase === "ended" ? ".78" : "1"}>
            <path d={`${curve} V ${runwayY} Z`} fill={`url(#${fillId})`} />
            <path d={curve} fill="none" stroke="var(--chart-accent)" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        )}
      </svg>
      <div aria-hidden className={`${styles.chartAircraftLayer} pointer-events-none absolute inset-0 z-[1]`}>
        <div
          className="absolute"
          style={{
            left: `${x / chartWidth * 100}%`,
            top: `${y / chartHeight * 100}%`,
            translate: `-${tailLeft} -${tailTop}`,
            width: `min(clamp(68px, 11vw, 136px), calc(${rightClearance}% - 4px), 35cqh)`,
          }}
        >
          <div key={round} className={styles.chartAircraft}>
            <Image
              src="/planes/plane-1.svg"
              alt=""
              width={aircraftWidth}
              height={aircraftHeight}
              loading="eager"
              unoptimized
              className="block h-auto w-full -rotate-[10deg]"
              style={{ transformOrigin: `${tailLeft} ${tailTop}` }}
            />
          </div>
        </div>
      </div>
      {phase === "boarding" ? (
        <div className="pointer-events-none relative z-[2] grid justify-items-center gap-3 px-4 text-center">
          <div className="relative aspect-[600/236] w-[clamp(8rem,38vw,16rem)]">
            <Image src={FLIGHT_DECK.roundAircraftUrl} alt="" fill unoptimized className="object-contain drop-shadow-[0_0_14px_#ff526d55]" />
          </div>
          <div aria-hidden className="h-1 w-36 overflow-hidden rounded-full bg-white/15 sm:w-44">
            <div className="h-full origin-left bg-[var(--chart-accent)] motion-safe:transition-transform" style={{ transform: `scaleX(${seconds * 1000 / BOARDING_MS})` }} />
          </div>
          <div className="grid justify-items-center gap-0.5">
            <div className="relative aspect-[212/148] w-[clamp(3.25rem,12vw,5.75rem)]">
              <Image src={FLIGHT_DECK.roundWordmarkUrl} alt="" fill unoptimized className="object-contain" />
            </div>
            {/* <p role="timer" className="whitespace-nowrap text-xs font-semibold uppercase tracking-[.16em] text-slate-300">
              Launch in <span className="ml-1.5 text-base font-extrabold tabular-nums tracking-normal text-white">{seconds.toFixed(1)}s</span>
            </p> */}
          </div>
        </div>
      ) : <div className="pointer-events-none relative z-[2] px-4 text-center">
        {phase === "ended" && <span aria-hidden className="mx-auto mb-1 block h-0.5 w-7 bg-[var(--chart-accent)]" />}
        <p role="status" className="text-[10px] font-semibold uppercase tracking-[.19em] text-slate-300 sm:text-xs">{statusText[phase]}</p>
        <p className={`mt-1 text-[clamp(3.1rem,8vw,6.25rem)] font-extrabold leading-none tracking-tight tabular-nums [text-shadow:0_2px_22px_#09090e] ${phase === "ended" ? "text-[#ff526d]" : "text-[#f6f7fc]"}`}>
          {multiplier.toFixed(2)}<span className="ml-0.5 text-[.86em]">×</span>
        </p>
      </div>}
      <span className="absolute bottom-2 right-2 rounded-full border border-[#30415a] bg-[#101827]/90 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--deck-blue)]">Round {number.format(round)}</span>
      {children}
    </section>
  );
}

const toolbarButton = "grid size-8 shrink-0 place-items-center rounded-full text-[var(--deck-muted)] hover:bg-[var(--deck-hover)] hover:text-white data-[state=open]:bg-[var(--deck-control)]";
const detailButton = "rounded-full border border-[var(--deck-edge)] bg-[var(--deck-control)] text-[var(--deck-text)] enabled:hover:border-[var(--deck-muted)] enabled:hover:bg-[var(--deck-hover)] disabled:opacity-40";
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#a6ceff]";

function FlightBetPanel({ panel, slot, state, ready, dispatch }: {
  panel: DeckPanel; slot: BetSlot; state: FlightDeckState; ready: boolean;
  dispatch: React.Dispatch<FlightDeckAction>;
}) {
  const label = slot === 0 ? "A" : "B";
  const [showAuto, setShowAuto] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const controlsId = useId();
  const settings = (settings: Partial<Pick<DeckPanel, "stake" | "autoBet" | "target">>) => dispatch({ type: "settings", slot, settings });
  const validStake = state.availableBalance >= panel.stake;
  const reserved = panel.bet ?? panel.nextBet;
  const locked = Boolean(reserved);
  const canCollapse = !locked && !panel.autoBet;
  const action = panel.nextBet || panel.bet && state.phase === "boarding" ? "cancel" : panel.bet ? "collect" : "bet";
  const available = Boolean(panel.nextBet) || ready && (
    action === "bet" ? validStake : action === "cancel" || state.phase === "flying" && state.multiplier > 1
  );
  const actionLabel = !ready && !panel.nextBet ? "Connecting…" : {
    bet: validStake ? state.phase === "boarding" ? "Bet" : "Bet next round" : "Insufficient balance",
    cancel: panel.nextBet ? "Cancel next bet" : "Cancel bet",
    collect: "Cash out",
  }[action];
  const amount = action === "collect" && panel.bet ? panel.bet.stake * state.multiplier : panel.stake;

  return (
    <section aria-label={`Bet panel ${label}`} className={`${styles.betCard} min-w-0 border border-[var(--deck-edge)] bg-[var(--deck-panel)] px-3 sm:px-4`}>
      <div className="grid min-h-8 grid-cols-[minmax(38px,1fr)_minmax(0,200px)_minmax(38px,1fr)] items-center gap-1">
        <h2 className="whitespace-nowrap text-xs font-semibold text-[var(--deck-text)]">Bet {label}</h2>
        {!collapsed && <div className="grid w-full grid-cols-2 gap-0.5 justify-self-center rounded-full border border-[var(--deck-edge)] bg-[var(--deck-inset)] p-0.5" aria-label={`Controls for bet ${label}`}>
          {[false, true].map((auto) => (
            <button key={String(auto)} type="button" onClick={() => setShowAuto(auto)} aria-pressed={showAuto === auto} className={`h-6 rounded-full px-1 text-xs font-semibold ${focus} ${showAuto === auto ? "bg-[var(--deck-control)] text-[var(--deck-text)]" : "text-[var(--deck-muted)] hover:bg-[var(--deck-hover)]"}`}>
              {auto ? "Auto" : "Bet"}
            </button>
          ))}
        </div>}
        {slot === 1 && (
          <button type="button" aria-label={collapsed ? "Expand Bet B" : "Collapse Bet B"} aria-expanded={!collapsed} aria-controls={controlsId} disabled={!canCollapse} title={canCollapse ? undefined : "Finish the active bet and turn off auto bet to collapse"} onClick={() => setCollapsed(!collapsed)} className={`${toolbarButton} ${focus} col-start-3 justify-self-end disabled:opacity-35`}>
            <ChevronDown size={16} aria-hidden className={collapsed ? "" : "rotate-180"} />
          </button>
        )}
      </div>
      <div id={controlsId} hidden={collapsed} className={styles.betBody}>
        <div className={styles.betControls}>
          <div className="min-w-0">
            <div className="flex h-7 items-center justify-between rounded-full bg-[var(--deck-inset)] p-0.5">
              <button type="button" aria-label={`Decrease stake for bet ${label}`} disabled={locked || panel.stake <= MIN_STAKE} onClick={() => settings({ stake: Math.max(MIN_STAKE, panel.stake - 5) })} className={`grid size-6 shrink-0 place-items-center ${detailButton} ${focus}`}><Minus size={14} /></button>
              <output aria-label={`Stake for bet ${label}`} className="px-0.5 text-sm font-bold tabular-nums">{stakeNumber.format(panel.stake)}</output>
              <button type="button" aria-label={`Increase stake for bet ${label}`} disabled={locked || panel.stake >= MAX_STAKE} onClick={() => settings({ stake: Math.min(MAX_STAKE, panel.stake + 5) })} className={`grid size-6 shrink-0 place-items-center ${detailButton} ${focus}`}><Plus size={14} /></button>
            </div>
            <div className="mt-[3px] grid grid-cols-2 gap-x-1 gap-y-[3px]">
              {[10, 25, 50, 100].map((stake) => (
                <button key={stake} type="button" disabled={locked} onClick={() => settings({ stake })} aria-pressed={panel.stake === stake} aria-label={`Set bet ${label} to ${stake} PKR`} className={`h-6 rounded-full px-1 text-center text-xs tabular-nums hover:bg-[var(--deck-hover)] disabled:opacity-40 ${focus} ${panel.stake === stake ? "bg-[var(--deck-control)] font-semibold text-[var(--deck-text)] ring-1 ring-inset ring-[#616266]" : "bg-[var(--deck-inset)] text-[var(--deck-muted)]"}`}>
                  {stake}
                </button>
              ))}
            </div>
          </div>
          <BetActionButton
            variant={action === "collect" ? "cashout" : action}
            disabled={!available}
            onClick={() => dispatch({ type: action, slot })}
            className={`${styles.betAction} ${focus}`}
          >
            <span className="max-w-full break-words text-base font-semibold leading-tight">
              {actionLabel}
            </span>
            {(available || reserved) && (
              <span className="text-xl font-bold leading-none tabular-nums">{stakeNumber.format(amount)}</span>
            )}
          </BetActionButton>
        </div>
        {showAuto && (
          <div className={`${styles.betOptions} mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[var(--deck-edge)] pt-2 text-xs text-[var(--deck-text)]`}>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={panel.autoBet} onChange={(e) => settings({ autoBet: e.target.checked })} className="size-4 accent-[var(--deck-green)]" />
              Auto bet next round
            </label>
            <label className="flex items-center gap-2">
              Auto cash out
              <select disabled={locked} value={panel.target ?? ""} onChange={(e) => settings({ target: e.target.value === "" ? null : Number(e.target.value) })} className={`px-2 py-1.5 ${detailButton} ${focus}`}>
                <option value="">Off</option>
                {targetChoices.map((target) => <option key={target} value={target}>{target}×</option>)}
              </select>
            </label>
          </div>
        )}
      </div>
    </section>
  );
}

const logViews = { room: "All bets", recent: "Previous", best: "Top", bets: "My bets" };

type LogView = keyof typeof logViews;

function FlightLog({ state, id, bets, view, setView, onOpenRules }: {
  state: FlightDeckState; id: string; bets: DemoBet[]; view: LogView; setView: (view: LogView) => void; onOpenRules: () => void;
}) {
  const rounds = view === "best" ? [...state.rounds].sort((a, b) => b.multiplier - a.multiplier) : state.rounds;
  const openBets = state.panels.flatMap(({ bet, nextBet }, slot) => {
    const reserved = bet ?? nextBet;
    return reserved ? [{ stake: reserved.stake, next: Boolean(nextBet), label: slot === 0 ? "A" : "B" }] : [];
  });
  return (
    <aside id={id} tabIndex={-1} aria-label="Flight log" className={`${styles.log} flex scroll-mt-12 min-h-0 min-w-0 flex-col overflow-hidden border border-[var(--deck-edge)] bg-[var(--deck-panel)] p-[6px]`}>
      <h2 className="sr-only">Flight log</h2>
      <div className="grid shrink-0 grid-cols-4 gap-0.5 rounded-full border border-[var(--deck-edge)] bg-[var(--deck-inset)] p-0.5">
        {(Object.keys(logViews) as (keyof typeof logViews)[]).map((mode) => (
          <button key={mode} type="button" onClick={() => setView(mode)} aria-pressed={mode === view} className={`h-7 rounded-full px-0.5 text-[11px] font-semibold ${focus} ${mode === view ? "bg-[var(--deck-control)] text-[var(--deck-text)]" : "text-[var(--deck-muted)] hover:bg-[var(--deck-hover)]"}`}>
            {logViews[mode]}
          </button>
        ))}
      </div>
      <div className={`mt-1.5 flex min-h-0 flex-1 flex-col ${view === "room" ? "" : `${styles.scroll} max-h-64 overflow-y-auto overscroll-contain min-[1200px]:max-h-none`}`}>
        {view === "room" ? <DemoBetList bets={bets} phase={state.phase} /> : view === "bets" ? (
          state.bets.length || openBets.length ? (
            <ul className="space-y-0.5">
              {openBets.map(({ label, stake, next }) => (
                <li key={label} className="flex items-center justify-between gap-2 rounded-full bg-[var(--deck-inset)] px-2.5 py-1.5 text-[11px]">
                  <span className="font-semibold">Bet {label} · {number.format(stake)} PKR</span>
                  <span className="text-[var(--deck-green)]">{next ? "Next round" : state.phase === "boarding" ? "Queued" : "In flight"}</span>
                </li>
              ))}
              {state.bets.map(({ id, round, slot, stake, multiplier, payout }) => (
                <li key={id} className="flex items-center justify-between gap-2 rounded-full bg-[var(--deck-inset)] px-2.5 py-1.5 text-[11px]">
                  <div><p className="font-semibold">Round {round} · Bet {slot === 0 ? "A" : "B"}</p><p className="mt-0.5 text-[var(--deck-muted)]">{number.format(stake)} staked</p></div>
                  <div className="text-right"><p className={payout ? "text-[var(--deck-green)]" : "text-[#f6bc76]"}>{multiplier ? `${multiplier.toFixed(2)}×` : "Missed"}</p><p className="mt-0.5 text-[var(--deck-muted)]">{number.format(payout)} returned</p></div>
                </li>
              ))}
            </ul>
          ) : <p className="px-1 py-2 text-xs text-[var(--deck-muted)]">Your bets appear here.</p>
        ) : rounds.length ? (
          <ol className="space-y-0.5">
            {rounds.map(({ round, multiplier }) => (
              <li key={round} className="flex items-center justify-between gap-2 rounded-full bg-[var(--deck-inset)] px-2.5 py-1.5 text-[11px]">
                <span className="text-[var(--deck-muted)]">Round {round}</span>
                <span className={`tabular-nums font-semibold ${multiplier >= 5 ? "text-[var(--deck-pink)]" : multiplier >= 2 ? "text-[var(--deck-purple)]" : "text-[var(--deck-blue)]"}`}>{multiplier.toFixed(2)}×</span>
              </li>
            ))}
          </ol>
        ) : <p className="px-1 py-2 text-xs text-[var(--deck-muted)]">Waiting for the first flight to finish.</p>}
      </div>
      <footer className={`${styles.logFooter} mt-1.5 flex shrink-0 flex-wrap items-center justify-between gap-x-2 border-t border-[var(--deck-edge)] pt-1 text-[11px] text-[var(--deck-muted)]`}>
        <span>{view === "room" ? "Simulated bets" : "PKR wallet bets"}</span>
        <button type="button" onClick={onOpenRules} className={`inline-flex min-h-7 items-center gap-1 rounded-full px-1.5 hover:bg-[var(--deck-hover)] hover:text-white ${focus}`}><CircleHelp size={13} aria-hidden /> Rules</button>
      </footer>
    </aside>
  );
}

export function FlightDeckGame({ userName, avatarUrl, walletBalance }: {
  userName?: string; avatarUrl?: string; walletBalance?: number;
}) {
  const router = useRouter();
  const onLobbyExit = useGameExit();
  const help = useRef<HTMLDialogElement>(null);
  const chatButton = useRef<HTMLButtonElement>(null);
  const menuDestination = useRef<"history" | "help" | null>(null);
  const logId = useId();
  const roomId = useId();
  const [logOpen, setLogOpen] = useState(true);
  const [logView, setLogView] = useState<LogView>("room");
  const [roomOpen, setRoomOpen] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1200px)").matches);
  const [soundOn, setSoundOn] = useState(true);
  const { state, balance, ready, error, hasPendingSettlement, cashout, act, refresh } = useFlightDeck(walletBalance ?? 0);
  useEffect(() => {
    if (!soundOn) return;
    preloadAudio([flyAwaySound]);
    startBackground(backgroundMusic, .55);
    return () => {
      stopEffects(flyAwaySound);
      stopBackground(backgroundMusic);
    };
  }, [soundOn]);
  const lastEndedRound = useRef(state.phase === "ended" ? state.round : null);
  useEffect(() => {
    if (state.phase !== "ended" || lastEndedRound.current === state.round) return;
    lastEndedRound.current = state.round;
    if (soundOn) void playEffect(flyAwaySound, .7);
  }, [soundOn, state.phase, state.round]);
  const lastCashout = useRef(0);
  useEffect(() => {
    if (!cashout || cashout.id === lastCashout.current) return;
    lastCashout.current = cashout.id;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) fireCashoutConfetti();
    if (soundOn) void playEffect("/sounds/win.mp3");
  }, [cashout, soundOn]);
  const roomBets = demoBets(state);
  const accountName = userName?.trim() || "Pilot";
  const walletAmount = stakeNumber.format(balance);

  function closeChat() {
    setRoomOpen(false);
    chatButton.current?.focus({ preventScroll: true });
  }

  function toggleChat() {
    if (roomOpen) closeChat();
    else {
      setRoomOpen(true);
      requestAnimationFrame(() => document.getElementById(roomId)?.focus({ preventScroll: true }));
    }
  }

  function focusFlightLog() {
    const log = document.getElementById(logId);
    log?.focus({ preventScroll: true });
    log?.scrollIntoView({ block: "nearest" });
  }

  function openPreviousRounds() {
    setLogOpen(true);
    setLogView("recent");
    requestAnimationFrame(focusFlightLog);
  }

  function handleBetAction(action: FlightDeckAction) {
    act(action);
    if (soundOn && action.type !== "collect") void playSynthCue("select", .55);
  }

  return (
    <div className={`${styles.deck} font-bp-ui`} data-wallet-refresh="manual">
      <header className="sticky top-0 z-20 border-b border-[var(--deck-edge)] bg-[var(--deck-panel)]">
        <div className="flex h-[calc(var(--deck-header-height)-1px)] items-center justify-between gap-1.5 px-2 sm:px-3">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <button type="button" aria-label="Back to lobby" onClick={() => onLobbyExit ? onLobbyExit() : router.push("/")} className={`grid size-7 shrink-0 place-items-center ${detailButton} ${focus}`}><ArrowLeft size={16} /></button>
            <Image src={FLIGHT_DECK.headerImageUrl} alt="Aviator" width={108} height={28} unoptimized className="h-4 w-auto shrink-0 min-[400px]:h-[19px]" />
            {/* <h1 className="min-w-0 truncate text-sm font-bold leading-tight tracking-tight">{FLIGHT_DECK.title}</h1> */}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <div role="group" aria-label="Available balance" className="mr-1 flex items-baseline gap-x-1 whitespace-nowrap text-[11px]">
              <span className="text-[var(--deck-muted)]">Balance</span>
              <span className="font-bold tabular-nums text-[var(--deck-green)]">{stakeNumber.format(state.availableBalance)}</span>
            </div>
            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger type="button" aria-label="Flight Deck menu" className={`${toolbarButton} ${focus}`}>
                <Menu size={16} aria-hidden />
              </DropdownMenu.Trigger>
              <DropdownMenu.Content
                align="end"
                sideOffset={7}
                collisionPadding={8}
                className={styles.accountMenu}
                onCloseAutoFocus={(event) => {
                  if (menuDestination.current === null) return;
                  event.preventDefault();
                  const destination = menuDestination.current;
                  menuDestination.current = null;
                  if (destination === "help") help.current?.showModal();
                  else focusFlightLog();
                }}
              >
                <DropdownMenu.Label className="flex min-w-0 items-center gap-2 rounded-lg bg-[var(--deck-control)] p-2">
                  <span className="relative size-8 shrink-0 overflow-hidden rounded-full">
                    <DeckAvatar />
                    {avatarUrl && <Image key={avatarUrl} src={avatarUrl} alt="" width={32} height={32} unoptimized className="absolute inset-0 size-full object-cover" onError={(event) => { event.currentTarget.hidden = true; }} />}
                  </span>
                  <div className="min-w-0">
                    <p title={accountName} className="truncate text-xs font-bold text-[var(--deck-text)]">{accountName}</p>
                    <p className="mt-0.5 text-[10px] tabular-nums text-[var(--deck-muted)] md:hidden">Wallet · {walletAmount} PKR</p>
                  </div>
                </DropdownMenu.Label>
                <DropdownMenu.CheckboxItem
                  checked={soundOn}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(enabled) => {
                    setSoundOn(enabled);
                    if (enabled) void playSynthCue("select", .65);
                  }}
                  className={styles.menuItem}
                >
                  {soundOn ? <Volume2 size={15} aria-hidden /> : <VolumeX size={15} aria-hidden />}
                  Sound <span aria-hidden className={styles.soundSwitch} />
                </DropdownMenu.CheckboxItem>
                <DropdownMenu.Item
                  onSelect={() => {
                    menuDestination.current = "history";
                    setLogOpen(true);
                    setLogView("bets");
                  }}
                  className={styles.menuItem}
                >
                  <History size={15} aria-hidden /> My bet history
                </DropdownMenu.Item>
                <DropdownMenu.Item onSelect={() => setLogOpen(!logOpen)} className={styles.menuItem}>
                  <PanelLeft size={15} aria-hidden /> {logOpen ? "Hide flight log" : "Show flight log"}
                </DropdownMenu.Item>
                <DropdownMenu.Item onSelect={() => { menuDestination.current = "help"; }} className={styles.menuItem}>
                  <CircleHelp size={15} aria-hidden /> How to play
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Root>
            <button ref={chatButton} type="button" aria-label={roomOpen ? "Hide flight chat" : "Open flight chat"} aria-expanded={roomOpen} aria-controls={roomId} onClick={toggleChat} className={`${toolbarButton} ${focus} aria-expanded:bg-[var(--deck-control)] aria-expanded:text-[var(--deck-text)]`}>
              <MessageCircle size={16} aria-hidden />
            </button>
          </div>
        </div>
      </header>
      <main className={styles.layout} data-log={logOpen} data-room={roomOpen}>
        <div className={styles.flight}>
          <MultiplierStrip rounds={state.rounds} logId={logId} logOpen={logOpen} onToggleLog={() => setLogOpen(!logOpen)} onOpenHistory={openPreviousRounds} />
          <FlightChart state={state}>
            {error && <p role="alert" className="pointer-events-none absolute left-1/2 top-2 z-10 w-max max-w-[90%] -translate-x-1/2 rounded-md bg-[#0b1220]/95 px-3 py-1 text-center text-xs font-medium text-[#f6bc76]">{error}</p>}
            {cashout && state.now < cashout.at + CASHOUT_FLASH_MS && <CashoutFlash key={cashout.id} amount={cashout.amountMinor / 100} />}
          </FlightChart>
          <div className={styles.betPanels}>
            {([0, 1] as const).map((slot) => (
              <FlightBetPanel key={slot} panel={state.panels[slot]} slot={slot} state={state} ready={ready} dispatch={handleBetAction} />
            ))}
          </div>
          {(error && hasPendingSettlement || state.availableBalance < MIN_STAKE && !state.panels.some((panel) => panel.bet || panel.nextBet)) && (
            <button type="button" onClick={() => void refresh().catch(() => {})} className={`${styles.restart} self-start justify-self-start px-3 py-2 text-sm font-semibold ${detailButton} ${focus}`}>Refresh balance</button>
          )}
        </div>
        {logOpen && <FlightLog state={state} id={logId} bets={roomBets} view={logView} setView={setLogView} onOpenRules={() => help.current?.showModal()} />}
        <FlightDemoRoom state={state} bets={roomBets} id={roomId} visible={roomOpen} onClose={closeChat} />
      </main>
      <dialog ref={help} aria-labelledby="flight-deck-rules" onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }} className="m-auto w-[calc(100%-2rem)] max-w-[390px] rounded-[var(--deck-panel-radius)] border border-[var(--deck-edge)] bg-[var(--deck-panel)] p-4 text-[var(--deck-text)] backdrop:bg-black/65 backdrop:backdrop-blur-sm">
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 id="flight-deck-rules" className="text-lg font-semibold">How to play</h2>
          <form method="dialog"><button type="submit" aria-label="Close instructions" className={`grid size-9 place-items-center ${detailButton} ${focus}`}><X size={18} /></button></form>
        </header>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-[var(--deck-text)]">
          <li>Place one or two bets while the timer counts down.</li>
          <li>Queue a bet during a flight to enter the next round.</li>
          <li>Cash out during the flight to multiply your stake. A bet still open at the end loses its stake.</li>
          <li>Use Auto to queue a bet each round or choose a cash-out multiplier in advance.</li>
        </ol>
        <p className="mt-4 rounded-[var(--deck-surface-radius)] bg-[var(--deck-inset)] p-3 text-sm text-[var(--deck-text)]">Bets and payouts use your wallet.</p>
      </dialog>
    </div>
  );
}
