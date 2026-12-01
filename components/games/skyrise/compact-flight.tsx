"use client";

import Image from "next/image";
import { ChevronDown, Radar } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import type { CashoutTarget } from "./scene";
import type { LiveBet, PlayerBet, RoundPhase } from "./types";
import styles from "./compact-flight.module.css";

const CHART_WIDTH = 360;
const CHART_HEIGHT = 218;
const RUNWAY_Y = 194;
const LAUNCH_X = 27;
const ROUND_SECONDS = 5;

function Result({ multiplier }: { multiplier: number }) {
  const tier = multiplier >= 10 ? "high" : multiplier >= 2 ? "mid" : "low";
  return <span className={styles.result} data-tier={tier}>{multiplier.toFixed(2)}×</span>;
}

export function CompactRoundHistory({ history }: { history: number[] }) {
  return (
    <section className={styles.history} aria-label="Round history">
      <div className={styles.resultStrip}>
        {history.length ? history.slice(0, 7).map((value, i) => <Result key={i} multiplier={value} />) : <span>Waiting for round results</span>}
      </div>
      {history.length > 0 && (
        <details className={styles.historyDetails}>
          <summary aria-label="Recent round results" title="Recent round results"><ChevronDown size={15} aria-hidden /></summary>
          <div className={styles.historyPopover}>
            <h2>Recent rounds</h2>
            <div>{history.map((value, i) => <Result key={i} multiplier={value} />)}</div>
          </div>
        </details>
      )}
    </section>
  );
}

export function CompactFlightChart({ phase, multiplier, crashAt, countdown, round, targets, error, children }: {
  phase: RoundPhase;
  multiplier: number;
  crashAt: number;
  countdown: number;
  round: number;
  targets: CashoutTarget[];
  error?: string | null;
  children?: ReactNode;
}) {
  const fillId = useId();
  const waiting = phase === "betting" || phase === "loading";
  const ended = phase === "crash" || phase === "post";
  const value = ended ? crashAt : multiplier;
  const progress = waiting ? 0 : 1 - 1 / (value * value);
  const distance = progress * 222;
  const lift = 118 * progress ** .9;
  const x = LAUNCH_X + distance;
  const y = RUNWAY_Y - lift;
  const curve = `M ${LAUNCH_X} ${RUNWAY_Y} C ${LAUNCH_X + distance * .38} ${RUNWAY_Y} ${x - distance * .25} ${y + lift * .32} ${x} ${y}`;

  return (
    <section className={styles.chart} aria-label="Flight chart" data-phase={phase}>
      <svg className={styles.plot} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#f6446c" stopOpacity=".66" />
            <stop offset="1" stopColor="#a62348" stopOpacity=".24" />
          </linearGradient>
        </defs>
        <path d={`M 19 35 V 202 H 346 M ${LAUNCH_X} ${RUNWAY_Y} H 346`} fill="none" stroke="#435470" strokeOpacity=".36" />
        <path d="M 19 46 V 193 M 35 202 H 339" fill="none" stroke="#7ca3cd" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round" strokeDasharray=".1 20" />
        {progress > 0 && (
          <g opacity={ended ? .65 : 1}>
            <path d={`${curve} V ${RUNWAY_Y} Z`} fill={`url(#${fillId})`} />
            <path d={curve} fill="none" stroke="#ff5378" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {!ended && !waiting && targets.filter((target) => target.multiplier > value).map(({ id, multiplier: target }) => {
          const level = RUNWAY_Y - 118 * (1 - 1 / (target * target)) ** .9;
          return (
            <g key={id} fill="#a4d7ff" fontSize="9">
              <path d={`M 20 ${level} H 313`} stroke="currentColor" color="#75a5d4" strokeOpacity=".6" strokeDasharray="4 5" />
              <text x="345" y={level + 3} textAnchor="end">{target.toFixed(2)}×</text>
            </g>
          );
        })}
      </svg>
      {phase !== "post" && (
        <div className={styles.aircraftTrack} style={{ left: `${x / CHART_WIDTH * 100}%`, top: `${y / CHART_HEIGHT * 100}%` }} aria-hidden>
          <div className={styles.aircraftMotion}>
            <Image src="/planes/plane-1.svg" width={150} height={74} alt="" unoptimized loading="eager" />
          </div>
        </div>
      )}
      <div className={styles.chartHeader}>
        <span><i />{waiting ? "Boarding" : ended ? "Flight ended" : "In flight"}</span>
        <span>Round {round.toLocaleString("en")}</span>
      </div>
      {waiting ? (
        <div className={styles.boarding}>
          <Radar size={32} strokeWidth={1.4} aria-hidden />
          <p>Waiting for next round</p>
          <div className={styles.countdown} aria-hidden>
            <div style={{ width: `${Math.max(0, Math.min(1, countdown / ROUND_SECONDS)) * 100}%` }} />
          </div>
        </div>
      ) : (
        <p className={styles.multiplier}>{value.toFixed(2)}<span>×</span></p>
      )}
      {error && <p role="alert" className={styles.chartError}>{error}</p>}
      {children}
    </section>
  );
}

const formatAmount = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 });
const betViews = ["All bets", "My bets", "Top"] as const;

export function CompactBets({ bets, playerBets }: { bets: LiveBet[]; playerBets: PlayerBet[] }) {
  const [view, setView] = useState<(typeof betViews)[number]>("All bets");
  const roomBets = view === "Top"
    ? bets.filter((bet) => bet.cashedAt !== null).sort((a, b) => b.amount * (b.cashedAt ?? 0) - a.amount * (a.cashedAt ?? 0)).slice(0, 10)
    : bets;
  const rows = view === "Top" ? roomBets : view === "My bets" ? playerBets : [...playerBets, ...roomBets];

  return (
    <section className={styles.liveBets} aria-label="Round bets">
      <div className={styles.betViews} aria-label="Filter round bets" role="group">
        {betViews.map((label) => (
          <button key={label} type="button" aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>
        ))}
      </div>
      <div className={styles.betSummary}><span>{view === "Top" ? "Top cash-outs" : view}</span><strong>{rows.length}</strong></div>
      {rows.length ? (
        <table className={styles.betTable}>
          <thead><tr><th scope="col">Player</th><th scope="col">Stake</th><th scope="col">×</th><th scope="col">Paid</th></tr></thead>
          <tbody>
            {rows.map((bet) => (
              <tr key={bet.id} data-cashed={bet.cashedAt !== null}>
                <th scope="row" title={bet.name}>{bet.name}</th>
                <td>{formatAmount.format(bet.amount)}</td>
                <td>{bet.cashedAt === null ? "—" : `${bet.cashedAt.toFixed(2)}×`}</td>
                <td>{bet.cashedAt === null ? "—" : formatAmount.format(bet.amount * bet.cashedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className={styles.emptyBets}>{view === "My bets" ? "You have no bets in this round." : "No cash-outs yet."}</p>}
    </section>
  );
}
