"use client";

import { useEffect, useId, useRef, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Antenna, ArrowDown, Cloud, Compass, Heart, Info, Plane, Radar, Send, Smile, Wind, X } from "lucide-react";
import type { FlightDeckState } from "./flight-deck-state";
import styles from "./flight-deck.module.css";
import { DeckAvatar } from "./flight-deck-aircraft";
import { DEMO_PILOTS, demoMessages, demoNumber, type DemoBet, type DemoMessage } from "./flight-deck-demo";

const badges = [
  { Icon: Plane, tone: "from-[#77b7df] to-[#14527b] text-white" },
  { Icon: Compass, tone: "from-[#bd9bea] to-[#513886] text-white" },
  { Icon: Radar, tone: "from-[#67c7b1] to-[#17564d] text-white" },
  { Icon: Cloud, tone: "from-[#e397a5] to-[#8d435d] text-white" },
  { Icon: Wind, tone: "from-[#d5b273] to-[#784d22] text-white" },
  { Icon: Antenna, tone: "from-[#809dd4] to-[#31486f] text-white" },
];
const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#a6ceff]";

function pilotColorIndex(pilot: string, colors: number) {
  return Array.from(pilot).reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors;
}

function PilotAvatar({ pilot, size = "size-6" }: { pilot: string; size?: string }) {
  const index = pilotColorIndex(pilot, badges.length);
  const { Icon, tone } = badges[index];
  return <span aria-hidden className={`grid ${size} shrink-0 place-items-center rounded-full border border-white/25 bg-gradient-to-br shadow-sm ${tone}`}><Icon size={12} strokeWidth={1.8} /></span>;
}

