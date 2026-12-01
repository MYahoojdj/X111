"use client";

import { BookOpen, History, Maximize2, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GameModal } from "./game-modal";
import { GameHeaderBar, type GameHeaderTheme } from "./_shared/game-header";
import { DepositSheet } from "@/components/deposit-sheet";
import { playClick } from "@/lib/sound";
import { getSoundSettings, setSoundSettings, SoundSettings } from "@/lib/sound-settings";
import { clearFsWarnSnooze, isFsWarnSnoozed, snoozeFsWarn } from "@/lib/fs-warn";
import { useWakeLock } from "@/lib/hooks/use-wake-lock";
import { useGameExit } from "@/components/lobby/game-exit-context";


// ─── Constants ────────────────────────────────────────────────────────────────

const DESIGN_W = 720;

// How many non-fullscreen rounds before the nudge surfaces
const FS_WARN_AFTER = 3;

export type GameType = "dice" | "coinflip" | "skyrise" | "mines" | "hi-lo" | "limbo" | "dragon-tower" | "tower-crash" | "andar-bahar" | "plinko" | "keno" | "jhandi-munda" | "nex-slots" | "blackjack" | "lucky-seven" | "lucky-wheel" | "neon-vault" | "rift-runner" | "starfall" | "colour-prediction";

type MobileTransform = { scale: number; designHeight: number };
type ModalType = "rules" | "records" | "fullscreen" | "sounds" | null;

type BetRecord = {
    id: string;
    amount: string | number;
    payout: string | number;
    profit: string | number;
    created_at: string;
    status?: string;
    record_status?: string;
    multiplier?: string | number | null;
    record_label?: string;
};

// ─── Game rules content ───────────────────────────────────────────────────────

const GAME_RULES: Record<
    GameType,
    { intro: string; sections: { title: string; items: string[] }[] }
