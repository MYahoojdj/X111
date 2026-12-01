"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Layers2, Plus, Spade, Volume2, VolumeX } from "lucide-react";
import GamesWrapper from "@/components/games/games-wrapper";
import type { BlackjackRequest } from "@/lib/actions/blackjack";
import { handScore, type BlackjackAction, type BlackjackSnapshot, type Card } from "@/lib/games/blackjack";
import { MAX_BET, MIN_BET } from "@/lib/finance-limits";
import { startBlackjackAudio } from "./blackjack-audio";
import { blackjackLicense } from "./license";
import styles from "./blackjack.module.css";

const stakes = [
  { value: MIN_BET, fill: "#186654", edge: "#bde6cd" },
  { value: 25, fill: "#8f2947", edge: "#ffc8d4" },
  { value: 50, fill: "#244a76", edge: "#c8dfff" },
  { value: 100, fill: "#795b2d", edge: "#ffe2a0" },
] as const;
const pkr = new Intl.NumberFormat("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const suits = { "♠": "spades", "♥": "hearts", "♦": "diamonds", "♣": "clubs" } as const;
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-200";

function Hand({ label, cards, hideDealerCard = false, offset = 0 }: { label: string; cards: Card[]; hideDealerCard?: boolean; offset?: number }) {
  const score = handScore(hideDealerCard ? cards.slice(0, 1) : cards);
  return (
    <div className="grid justify-items-center gap-2">
      <div className={styles.handLabel}>
        {label}
        {cards.length > 0 && <span aria-label={"Total " + score} className="rounded-full bg-[#ffe5ab]/15 px-1.5 py-0.5 font-mono text-xs tabular-nums text-amber-100">{score}</span>}
      </div>
      <ul aria-label={label + " cards"} className="flex min-h-[4.65rem] flex-wrap items-center justify-center gap-1.5">
        {!cards.length && (
          <>
            <li className={styles.emptyCard} aria-label="Waiting for cards" />
            <li className={styles.emptyCard} aria-hidden />
          </>
        )}
        {cards.map(({ rank, suit }, index) => {
          const timing = { "--deal-delay": index < 2 ? (index * 165 + offset) + "ms" : "0ms" } as CSSProperties;
          const red = suit === "♥" || suit === "♦";
          return (
            <li key={rank + suit} aria-label={rank + " of " + suits[suit]} style={timing} className={styles.card + (red ? " " + styles.cardRed : "")}>
              <span aria-hidden className="text-[0.79rem]">{rank}{suit}</span>
              <span aria-hidden className="place-self-center text-[1.75rem]">{suit}</span>
              <span aria-hidden className="rotate-180 justify-self-end text-[0.69rem]">{rank}{suit}</span>
            </li>
          );
        })}
        {hideDealerCard && <li aria-label="Face-down card" className={styles.card + " " + styles.cardBack}><span aria-hidden>✦</span></li>}
      </ul>
    </div>
  );
}

export function BlackjackGame({ initialBalance }: { initialBalance: number }) {
  const [game, setGame] = useState<BlackjackSnapshot | null>(null);
  const [stake, setStake] = useState<number>(MIN_BET);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<BlackjackRequest | null>(null);
  const running = useRef(false);
  const [soundOn, setSoundOn] = useState(false);
  const [soundError, setSoundError] = useState(false);
  const audio = useRef<Awaited<ReturnType<typeof startBlackjackAudio>> | null>(null);
  const audioRequest = useRef(0);
  const balance = game ? Number(game.balance) : initialBalance;
  const round = game?.round;
  const playing = round?.phase === "playing";
  const outcome = round?.phase === "complete" ? round.payout > round.stake ? "win" : round.payout === round.stake ? "push" : "loss" : undefined;

  useEffect(() => () => {
    audioRequest.current += 1;
    audio.current?.dispose();
    audio.current = null;
  }, []);

  async function toggleSound() {
    const request = ++audioRequest.current;
    setSoundError(false);
    if (soundOn) {
      audio.current?.dispose();
      audio.current = null;
      setSoundOn(false);
      return;
    }
    setSoundOn(true);
    try {
      const sound = await startBlackjackAudio();
      if (request !== audioRequest.current) {
        sound.dispose();
        return;
      }
      audio.current = sound;
      sound.play("chip");
    } catch {
      if (request === audioRequest.current) {
        setSoundOn(false);
        setSoundError(true);
      }
    }
  }

  const refresh = useCallback(async () => {
    if (running.current || pending.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/games/blackjack", { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error("Unable to load Blackjack.");
      setGame(await response.json() as BlackjackSnapshot);
    } catch {
      setError("Unable to load Blackjack. Please retry.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function submit(input: BlackjackRequest) {
    if (running.current) return;
    pending.current = input;
    running.current = true;
    setBusy(true);
    setError("");
    let reload = false;
    try {
      const response = await fetch("/api/games/blackjack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status >= 500) throw new Error();
      if (!response.ok) {
        const body = await response.json() as { error?: string };
        pending.current = null;
        reload = response.status === 409 && input.action !== "deal";
        setError(body.error ?? "Unable to complete that move.");
        return;
      }
      const next = await response.json() as BlackjackSnapshot;
      pending.current = null;
      if (next.round && (next.round.id !== round?.id || next.round.version !== round.version)) {
        audio.current?.play(input.action === "deal" ? "deal" : input.action === "stand" ? "stand" : "card");
        if (next.round.phase === "complete") {
          const { payout, stake: activeStake } = next.round;
          audio.current?.play(payout > activeStake ? "win" : payout === activeStake ? "push" : "loss");
        }
      }
      setGame(next);
    } catch {
      setError("Connection interrupted. Retry the same action to recover the hand.");
    } finally {
      running.current = false;
      setBusy(false);
      if (reload) void refresh();
    }
  }

  function move(action: BlackjackAction) {
    if (!round || pending.current) return;
    void submit({ action, roundId: round.id, version: round.version, requestId: crypto.randomUUID() });
  }

  return (
    <GamesWrapper balance={balance} name="Blackjack" gameType="blackjack" layout="responsive" headerTheme="casino-gold" onDepositClose={refresh} isPlaying={busy || playing}>
      <div className="h-full overflow-y-auto overscroll-contain bg-[#0b1118] p-2 sm:p-4">
      <div className="mx-auto w-full max-w-[520px]">
      <div className={styles.cabinet}>
      <div className="flex min-h-14 items-center justify-between gap-2 bg-gradient-to-b from-[#242924] to-[#151b1b] px-3 py-1.5">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#d5c496]">Balance</div>
          <strong className="font-mono text-lg leading-tight tabular-nums text-amber-100">{pkr.format(balance)}</strong>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" aria-label="Game sound and music" aria-pressed={soundOn} onClick={() => { void toggleSound(); }} className={"inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#a08459]/55 px-2.5 text-xs font-semibold text-[#f2ddb0] hover:bg-white/10 " + focus}>
            {soundOn ? <Volume2 aria-hidden size={16} /> : <VolumeX aria-hidden size={16} />}
            Sound {soundOn ? "on" : "off"}
          </button>
        </div>
      </div>
      {soundError && <p role="status" className="px-3 pb-1 text-xs text-amber-200">Sound is unavailable in this browser.</p>}

      <section aria-label="Blackjack table" className={styles.table}>
        <div aria-hidden className={styles.tableArt} />
        <header className="relative mb-4 text-center">
          <Spade aria-hidden size={17} fill="currentColor" className="mx-auto mb-1 text-[#edc884]" />
          <h1 className="font-serif text-[clamp(1.9rem,8.25vw,3.1rem)] font-bold leading-none text-[#fff0cb] drop-shadow-[0_3px_5px_#000]">Blackjack</h1>
          <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#f3d796] [text-shadow:0_2px_4px_#000]">Blackjack pays 3 to 2</p>
        </header>
        <div key={round?.id ?? "ready"} className="grid gap-3">
          <Hand label="Dealer" cards={round?.dealer ?? []} hideDealerCard={playing} offset={80} />
          <Hand label="Your hand" cards={round?.player ?? []} />
        </div>
      </section>

      <div className="space-y-3 px-3 py-3">
        <p role="status" data-outcome={outcome} className={styles.result + " flex flex-wrap items-center justify-center gap-x-2 px-2 py-1.5 text-center text-sm"}>
          <span>{round?.message ?? (game ? "Choose a stake to deal a hand." : "Loading your wallet…")}</span>
          {!!round?.payout && <strong className="whitespace-nowrap text-[#f8d88e]">{pkr.format(round.payout)} returned</strong>}
        </p>
        {error && <p role="alert" className="text-center text-sm text-red-200">{error}</p>}
        {error && (pending.current || !game) && (
          <button type="button" disabled={busy} className={styles.action + " w-full " + focus} onClick={() => {
            if (pending.current) void submit(pending.current);
            else void refresh();
          }}>Retry</button>
        )}

        {playing ? (
          <>
            <p className="text-center text-xs text-[#d8c79f]">Current stake · {pkr.format(round.stake)}</p>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2" role="group" aria-label="Hand actions">
              <button type="button" disabled={busy || !!pending.current} className={styles.action + " " + focus} onClick={() => move("hit")}><Plus aria-hidden size={15} /> Hit</button>
              <button type="button" disabled={busy || !!pending.current} className={styles.action + " " + focus} onClick={() => move("stand")}>Stand</button>
              <button type="button" className={styles.action + " " + focus} disabled={busy || !!pending.current || game?.locked || round.player.length !== 2 || balance < round.stake || round.stake * 2 > MAX_BET} onClick={() => move("double")}>Double</button>
            </div>
          </>
        ) : (
          <>
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#a0845955] bg-[#10191b] px-2 text-sm text-[#e6d3aa]">
              Stake
              <input type="number" min={MIN_BET} max={MAX_BET} step={1} inputMode="numeric" value={stake || ""} onChange={(event) => setStake(event.target.valueAsNumber)} disabled={!game || busy || !!pending.current || game.locked} className={"min-h-11 w-24 rounded-md bg-transparent px-2 text-right font-mono tabular-nums " + focus} />
            </label>
            <div className="flex flex-wrap items-center justify-center gap-2 px-1 pb-0.5 min-[380px]:gap-3.5" role="group" aria-label="Stake presets">
              {stakes.map(({ value, fill, edge }) => (
                <button key={value} type="button" disabled={!game || busy || !!pending.current || game.locked || value > balance} aria-pressed={value === stake} aria-label={"Stake " + value} onClick={() => { audio.current?.play("chip"); setStake(value); }} style={{ "--chip-fill": fill, "--chip-edge": edge } as CSSProperties} className={styles.chip + " " + focus}>{value}</button>
              ))}
            </div>
            <button type="button" disabled={!game || busy || !!pending.current || game.locked || !Number.isSafeInteger(stake) || stake < MIN_BET || stake > MAX_BET || stake > balance} onClick={() => { void submit({ action: "deal", amount: stake, requestId: crypto.randomUUID() }); }} className={styles.action + " " + styles.deal + " " + focus}><Layers2 aria-hidden size={17} /> {busy ? "Working…" : stake ? "Deal · " + pkr.format(stake) : "Deal"}</button>
            {game?.locked && <p className="text-center text-xs text-slate-300">This wallet is locked.</p>}
            {game && !game.locked && balance < MIN_BET && <p className="text-center text-xs text-slate-300">At least {MIN_BET} is required to deal.</p>}
          </>
        )}
      </div>
      </div>
      <details className="mt-3 rounded-lg border border-[#a084594a] bg-[#131b1e] px-3 py-1 text-xs text-slate-300">
        <summary className="cursor-pointer py-2 font-medium">Open-source license</summary>
        <p className="mt-2">Source adapted from <a className="text-sky-200 underline" href="https://github.com/Paidguy/casino/blob/0e2c5317d0004488ec234f20c58c1fcceba3b7a0/pages/Blackjack.tsx">Paidguy/casino</a>.</p>
        <pre className="mt-2 whitespace-pre-wrap break-words text-[11px]">{blackjackLicense}</pre>
      </details>
      </div>
      </div>
    </GamesWrapper>
  );
}