export function DemoBetList({ bets, phase }: { bets: DemoBet[]; phase: FlightDeckState["phase"] }) {
  const paid = bets.reduce((total, { payout }) => total + payout, 0);
  const cashedOut = bets.filter(({ cashout }) => cashout !== null).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`${styles.logSummary} mb-1.5 flex shrink-0 flex-col justify-between rounded-[var(--deck-surface-radius)] bg-[var(--deck-inset)] px-2.5 py-1.5`}>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex -space-x-1.5">{bets.slice(0, 3).map(({ pilot }) => <PilotAvatar key={pilot} pilot={pilot} />)}</div>
            <p className="text-xs tabular-nums text-[var(--deck-muted)]">{cashedOut}/{bets.length} cashed out</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-lg font-bold leading-tight tabular-nums text-[var(--deck-text)]">{demoNumber.format(paid)}</p>
            <p className="text-xs text-[var(--deck-muted)]">payouts</p>
          </div>
        </div>
        <div aria-hidden className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--deck-control)]">
          <div className="h-full origin-left rounded-full bg-[#57a324] motion-safe:transition-transform" style={{ transform: `scaleX(${bets.length ? cashedOut / bets.length : 0})` }} />
        </div>
      </div>
      <div className={`${styles.scroll} max-h-72 min-h-0 flex-1 overflow-y-auto overscroll-contain min-[1200px]:max-h-none`}>
        <table aria-label="Simulated room bets" className={`${styles.betTable} w-full table-fixed border-separate [border-spacing:0_4px] text-xs tabular-nums`}>
          <thead className="sticky top-0 z-[1] bg-[var(--deck-panel)] text-[11px] font-medium text-[var(--deck-muted)]">
            <tr>
              <th scope="col" className="px-1.5 py-1 text-left font-medium">Pilot</th>
              <th scope="col" className="w-[22%] px-1 py-1 text-right font-medium">Stake</th>
              <th scope="col" aria-label="Cash-out multiplier" className="w-[16%] px-1 py-1 text-right font-medium">×</th>
              <th scope="col" className="w-[23%] px-1.5 py-1 text-right font-medium">Paid</th>
            </tr>
          </thead>
          <tbody>
            {bets.map(({ pilot, stake, cashout, payout }) => (
              <tr key={pilot} className={cashout !== null ? styles.paidBet : undefined}>
                <th scope="row" className="rounded-l-full py-1 pl-1 text-left font-medium text-[var(--deck-text)]">
                  <span className="flex min-w-0 items-center gap-2"><PilotAvatar pilot={pilot} /><span className="truncate" title={pilot}>{pilot}</span></span>
                </th>
                <td className="px-1 text-right text-[var(--deck-muted)]">{demoNumber.format(stake)}</td>
                <td className={`px-1 text-right ${cashout === null ? "text-[var(--deck-muted)]" : cashout >= 2 ? "font-semibold text-[var(--deck-purple)]" : "font-semibold text-[var(--deck-blue)]"}`}>
                  {cashout !== null ? `${cashout.toFixed(2)}×` : phase === "ended" ? <span aria-label="Missed">—</span> : "—"}
                </td>
                <td className="rounded-r-full pr-2.5 text-right text-[var(--deck-text)]">{payout ? demoNumber.format(payout) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const replies = [
  "See you on the next flight. ✈️",
  "Auto cash-out is in the Auto tab.",
  "You can find that round under My bets.",
];

const messageLimit = 160;
const chatClock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const emojis = [
  { symbol: "🙂", label: "Smile" },
  { symbol: "✈️", label: "Airplane" },
  { symbol: "👋", label: "Wave" },
  { symbol: "👍", label: "Thumbs up" },
  { symbol: "🎉", label: "Celebration" },
  { symbol: "❤️", label: "Heart" },
];
const chatIconButton = "grid size-8 shrink-0 place-items-center rounded-full text-[var(--deck-muted)] enabled:hover:bg-[var(--deck-hover)] enabled:hover:text-white disabled:opacity-40";

function ChatMessage({ author, text, liked, onReact }: {
  author: string; text: string; liked: boolean; onReact: () => void;
}) {
  const [sentAt] = useState(() => new Date());

  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
      {author === "You" || author.startsWith("Deck ") ? <DeckAvatar className="size-7" /> : <PilotAvatar pilot={author} size="size-7" />}
      <div className={`w-fit max-w-full rounded-[var(--deck-surface-radius)] px-2.5 py-1.5 ${author === "You" ? "bg-[var(--deck-control)]" : "bg-[var(--chat-bubble)]"}`}>
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] font-semibold leading-4 text-[var(--deck-text)]">
          {author}
          <time dateTime={sentAt.toISOString()} className="text-[11px] font-normal tabular-nums text-[var(--deck-muted)]">{chatClock.format(sentAt)}</time>
        </p>
        <p className="leading-5 text-white [overflow-wrap:anywhere]">{text}</p>
      </div>
      <button type="button" aria-label={`React to message from ${author}`} aria-pressed={liked} onClick={onReact} className={`${focus} grid size-8 shrink-0 place-items-center rounded-full hover:bg-[var(--deck-hover)] ${liked ? "text-[#f0a7ce]" : "text-[var(--deck-muted)]"}`}>
        <Heart size={16} aria-hidden fill={liked ? "currentColor" : "none"} />
      </button>
    </li>
  );
}

export function FlightDemoRoom({ state, bets, id, visible, onClose }: {
  state: FlightDeckState; bets: DemoBet[]; id: string; visible: boolean; onClose: () => void;
}) {
  const infoId = useId();
  const [showInfo, setShowInfo] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [draft, setDraft] = useState("");
  const [posts, setPosts] = useState<DemoMessage[]>([]);
  const [liked, setLiked] = useState<string[]>([]);
  const [pausedAt, setPausedAt] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const emojiCaret = useRef<number | null>(null);
  const nextPost = useRef(0);
  const scrollbox = useRef<HTMLUListElement>(null);
  const pinned = useRef(true);
  const timeline = [...demoMessages(state, bets), ...posts.filter(({ round }) => round >= state.round - 2 && round <= state.round)]
    .sort((a, b) => a.round - b.round || a.order - b.order);
  const newest = timeline.at(-1)?.id;
  const hasUnread = pausedAt !== null && newest !== pausedAt;

  useEffect(() => {
    const list = scrollbox.current;
    if (list && visible && pinned.current) list.scrollTop = list.scrollHeight;
  }, [newest, visible, largeText]);

  function jumpToLatest() {
    pinned.current = true;
    setPausedAt(null);
    if (scrollbox.current) scrollbox.current.scrollTop = scrollbox.current.scrollHeight;
  }

  function send() {
    const text = draft.trim();
    if (!text) return;
    const index = nextPost.current++;
    const round = state.round;
    const position = state.phase === "boarding" ? .5 : state.phase === "ended" ? 26.5 : state.multiplier + .001;
    setPosts((current) => [
      ...current,
      { id: `you-${index}`, author: "You", text, round, order: position },
      { id: `reply-${index}`, author: "Deck Bot", text: replies[index % replies.length], round, order: position + .0001 },
    ].slice(-36));
    jumpToLatest();
    setDraft("");
    input.current?.focus();
  }

  function insertEmoji(symbol: string) {
    const start = input.current?.selectionStart ?? draft.length;
    const end = input.current?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + symbol + draft.slice(end);
    if (next.length > messageLimit) return;
    emojiCaret.current = start + symbol.length;
    setDraft(next);
  }

  return (
    <aside
      id={id}
      tabIndex={-1}
      aria-label="Flight chat with pilots"
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.key !== "Escape") return;
        event.preventDefault();
        if (showInfo) setShowInfo(false);
        else onClose();
      }}
      className={`${styles.room} ${visible ? "flex" : "hidden"} min-h-0 min-w-0 flex-col overflow-hidden border border-[var(--deck-edge)] bg-[var(--chat-panel)] outline-none`}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0">
          <header className={`${styles.chatHeader} grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-[7px]`}>
            <button type="button" aria-label="About flight chat" aria-expanded={showInfo} aria-controls={infoId} onClick={() => setShowInfo(!showInfo)} className={`${chatIconButton} ${focus}`}>
              <Info size={17} aria-hidden />
            </button>
            <div className="text-center">
              <h2 className="text-xs font-semibold text-[var(--deck-text)]">Flight chat</h2>
              <p className="text-[11px] tabular-nums text-[var(--deck-muted)]"><span className="font-semibold text-[var(--deck-green)]">{DEMO_PILOTS}</span> pilots</p>
            </div>
            <button type="button" aria-label="Close flight chat" onClick={onClose} className={`${chatIconButton} ${focus}`}>
              <X size={17} aria-hidden />
            </button>
          </header>
          <p id={infoId} hidden={!showInfo} className="mx-[7px] mt-[7px] rounded-[var(--deck-surface-radius)] border border-[var(--deck-edge)] bg-[var(--chat-bubble)] px-3 py-2 text-xs leading-relaxed text-[var(--deck-text)]">
            Your messages and reactions stay in this session.
          </p>
        </div>
        <ul
          ref={scrollbox}
          aria-label="Demo chat messages"
          className={`${styles.scroll} min-h-0 flex-1 space-y-[7px] overflow-y-auto overscroll-contain p-[7px] ${largeText ? "text-[17px]" : "text-sm"}`}
          onScroll={(event) => {
            const list = event.currentTarget;
            if (list.scrollHeight - list.scrollTop - list.clientHeight < 24) {
              pinned.current = true;
              setPausedAt(null);
            } else if (pinned.current) {
              pinned.current = false;
              setPausedAt(newest ?? "");
            }
          }}
        >
          {timeline.map(({ id: messageId, author, text }) => (
            <ChatMessage key={messageId} author={author} text={text} liked={liked.includes(messageId)} onReact={() => {
              setLiked((current) => current.includes(messageId) ? current.filter((item) => item !== messageId) : [...current, messageId].slice(-60));
            }} />
          ))}
        </ul>
        {hasUnread && <button type="button" onClick={jumpToLatest} className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 self-center rounded-full bg-[var(--deck-control)] px-3 text-xs font-semibold text-white ${focus}`}>New messages <ArrowDown aria-hidden size={13} /></button>}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); send(); }} className={`${styles.chatComposer} m-[7px] flex shrink-0 flex-col justify-between px-2.5 py-1.5`}>
        <input
          ref={input}
          aria-label="Message the demo room"
          placeholder="Your message..."
          value={draft}
          maxLength={messageLimit}
          onChange={(event) => setDraft(event.target.value)}
          className={`h-[34px] w-full rounded-md bg-transparent px-1 text-white placeholder:text-[var(--deck-muted)] ${largeText ? "text-[15px]" : "text-[13px]"} ${focus}`}
        />
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1 px-0.5">
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger type="button" aria-label="Add emoji" className={`${chatIconButton} ${focus}`}>
              <Smile size={16} aria-hidden />
            </DropdownMenu.Trigger>
            <DropdownMenu.Content
              aria-label="Emoji"
              side="top"
              align="start"
              sideOffset={6}
              onCloseAutoFocus={(event) => {
                if (emojiCaret.current === null) return;
                event.preventDefault();
                input.current?.focus();
                input.current?.setSelectionRange(emojiCaret.current, emojiCaret.current);
                emojiCaret.current = null;
              }}
              className="z-10 grid grid-cols-3 gap-0.5 rounded-[var(--deck-surface-radius)] border border-[var(--deck-edge)] bg-[var(--chat-bubble)] p-1 shadow-lg"
            >
              {emojis.map(({ symbol, label }) => (
                <DropdownMenu.Item key={label} aria-label={label} onSelect={() => insertEmoji(symbol)} className="grid size-8 cursor-pointer place-items-center rounded outline-none data-[highlighted]:bg-[var(--deck-hover)]">{symbol}</DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Root>
          <div className="flex items-center justify-center gap-1">
            <button type="button" aria-label="Larger chat text" aria-pressed={largeText} onClick={() => setLargeText(!largeText)} className={`${chatIconButton} ${focus} text-[11px] font-semibold aria-pressed:bg-[var(--deck-control)] aria-pressed:text-white`}>Aa</button>
            <span title="Characters remaining" className="text-[11px] tabular-nums text-[var(--deck-muted)]">{messageLimit - draft.length}<span className="sr-only"> characters remaining</span></span>
          </div>
          <button type="submit" aria-label="Send demo message" disabled={!draft.trim()} className={`${chatIconButton} ${focus} bg-[var(--deck-control)] !text-white enabled:hover:bg-[var(--deck-hover)]`}>
            <Send size={15} aria-hidden />
          </button>
        </div>
      </form>
    </aside>
  );
}