> = {
    blackjack: {
        intro: "Beat the dealer by getting closer to 21 without going over.",
        sections: [
            { title: "Playing a hand", items: ["Hit for another card or stand to keep your hand. The dealer stands on all 17s.", "Double is available on your first two cards when your balance and the stake limit allow it. You receive exactly one card.", "An unfinished hand resumes when you return to Blackjack."] },
            { title: "Payouts", items: ["A two-card blackjack pays 3 to 2. A regular win pays 1 to 1.", "A tie returns the stake. Going over 21 loses the stake."] },
        ],
    },
    "tower-crash": {
        intro: "Tower Crash has a connected BUILD / COLLECT wager and a separate PRACTICE · NO MONEY timing mode. Practice never touches your wallet.",
        sections: [
            { title: "II. BUILD / COLLECT", items: ["START ROUND debits one stake and commits the round's outcome on the server before any block is built.", "BUILDs then play out in your browser and risk the current return without another debit. A crash or COLLECT is settled once by the server, which pays only what the committed round allows.", "Leaving or refreshing during a round loses the stake; rounds cannot be resumed.", "Animation and release timing are decorative in wagering mode and cannot alter a money result.", "The first BUILD combines your configured round probability with the selected risk's conditional safe chance. The 1% multiplier formula edge is not an overall RTP claim."] },
            { title: "III. Practice", items: ["PRACTICE · NO MONEY uses your real release position, overlap, and tower stability.", "Centre placements build perfect combos. An unsupported or unstable block ends the run.", "Practice creates no wager, payout, wallet transaction, or financial turnover."] },
        ],
    },
    skyrise: {
        intro:
            "[SKYRISE] is a multiplayer crash game. A rocket launches and the multiplier rises — cash out before it crashes or lose your bet. The crash point is random each round.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Place a bet (or two!) during the betting phase.",
                    "2. When the rocket launches, the multiplier climbs.",
                    "3. Press Cash Out at any time to lock in your winnings.",
                    "4. If the rocket crashes before you cash out, your bet is lost.",
                    "5. Use Auto Bet and Auto Cash Out for hands-free play.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Payout = Bet × Multiplier at cash-out.",
                    "House edge: 3%.",
                    "Crash point is determined by a provably fair algorithm before the round starts.",
                    "Example: Bet 500, cash out at 3.00× → receive 1,500.",
                ],
            },
        ],
    },
    dice: {
        intro:
            "[DICE 3D] is a prediction game where you choose a target number and predict whether the roll will be OVER or UNDER. Multipliers adjust based on your target.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Select OVER or UNDER mode.",
                    "2. Set your target number using the slider (2 – 97).",
                    "3. Enter your bet amount (min 10, max 50,000).",
                    "4. Press Roll Dice. A number between 0.00–99.99 is generated.",
                    "   OVER: you win if the roll is above your target.",
                    "   UNDER: you win if the roll is below your target.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Win Chance = winning outcomes / 99.",
                    "Multiplier = (1 − 0.01) / Win Chance. House edge is 1%.",
                    "Maximum win chance is capped at 95%.",
                    "Example — Target 50, OVER: 49% chance → 2.00× payout.",
                    "Example — Target 10, OVER: 89% chance → 1.11× payout.",
                ],
            },
        ],
    },
    mines: {
        intro:
            "[MINES] is a provably fair grid game. Reveal gems on a 5×5 board while avoiding hidden mines. Cash out any time — the further you go, the higher the multiplier.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount and choose how many mines (1, 3, 5, 10, or 24).",
                    "2. Press Bet to start the round — your bet is deducted immediately.",
                    "3. Click tiles to reveal them. A gem is safe; a mine ends the round.",
                    "4. Press Cash Out at any time to collect your current multiplier.",
                    "5. Reveal all safe tiles to auto-collect the maximum multiplier.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Multiplier = (1 − 0.01) × C(25, k) / C(25 − mines, k), where k = gems revealed.",
                    "House edge: 1%.",
                    "More mines = higher multiplier per gem, but greater risk.",
                    "Example: 5 mines, 3 gems revealed → ≈ 1.86× payout.",
                    "Crash point is determined by a provably fair seed before the round starts.",
                ],
            },
        ],
    },
    coinflip: {
        intro:
            "[COIN FLIP] is a 50/50 game. Pick Heads or Tails, flip the coin, and win at 1.96× if you're right!",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Select Heads or Tails.",
                    "2. Enter your bet amount (min 10, max 20,000).",
                    "3. Press Flip Coin. The result is randomly determined.",
                    "4. If the coin lands on your pick, you win!",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Win Chance: 50% for both Heads and Tails.",
                    "Payout Multiplier: fixed at 1.96×.",
                    "House Edge: 2%.",
                    "Example: Bet 100 → win 96 profit (receive 196 total).",
                ],
            },
        ],
    },
    limbo: {
        intro:
            "[LIMBO] is a pure multiplier game. Set a target multiplier, then roll — if the result lands at or above your target, you win at exactly that multiplier. The higher your target, the bigger the payout and the rarer the win.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Choose a target multiplier (1.05× – 1000×).",
                    "3. Press Roll. A random multiplier is generated instantly.",
                    "4. Win if the result is greater than or equal to your target.",
                    "5. Use Auto for hands-free rounds.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Payout = Bet × your target multiplier.",
                    "Win chance = (1 − 0.01) / target. House edge 1%.",
                    "Example — Target 2.00×: ~49.5% win chance → double your bet.",
                    "Example — Target 10.00×: ~9.9% win chance → 10× your bet.",
                    "Higher targets pay more but win far less often.",
                ],
            },
        ],
    },
    "lucky-seven": {
        intro:
            "[LUCKY SEVEN] rolls two dice and adds them up. Bet on the total landing under 7, exactly 7, or over 7.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Pick Under 7 (totals 2–6), Seven (total 7) or Over 7 (totals 8–12).",
                    "3. Press Roll. Both dice tumble and the total is revealed.",
                    "4. You win if the total matches the side you picked.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Under 7 and Over 7: 15 of 36 combinations (41.67%) — pays 2.35×.",
                    "Seven: 6 of 36 combinations (16.67%) — pays 5.88×.",
                    "House edge: 2% baked into every multiplier.",
                    "Example: 100 on Seven → receive 588 (profit 488).",
                ],
            },
        ],
    },
    "jhandi-munda": {
        intro:
            "[JHANDI MUNDA] rolls six symbol dice. Pick one symbol, then win according to how many dice show your pick.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount and choose Heart, Spade, Diamond, Club, Flag or Crown.",
                    "2. Press Roll. All six dice tumble and land on one symbol each.",
                    "3. Count how many dice match your chosen symbol.",
                    "4. One match returns your stake; two or more matches pay according to the table.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "0 matches: lose · 1 match: 1× (stake returned).",
                    "2 matches: 2× · 3 matches: 2.5× · 4 matches: 3.5×.",
                    "5 matches: 6× · 6 matches: 50×.",
                    "At true dice odds this paytable returns about 97.1%. Each round's result is decided by the server, so this is not an overall RTP claim.",
                    "Example: 100 with 3 matching dice → receive 250 (profit 150).",
                ],
            },
        ],
    },
    "nex-slots": {
        intro: "[NEX SLOTS] is a five-reel, three-row slot with ten fixed paylines. Results are decided by the server.",
        sections: [
            {
                title: "II. Lines and Symbols",
                items: [
                    "Your total stake is divided equally across all ten paylines. A line pays for three, four or five matching symbols from the leftmost reel.",
                    "Only the highest matching combination pays on each line. WILD appears on reels 2–4 and substitutes for every paying symbol, but never for SCATTER.",
                    "Multiple winning lines are added together and line wins are shown for your current stake.",
                ],
            },
            {
                title: "III. Free Spins",
                items: [
                    "Three SCATTERs award 8 free spins, four award 10, and five or more award 12.",
                    "Every free-spin line win is doubled. Three or more SCATTERs during free spins add 5 more spins, up to 50 free spins total.",
                    "Free spins play automatically on the server as part of the same round.",
                ],
            },
            {
                title: "IV. Maximum Win",
                items: [
                    "The maximum total payout is 1000× your stake. Any larger result is capped and marked MAX WIN.",
                    "Results are decided by the server.",
                ],
            },
        ],
    },
    "colour-prediction": {
        intro: "[COLOUR PREDICTION] is a shared-round Wingo game. Every player in the same 1, 3 or 5 minute period receives the same uniform number from 0 to 9.",
        sections: [
            {
                title: "II. How Periods Work",
                items: [
                    "Choose 1 Min, 3 Min or 5 Min, then bet on a colour, exact number, or Big/Small before the timer closes.",
                    "Betting closes 5 seconds before each period ends. The result is shared by everyone and cannot be steered per player.",
                    "Big means 5–9; Small means 0–4. Numbers 1, 3, 7 and 9 are green; 2, 4, 6 and 8 are red; 0 is red + violet; 5 is green + violet.",
                ],
            },
            {
                title: "III. Full Paytable",
                items: [
                    "Green pays 2× on 1, 3, 7 or 9 and 1.5× on 5. Red pays 2× on 2, 4, 6 or 8 and 1.5× on 0.",
                    "Violet pays 4.5× on 0 or 5. An exact number pays 9×.",
                    "Big and Small each pay 1.96×. Every multiplier includes the returned stake.",
                ],
            },
            {
                title: "IV. Provably Fair",
                items: [
                    "Before the draw, only SHA-256(server seed) is shown. The secret seed is revealed after settlement.",
                    "The result is derived from HMAC-SHA256(seed, \"mode:period\") with unbiased rejection sampling, so anyone can verify it after the period ends.",
                ],
            },
        ],
    },
    "lucky-wheel": {
        intro:
            "[LUCKY WHEEL] is a 24-slot wheel with 11 red, 11 black and 2 green slots. Bet on the colour the ball lands on.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Pick Red, Black or Green.",
                    "3. Press Spin. The wheel turns and the ball settles in a slot.",
                    "4. You win if the slot colour matches your pick.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Red and Black: 11 of 24 slots (45.83%) — pays 2.14×.",
                    "Green: 2 of 24 slots (8.33%) — pays 11.76×.",
                    "House edge: 2% baked into every multiplier.",
                    "Example: 100 on Green → receive 1,176 (profit 1,076).",
                ],
            },
        ],
    },
    "neon-vault": {
        intro: "[NEON VAULT] hides a reward core behind one of five encrypted chambers. Pick a vault and crack the lock.",
        sections: [
            { title: "II. How to Play", items: ["1. Choose one of five vaults.", "2. Set your bet and press Crack Vault.", "3. The scanner reveals the chamber containing the reward core."] },
            { title: "III. Payouts", items: ["A correct vault pays 4.90×.", "Every result is committed by the provably fair server seed.", "House edge: 2%."] },
        ],
    },
    "rift-runner": {
        intro: "[RIFT RUNNER] sends a photon craft through an unstable dimensional tunnel. Choose the risk profile before launch.",
        sections: [
            { title: "II. How to Play", items: ["1. Choose Safe, Boost, or Hyper.", "2. Set your bet and launch.", "3. Survive the full tunnel to collect the selected multiplier."] },
            { title: "III. Payouts", items: ["Safe pays 1.72×, Boost pays 2.94×, and Hyper pays 7.84×.", "Higher modes are harder to survive.", "House edge: 2%."] },
        ],
    },
    starfall: {
        intro: "[STARFALL] is a celestial selection game. Choose three stars and match the three-star draw.",
        sections: [
            { title: "II. How to Play", items: ["1. Choose exactly three of nine stars.", "2. Set your bet and call the stars.", "3. The constellation reveals three drawn stars."] },
            { title: "III. Payouts", items: ["Two matches pay 2.40×.", "Three matches trigger the 12.00× jackpot.", "House edge: 2%."] },
        ],
    },
    keno: {
        intro:
            "[KENO] is a lottery-style number game. Pick up to 10 numbers from a grid of 40, then the house draws 10. The more of your numbers that are drawn, the bigger your payout.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Pick 1–10 numbers from the 40-number grid (or use Quick Pick).",
                    "3. Press Play. The house draws 10 numbers, revealed one at a time.",
                    "4. Payout depends on how many of your picks are hit — see the live paytable.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Each pick count has its own paytable (hits → multiplier).",
                    "House edge: ~1% baked into the paytable.",
                    "Fewer picks = hit more often for smaller multipliers; more picks = rarer, bigger wins.",
                    "Max payout: up to 1000× on the hardest pick counts.",
                ],
            },
        ],
    },
    plinko: {
        intro:
            "[PLINKO] drops a ball through a field of pegs. It bounces left or right at each row and lands in a multiplier bucket at the bottom. Centre buckets are common and pay little; the rare edge buckets pay big.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Choose the number of rows (8 / 12 / 16) and a risk level (Low / Medium / High).",
                    "3. Press Drop. The ball falls and settles into a bucket.",
                    "4. Payout = bet × the bucket's multiplier (which can be below 1× or above 1000×).",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Each bucket has a fixed multiplier; higher risk widens the spread.",
                    "House edge: 1% baked into the multiplier table.",
                    "Low risk: frequent small results near 1×. High risk: rare large multipliers at the edges.",
                    "Max payout: up to 1000× (High risk, 16 rows).",
                ],
            },
        ],
    },
    "andar-bahar": {
        intro:
            "[ANDAR BAHAR] is a classic card game. A single joker card is revealed, then cards are dealt alternately to two sides — Andar and Bahar — until a card matching the joker's rank appears. Bet on which side the match will land.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Pick a side: Andar or Bahar.",
                    "3. Press Deal. The joker is revealed and cards flip onto each side.",
                    "4. You win if the first card matching the joker's rank lands on your side.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Win Chance: ~50% — it's an even-money bet.",
                    "Payout Multiplier: fixed 1.96×.",
                    "House Edge: 2%.",
                    "Example: Bet 100 on Andar → win 96 profit (receive 196).",
                ],
            },
        ],
    },
    "dragon-tower": {
        intro:
            "[DRAGON TOWER] is a provably fair climbing game. Scale a tower one row at a time — each row hides safe eggs and hidden dragons. Pick an egg to climb higher and compound your multiplier; pick a dragon and the run ends. Cash out any time.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet and choose a difficulty (more dragons per row = bigger multipliers).",
                    "2. Press Bet to build the tower — your bet is deducted immediately.",
                    "3. Pick one tile per row, climbing from the bottom up.",
                    "4. An egg is safe and raises your multiplier; a dragon ends the round.",
                    "5. Press Cash Out any time to collect, or reach the top for the max.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Multiplier compounds per row: ((1 − 0.01) / p) per cleared row, where p = safe ÷ tiles.",
                    "House edge: 1% baked into each row's multiplier.",
                    "Easy ≈ 1.32×/row · Medium ≈ 1.49× · Hard ≈ 1.98× · Expert ≈ 2.97× · Master ≈ 3.96×.",
                    "Payouts are capped at 2000×; reaching the cap auto-collects your win.",
                    "Outcomes are provably fair from a server seed committed before the round.",
                ],
            },
        ],
    },
    "hi-lo": {
        intro:
            "[HI-LO] is a card prediction game. A card is revealed — guess whether the next card will be Higher or Lower. Each correct guess compounds your multiplier. Cash out any time to collect.",
        sections: [
            {
                title: "II. How to Play",
                items: [
                    "1. Set your bet amount (min 10, max 20,000).",
                    "2. Click Higher or Lower to start — your bet is deducted immediately.",
                    "3. Each correct guess compounds your multiplier.",
                    "4. A wrong guess (including ties) ends the round and loses your bet.",
                    "5. Press Cash Out at any point after a win to collect your payout.",
                ],
            },
            {
                title: "III. Payouts",
                items: [
                    "Multiplier = product of each draw's slice: (1 − 0.01) / (winning cards / 13).",
                    "House Edge: 1% per draw.",
                    "Ties always count as a loss.",
                    "Example: Higher on a 7 → 6 winning ranks → 1.65× per draw.",
                    "Example: 3 correct guesses each at 1.65× → 4.49× total payout.",
                ],
            },
        ],
    },
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function GamesWrapper({
    children,
    balance,
    name,
    subtitle = "1.96× Payout",
    gameType,
    isPlaying = false,
    stopAutoPlay,
    onDepositClose,
    autoPlay = false,
    layout = "scaled",
    headerTheme = "default",
    headerCenter,
    onOverlayChange,
    onRequestExit,
    onRulesRequest,
}: {
    children: React.ReactNode;
    balance: number;
    name: string;
    subtitle?: string;
    gameType: GameType;
    isPlaying?: boolean;
    stopAutoPlay?: () => void;
    onDepositClose?: () => Promise<void>;
    autoPlay?: boolean;
    layout?: "scaled" | "responsive";
    headerTheme?: GameHeaderTheme;
    headerCenter?: React.ReactNode;
    onOverlayChange?: (open: boolean) => void;
    onRequestExit?: () => boolean;
    onRulesRequest?: () => void;
}) {
    const router = useRouter();
    const lobbyExit = useGameExit();

    const [mt, setMt] = useState<MobileTransform | null>(null);
    const [modal, setModal] = useState<ModalType>(null);
    const [moreOpen, setMoreOpen] = useState(false);
    const [records, setRecords] = useState<BetRecord[]>([]);
    const [recordsLoading, setRecordsLoading] = useState(false);
    const [recordsPage, setRecordsPage] = useState(0), [recordsPerPage, setRecordsPerPage] = useState(4);
    useEffect(() => { setRecordsPage((page) => Math.min(page, Math.max(0, Math.ceil(records.length / recordsPerPage) - 1))); }, [records.length, recordsPerPage]);
    useEffect(() => { const resize = () => setRecordsPerPage(window.innerHeight < 480 ? 2 : 4); resize(); window.addEventListener("resize", resize); return () => window.removeEventListener("resize", resize); }, []);
    const [depositOpen, setDepositOpen] = useState(false);
    const [showPlayingWarn, setShowPlayingWarn] = useState(false);
    const warnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const isFullscreenRef = useRef(false);
    const gamesWithoutFSRef = useRef(0);
    const prevPlayingRef = useRef(false);
    // Set when user explicitly dismisses the nudge — cleared on lobby return (unmount)
    const fsWarnDeclinedRef = useRef(false);

    const [isOffline, setIsOffline] = useState(false);
    const responsiveRef = useRef<HTMLElement>(null);
    useEffect(() => {
        if (layout !== "responsive") return;
        const root = responsiveRef.current, previous = document.activeElement as HTMLElement | null;
        const frame = requestAnimationFrame(() => root?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }));
        const trap = (event: KeyboardEvent) => {
            if (event.key !== "Tab" || !root || root.querySelector('[aria-modal="true"]:not([aria-hidden="true"]):not([inert])')) return;
            const items = [...root.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]')].filter(item => !item.closest('[inert],[aria-hidden="true"]') && item.getClientRects().length > 0);
            const first = items[0], last = items.at(-1);
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
        };
        window.addEventListener("keydown", trap);
        return () => { cancelAnimationFrame(frame); window.removeEventListener("keydown", trap); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
    }, [layout]);
    useEffect(() => { onOverlayChange?.(modal !== null || moreOpen || depositOpen); }, [modal, moreOpen, depositOpen, onOverlayChange]);

    // ── Sound settings ───────────────────────────────────────────────────────────
    const [soundCfg, setSoundCfg] = useState<SoundSettings>(() => getSoundSettings());
    const handleSoundChange = useCallback((key: keyof SoundSettings, val: number) => {
        setSoundCfg(setSoundSettings({ [key]: val }));
    }, []);

    // ── Mobile header ref + measured height ─────────────────────────────────────
    const mobileHeaderRef = useRef<HTMLElement>(null);
    const [mobileHeaderH, setMobileHeaderH] = useState(60);

    // Fullscreen is requested by the LOBBY when the game is opened (see openGame
    // in lobby-inner.tsx). The mount-time requestFullscreen() that used to live
    // here had no user gesture behind it, so browsers rejected it every time and
    // these games never actually went fullscreen. The "Better in Fullscreen"
    // prompt below is the recovery path for sessions that started windowed.

    // ── Track fullscreen state ───────────────────────────────────────────────────
    useEffect(() => {
        const onChange = () => {
            const fs = !!document.fullscreenElement;
            isFullscreenRef.current = fs;
            setIsFullscreen(fs);
        };
        document.addEventListener("fullscreenchange", onChange);
        const initial = !!document.fullscreenElement;
        isFullscreenRef.current = initial;
        setIsFullscreen(initial);
        return () => document.removeEventListener("fullscreenchange", onChange);
    }, []);

    // ── Dismiss fullscreen modal and reset counter when fullscreen is restored ───
    useEffect(() => {
        if (isFullscreen) {
            gamesWithoutFSRef.current = 0;
            fsWarnDeclinedRef.current = false;
            clearFsWarnSnooze();
            setModal((prev) => (prev === "fullscreen" ? null : prev));
        }
    }, [isFullscreen]);

    // ── Show fullscreen nudge after FS_WARN_AFTER rounds outside fullscreen ──────
    // Suppressed once the user dismisses it (declined flag) and for a cooldown
    // window after that (snooze), so it never nags round-after-round.
    useEffect(() => {
        const wasPlaying = prevPlayingRef.current;
        prevPlayingRef.current = isPlaying;
        // Tower's build animations are steps within one round, not new rounds.
        if (gameType === "tower-crash") return;
        // Never show on browsers that don't support fullscreen (e.g. iOS Safari)
        if (!document.documentElement.requestFullscreen) return;
        if (wasPlaying && !isPlaying && !isFullscreenRef.current) {
            gamesWithoutFSRef.current += 1;
            if (
                gamesWithoutFSRef.current >= FS_WARN_AFTER &&
                !fsWarnDeclinedRef.current &&
                !isFsWarnSnoozed()
            ) {
                stopAutoPlay?.();
                setModal("fullscreen");
            }
        }
    }, [isPlaying, stopAutoPlay, gameType]);

    // ── Mobile scale ────────────────────────────────────────────────────────────
    useEffect(() => {
        const update = () => {
            if (layout === "responsive") { setMt(null); return; }
            // Match the desktop layout used in pulse999: phones and tablets use
            // the scaled portrait canvas, while wide screens switch to the
            // game's responsive stage plus side-control layout below.
            if (window.innerWidth >= 1024) {
                setMt(null);
            } else {
                const scale = window.innerWidth / DESIGN_W;
                setMt({ scale, designHeight: window.innerHeight / scale });
            }
        };
        update();
        window.addEventListener("resize", update);
        // fullscreenchange doesn't always trigger resize on all mobile browsers
        document.addEventListener("fullscreenchange", update);
        return () => {
            window.removeEventListener("resize", update);
            document.removeEventListener("fullscreenchange", update);
        };
    }, [layout]);

    // ── Measure mobile header height after each layout ───────────────────────────
    useLayoutEffect(() => {
        if (mt !== null && mobileHeaderRef.current) {
            const h = mobileHeaderRef.current.getBoundingClientRect().height;
            setMobileHeaderH(Math.ceil(h));
        }
    }, [mt]);

    // ── Block zoom (ctrl+wheel, ctrl+keyboard) and pull-to-refresh ─────────────
    useEffect(() => {
        if (layout === "responsive") return;
        const onWheel = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey && ["=", "+", "-", "0"].includes(e.key)) e.preventDefault();
        };
        document.addEventListener("wheel", onWheel, { passive: false });
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("wheel", onWheel);
            document.removeEventListener("keydown", onKey);
        };
    }, [layout]);

    // ── Block browser back + page refresh during active round ──────────────────
    useEffect(() => {
        if (!isPlaying) return;

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };

        window.history.pushState(null, "", window.location.href);
        const handlePopState = () => {
            window.history.pushState(null, "", window.location.href);
        };

        window.addEventListener("beforeunload", handleBeforeUnload);
        window.addEventListener("popstate", handlePopState);

        return () => {
            window.removeEventListener("beforeunload", handleBeforeUnload);
            window.removeEventListener("popstate", handlePopState);
        };
    }, [isPlaying]);

    // ── Keep screen awake during autoplay / active round ───────────────────────
    useWakeLock(autoPlay || isPlaying);

    // ── Stop autoplay when user switches away (phone call, another app, etc.) ──
    useEffect(() => {
        const onVisibility = () => {
            if (document.hidden && (autoPlay || isPlaying)) stopAutoPlay?.();
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => document.removeEventListener("visibilitychange", onVisibility);
    }, [autoPlay, isPlaying, stopAutoPlay]);

    // ── Offline guard: notify and stop autoplay if connection drops ────────────
    useEffect(() => {
        const onOffline = () => { setIsOffline(true); stopAutoPlay?.(); };
        const onOnline = () => setIsOffline(false);
        window.addEventListener("offline", onOffline);
        window.addEventListener("online", onOnline);
        return () => {
            window.removeEventListener("offline", onOffline);
            window.removeEventListener("online", onOnline);
        };
    }, [stopAutoPlay]);

    // ── Show "round in progress" toast ─────────────────────────────────────────
    const warnPlaying = useCallback(() => {
        setShowPlayingWarn(true);
        if (warnTimerRef.current) clearTimeout(warnTimerRef.current);
        warnTimerRef.current = setTimeout(() => setShowPlayingWarn(false), 2000);
    }, []);

    // ── Records fetch ────────────────────────────────────────────────────────────
    const openRecords = useCallback(async () => {
        setMoreOpen(false);
        setModal("records");
        setRecordsPage(0);
        setRecordsLoading(true);
        try {
            const res = await fetch(`/api/games/history?game=${gameType}`);
            const data = await res.json();
            setRecords(Array.isArray(data) ? data : []);
        } catch {
            setRecords([]);
        }
        setRecordsLoading(false);
    }, [gameType]);

    const rules = GAME_RULES[gameType];

    // True whenever the user must not navigate or deposit (round in flight OR auto-play mode on)
    const isLocked = isPlaying || autoPlay;

    // Close the more-dropdown immediately when controls become locked
    useEffect(() => {
        if (isLocked) setMoreOpen(false);
    }, [isLocked]);

    // ── Shared button actions ────────────────────────────────────────────────────

    const handleBack = useCallback(() => {
        playClick();
        if (isPlaying) { warnPlaying(); return; }
        if (onRequestExit?.()) return;
        if (autoPlay) return;
        // Lobby-hosted games close in place. Standalone games navigate back.
        if (lobbyExit) {
            lobbyExit();
            return;
        }
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        router.push("/");
    }, [isPlaying, autoPlay, warnPlaying, onRequestExit, lobbyExit, router]);

    const handleDeposit = useCallback(() => {
        if (isPlaying) { warnPlaying(); return; }
        if (autoPlay) return;
        setDepositOpen(true);
    }, [isPlaying, autoPlay, warnPlaying]);

    // ── Fullscreen warning modal ─────────────────────────────────────────────────
    const fullscreenModal = (
        <GameModal
            open={modal === "fullscreen"}
            onClose={() => { fsWarnDeclinedRef.current = true; snoozeFsWarn(); setModal(null); }}
            variant="reminder"
            title="Better in Fullscreen"
        >
            <div className="flex flex-col items-center gap-3 pb-1">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-bp-accent/30 bg-bp-accent/10">
                    <Maximize2 className="h-7 w-7 text-bp-accent" />
                </div>
                <p className="text-center text-[13px] leading-relaxed text-white/50">
                    You&apos;re playing outside fullscreen mode.
                    <br />
                    <span className="mt-1 block text-[12px] text-white/35">
                        Fullscreen hides distractions and gives you the best experience.
                    </span>
                </p>
            </div>
            <div className="mt-4 flex flex-col gap-2.5">
                <button
                    onClick={() => {
                        document.documentElement.requestFullscreen?.().catch(() => { });
                        setModal(null);
                    }}
                    className="w-full rounded-2xl bg-gradient-to-b from-bp-accent to-[#0863c9] py-3 text-[14px] font-black uppercase tracking-wider text-[#ffffff] shadow-[0_2px_12px_rgba(43,140,255,0.4)] transition-all hover:opacity-95"
                >
                    Go Fullscreen
                </button>
                <button
                    onClick={() => { fsWarnDeclinedRef.current = true; snoozeFsWarn(); gamesWithoutFSRef.current = 0; setModal(null); }}
                    className="w-full rounded-2xl border border-white/[0.08] bg-white/[0.04] py-3 text-[14px] font-semibold text-white/70 transition-colors hover:border-white/20 hover:text-white"
                >
                    Not Now
                </button>
            </div>
        </GameModal>
    );

    // ── Rules modal ───────────────────────────────────────────────────────────────
    const rulesModal = (
        <GameModal
            open={modal === "rules"}
            onClose={() => setModal(null)}
            variant="info"
            title="Rules"
        >
            <div className="space-y-5 bg-bp-bg p-4 text-[13px] leading-relaxed text-white/70">
                <div>
                    <p className="mb-2 border-l-2 border-bp-accent pl-2.5 text-[11px] font-bold uppercase tracking-wider text-bp-accent">
                        I. Game Introduction
                    </p>
                    <p>{rules.intro}</p>
                </div>

                {rules.sections.map((section) => (
                    <div key={section.title}>
                        <p className="mb-2 border-l-2 border-bp-accent pl-2.5 text-[11px] font-bold uppercase tracking-wider text-bp-accent">
                            {section.title}
                        </p>
                        <div className="space-y-2">
                            {section.items.map((item, i) => (
                                <p key={i}>{item}</p>
                            ))}
                        </div>
                    </div>
                ))}

                <p className="border-t border-white/[0.06] pt-3 text-[11px] text-white/30">
                    All outcomes are provably fair and cryptographically verifiable.
                </p>
            </div>
        </GameModal>
    );

    // ── Records modal ─────────────────────────────────────────────────────────────
    const recordsModal = (
        <GameModal
            open={modal === "records"}
            onClose={() => setModal(null)}
            variant="info"
            title="Bet Records"
        >
            <div className="bg-bp-bg">
                {/* Summary bar — only shown when there are records */}
                {records.length > 0 && (() => {
                    const totalPnL = records.reduce((s, r) => s + Number(r.profit), 0);
                    return (
                        <div className="flex items-center justify-between border-b border-white/[0.06] bg-bp-mid px-4 py-2">
                            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30">
                                {records.length} bet{records.length !== 1 ? "s" : ""}
                            </span>
                            <span className={`font-bp-mono text-[12px] font-bold ${totalPnL >= 0 ? "text-bp-win" : "text-bp-lose"}`}>
                                {totalPnL >= 0 ? "+" : "−"}{Math.abs(totalPnL).toFixed(gameType === "tower-crash" ? 2 : 0)}
                            </span>
                        </div>
                    );
                })()}

                {/* Column headers */}
                <div className="grid grid-cols-[1.3fr_0.9fr_0.7fr_1fr] border-b border-white/[0.06] bg-bp-mid px-4 py-2 text-[9px] font-bold uppercase tracking-[0.18em] text-white/30">
                    <span>Time</span>
                    <span className="text-center">Bet</span>
                    <span className="text-center">Mult</span>
                    <span className="text-right">Profit</span>
                </div>

                {recordsLoading ? (
                    <div className="flex items-center justify-center gap-2.5 py-12 text-[12px] text-white/25">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/10 border-t-bp-accent" />
                        Loading…
                    </div>
                ) : records.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1.5 py-12">
                        <div className="text-[13px] text-white/25">No bets yet</div>
                        <div className="text-[10px] text-white/15">Play a round to see your history</div>
                    </div>
                ) : (
                    <div className="divide-y divide-white/[0.04]">
                        {(layout === "responsive" ? records.slice(recordsPage * recordsPerPage, (recordsPage + 1) * recordsPerPage) : records).map((r) => {
                            const amt = Number(r.amount);
                            const payout = Number(r.payout);
                            const profit = Number(r.profit);
                            const won = profit >= 0;
                            const inProgress = (gameType === "tower-crash" && (r.status === "placed" || r.record_status === "in_progress"))
                                || (gameType === "colour-prediction" && (r.status === "placed" || r.record_status === "pending"));
                            const mult = gameType === "tower-crash" ? Number(r.multiplier ?? 0) : won && amt > 0 ? payout / amt : 0;
                            return (
                                <div key={r.id} className="grid grid-cols-[1.3fr_0.9fr_0.7fr_1fr] px-4 py-2.5 text-[12px] transition-colors hover:bg-white/[0.02]">
                                    <span className="min-w-0 font-bp-mono text-white/35">
                                        <span className="block">{new Date(r.created_at).toLocaleTimeString("en-PK", {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                            second: "2-digit",
                                            hour12: false,
                                        })}</span>
                                        {r.record_label && <span className={`mt-0.5 block truncate text-[8px] ${inProgress ? "text-amber-300" : "text-white/30"}`}>{r.record_label}</span>}
                                    </span>
                                    <span className="text-center font-bp-mono text-white/55">
                                        {amt.toFixed(gameType === "tower-crash" ? 2 : 0)}
                                    </span>
                                    <span className={`text-center font-bp-mono text-[11px] font-bold ${won && mult > 0 ? "text-bp-accent" : "text-white/20"}`}>
                                        {mult > 0 ? `${mult.toFixed(gameType === "tower-crash" ? 4 : 2)}×` : "—"}
                                    </span>
                                    <span className={`text-right font-bp-mono font-bold ${inProgress ? "text-[10px] text-amber-300" : won ? "text-bp-win" : "text-bp-lose"}`}>
                                        {inProgress ? "In progress" : `${won ? "+" : "−"}${Math.abs(profit).toFixed(gameType === "tower-crash" ? 2 : 0)}`}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
                {layout === "responsive" && records.length > recordsPerPage && <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs"><button disabled={recordsPage === 0} onClick={() => setRecordsPage((n) => n - 1)} className="min-h-10 px-3 disabled:opacity-30">Previous</button><span>{recordsPage + 1} / {Math.ceil(records.length / recordsPerPage)}</span><button disabled={(recordsPage + 1) * recordsPerPage >= records.length} onClick={() => setRecordsPage((n) => n + 1)} className="min-h-10 px-3 disabled:opacity-30">Next</button></div>}

                <div className="border-t border-white/[0.06] px-4 py-2 text-center text-[10px] text-white/20">
                    Last 30 bets · Provably fair
                </div>
            </div>
        </GameModal>
    );

    // ── Sound settings modal ─────────────────────────────────────────────────────
    const soundsModal = (
        <GameModal
            open={modal === "sounds"}
            onClose={() => setModal(null)}
            variant="info"
            title="Sound Settings"
        >
            <div className="space-y-6 bg-bp-bg p-5">
                {(
                    [
                        { key: "sfx" as const, label: "SFX / Buttons", sub: "Button clicks & game action sounds" },
                        { key: "bgMusic" as const, label: "Background Music", sub: "Ambient loop while in-game" },
                    ] as const
                ).map(({ key, label, sub }) => (
                    <div key={key}>
                        <div className="mb-3 flex items-center justify-between">
                            <div>
                                <div className="text-[13px] font-semibold text-white/80">{label}</div>
                                <div className="mt-0.5 text-[11px] text-white/35">{sub}</div>
                            </div>
                            <span className="font-bp-mono text-[14px] font-bold text-bp-accent">
                                {Math.round(soundCfg[key] * 100)}%
                            </span>
                        </div>
                        <div className="relative flex items-center gap-3">
                            <span className="w-5 text-center text-[10px] text-white/25">Off</span>
                            <div className="relative flex-1 py-2">
                                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-bp-accent/50 to-bp-accent transition-[width]"
                                        style={{ width: `${soundCfg[key] * 100}%` }}
                                    />
                                </div>
                                <input
                                    type="range"
                                    aria-label={label}
                                    min={0} max={1} step={0.01}
                                    value={soundCfg[key]}
                                    onChange={(e) => handleSoundChange(key, parseFloat(e.target.value))}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                />
                                <div
                                    className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/30 bg-[radial-gradient(circle_at_35%_30%,#fff_0%,#2b8cff_80%)] shadow-[0_2px_10px_rgba(43,140,255,0.6)]"
                                    style={{ left: `${soundCfg[key] * 100}%` }}
                                />
                            </div>
                            <span className="w-5 text-center text-[10px] text-white/25">Max</span>
                        </div>
                    </div>
                ))}

                {/* Vibration toggle */}
                <div className="flex items-center justify-between">
                    <div>
                        <div className="text-[13px] font-semibold text-white/80">Vibration</div>
                        <div className="mt-0.5 text-[11px] text-white/35">Haptic feedback on win / loss</div>
                    </div>
                    <button
                        aria-label="Vibration"
                        aria-pressed={soundCfg.vibration}
                        onClick={() => setSoundCfg(setSoundSettings({ vibration: !soundCfg.vibration }))}
                        className={`relative h-7 w-12 rounded-full border transition-colors ${soundCfg.vibration ? "border-bp-accent/40 bg-bp-accent/20" : "border-white/[0.08] bg-white/[0.05]"}`}
                    >
                        <span
                            className={`absolute top-1 h-5 w-5 rounded-full transition-[left,background-color] ${soundCfg.vibration ? "left-[calc(100%-1.375rem)] bg-bp-accent" : "left-1 bg-white/30"}`}
                        />
                    </button>
                </div>
            </div>
        </GameModal>
    );

    // ── Desktop header (lives inside the normal layout flow) ────────────────────
    const desktopHeader = (
        <GameHeaderBar
            name={name}
            subtitle={subtitle}
            headerTheme={headerTheme}
            headerCenter={headerCenter}
            balance={balance}
            locked={isLocked}
            moreOpen={moreOpen}
            onBack={handleBack}
            onDeposit={handleDeposit}
            onToggleMore={() => setMoreOpen((v) => !v)}
        />
    );

    // ── Offline toast ─────────────────────────────────────────────────────────────
    const offlineToast = isOffline && (
        <div className="pointer-events-none absolute inset-x-0 top-[84px] z-[65] flex justify-center px-4">
            <div className="flex items-center gap-2 rounded-2xl border border-red-500/40 bg-black/90 px-5 py-2.5 text-[13px] font-bold text-red-400 shadow-[0_4px_20px_rgba(0,0,0,0.7)] backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-red-400" />
                No connection — autoplay stopped
            </div>
        </div>
    );

    // ── Desktop playing toast ────────────────────────────────────────────────────
    const desktopPlayingToast = showPlayingWarn && (
        <div className="pointer-events-none absolute left-0 right-0 top-[84px] z-[60] flex justify-center">
            <div className="rounded-2xl border border-bp-accent/30 bg-black/85 px-5 py-2.5 text-[13px] font-bold text-bp-accent shadow-[0_4px_20px_rgba(0,0,0,0.6)] backdrop-blur-sm">
                Round in progress — wait for result
            </div>
        </div>
    );

    // ── Desktop more dropdown ────────────────────────────────────────────────────
    const desktopMoreDropdown = moreOpen && (
        <>
            <div className="absolute inset-0 z-[40]" onClick={() => setMoreOpen(false)} />
            <div className="gh-more-dropdown absolute right-6 top-[78px] z-[50] min-w-[148px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0b0f19] shadow-[0_8px_32px_rgba(0,0,0,0.65)]">
                {layout === "responsive" && <button onClick={() => { setMoreOpen(false); handleDeposit(); }} className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 hover:bg-white/[0.05]">Deposit</button>}
                <button
                    onClick={openRecords}
                    className="flex w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <History className="h-4 w-4 text-bp-accent" />
                    Records
                </button>
                <div className="mx-3 border-t border-white/[0.06]" />
                <button
                    onClick={() => { setMoreOpen(false); if (onRulesRequest) onRulesRequest(); else setModal("rules"); }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <BookOpen className="h-4 w-4 text-bp-accent" />
                    Rules
                </button>
                <div className="mx-3 border-t border-white/[0.06]" />
                <button
                    onClick={() => { setMoreOpen(false); setModal("sounds"); }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <Volume2 className="h-4 w-4 text-bp-accent" />
                    Sounds
                </button>
            </div>
        </>
    );

    // ── Mobile playing toast (no header inside canvas, so top-0 offset) ─────────
    const mobilePlayingToast = showPlayingWarn && (
        <div className="pointer-events-none absolute left-0 right-0 top-3 z-[60] flex justify-center">
            <div className="rounded-2xl border border-bp-accent/30 bg-black/85 px-5 py-2.5 text-[13px] font-bold text-bp-accent shadow-[0_4px_20px_rgba(0,0,0,0.6)] backdrop-blur-sm">
                Round in progress — wait for result
            </div>
        </div>
    );

    // ── Mobile more dropdown (outside scaled canvas, in physical pixels) ─────────
    const mobileMoreDropdown = moreOpen && (
        <>
            <div className="absolute inset-0 z-[80]" onClick={() => setMoreOpen(false)} />
            <div
                className="absolute right-4 z-[90] min-w-[176px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0b0f19] shadow-[0_8px_32px_rgba(0,0,0,0.65)]"
                style={{ top: mobileHeaderH + 8 }}
            >
                <button
                    onClick={openRecords}
                    className="flex w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <History className="h-4 w-4 text-bp-accent" />
                    Records
                </button>
                <div className="mx-3 border-t border-white/[0.06]" />
                <button
                    onClick={() => { setMoreOpen(false); setModal("sounds"); }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <Volume2 className="h-4 w-4 text-bp-accent" />
                    Sounds
                </button>
                <div className="mx-3 border-t border-white/[0.06]" />
                <button
                    onClick={() => { setMoreOpen(false); if (onRulesRequest) onRulesRequest(); else setModal("rules"); }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-[13px] font-semibold text-white/75 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                    <BookOpen className="h-4 w-4 text-bp-accent" />
                    Rules
                </button>
            </div>
        </>
    );

    if (layout === "responsive") return (
        <main ref={responsiveRef} data-app-width="wide" className="tc-shell relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#071321] text-white">
            {desktopHeader}{desktopPlayingToast}{offlineToast}{desktopMoreDropdown}
            <div className="relative min-h-0 flex-1 overflow-hidden">{children}</div>
            {rulesModal}{recordsModal}{soundsModal}
            <DepositSheet includePaddingBottom={false} open={depositOpen} onClose={async () => { setDepositOpen(false); await onDepositClose?.(); }} />
        </main>
    );

    /* ── Mobile: header at physical pixels, game canvas scaled below it ── */
    if (mt !== null) {
        // Canvas design height = physical space below header / scale
        const canvasDesignH = mt.designHeight - mobileHeaderH / mt.scale;

        return (
            <div
                data-app-width="wide"
                className="relative h-[100dvh] w-full max-w-none overflow-hidden bg-bp-bg select-none"
                style={{ touchAction: "pan-x pan-y", WebkitTapHighlightColor: "transparent", overscrollBehavior: "none" }}
                onContextMenu={(e) => e.preventDefault()}
            >

                {/* ── Physical-pixel header — NOT inside the scaled canvas ── */}
                <div className="absolute inset-x-0 top-0 z-[70]">
                    <GameHeaderBar
            name={name}
            subtitle={subtitle}
            headerTheme={headerTheme}
            headerCenter={headerCenter}
            balance={balance}
            locked={isLocked}
            moreOpen={moreOpen}
            onBack={handleBack}
            onDeposit={handleDeposit}
            onToggleMore={() => setMoreOpen((v) => !v)}
            headerRef={mobileHeaderRef}
        />
                </div>

                {/* ── Scaled game canvas — starts below physical header ── */}
                <main
                    className="absolute flex flex-col bg-[radial-gradient(ellipse_90%_45%_at_50%_30%,rgba(43,140,255,0.18)_0%,transparent_70%),linear-gradient(180deg,#0a1530_0%,#050b1a_100%)] font-bp-ui text-white"
                    style={{
                        width: DESIGN_W,
                        height: canvasDesignH,
                        top: mobileHeaderH,
                        left: `calc(50% - ${DESIGN_W / 2}px)`,
                        transform: `scale(${mt.scale})`,
                        transformOrigin: "top center",
                    }}
                >
                    {mobilePlayingToast}
                    {offlineToast}
                    <div className="flex flex-1 flex-col overflow-hidden">
                        {children}
                    </div>
                </main>

                {/* Mobile dropdown outside the transformed canvas so it keeps real screen sizing */}
                {mobileMoreDropdown}

                {/* Modals outside the scaled canvas — render at physical pixels */}
                {rulesModal}
                {recordsModal}
                {fullscreenModal}
                {soundsModal}

                {/* DepositSheet uses fixed positioning — outside the transformed canvas */}
                <DepositSheet includePaddingBottom={false} open={depositOpen} onClose={async () => { setDepositOpen(false); await onDepositClose?.(); }} />
            </div>
        );
    }

    /* ── Desktop: normal responsive layout ── */
    return (
        <main
            data-app-width="wide"
            className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-gradient-to-b from-bp-mid to-bp-bg font-bp-ui text-white lg:h-[100dvh] select-none"
            style={{ touchAction: "pan-x pan-y", WebkitTapHighlightColor: "transparent", overscrollBehavior: "none" }}
            onContextMenu={(e) => e.preventDefault()}
        >
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_70%_55%,rgba(43,140,255,0.22)_0%,transparent_65%),radial-gradient(ellipse_50%_40%_at_10%_0%,rgba(43,140,255,0.12)_0%,transparent_60%)]" />
            {desktopHeader}
            {desktopPlayingToast}
            {offlineToast}
            {desktopMoreDropdown}
            <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row-reverse lg:overflow-hidden lg:pb-3">
                {children}
            </div>
            {rulesModal}
            {recordsModal}
            {fullscreenModal}
            {soundsModal}
            <DepositSheet includePaddingBottom={false} open={depositOpen} onClose={async () => { setDepositOpen(false); await onDepositClose?.(); }} />
        </main>
    );
}
