"use client";

import { useEffect, useState, type CSSProperties } from "react";

export type ResultFxGame =
  | "coinflip" | "dice" | "lucky-seven" | "lucky-wheel" | "mines" | "plinko"
  | "keno" | "hi-lo" | "andar-bahar" | "dragon-tiger" | "dragon-tower" | "limbo"
  | "teen-patti" | "jhandi-munda" | "nex-slots" | "neon-vault" | "rift-runner" | "starfall" | "colour-prediction";

type ResultFxEvent = { game: ResultFxGame; won: boolean; id: number };

const EVENT_NAME = "nex11:game-result-fx";
let sequence = 0;

export function fireGameResultFx(game: ResultFxGame, won: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { game, won, id: ++sequence } }));
}

const FX: Record<ResultFxGame, { glyph: string; color: string; win: string; loss: string }> = {
  coinflip: { glyph: "N", color: "#56d9ff", win: "FLIP PERFECT", loss: "BAD FLIP" },
  dice: { glyph: "D6", color: "#41e0c2", win: "ROLL HIT", loss: "ROLL MISSED" },
  "lucky-seven": { glyph: "7", color: "#ffba43", win: "SEVEN STRUCK", loss: "LUCK RAN OUT" },
  "lucky-wheel": { glyph: "24", color: "#ff476e", win: "POCKET HIT", loss: "POCKET MISSED" },
  mines: { glyph: "◇", color: "#47f0ad", win: "GEM HAUL", loss: "MINE DETONATED" },
  plinko: { glyph: "●", color: "#f6b34a", win: "CLEAN BOUNCE", loss: "COLD DROP" },
  keno: { glyph: "K", color: "#60eacb", win: "NUMBER RUN", loss: "NO HIT" },
  "hi-lo": { glyph: "A", color: "#d9c3ff", win: "READ IT RIGHT", loss: "BAD READ" },
  "andar-bahar": { glyph: "A/B", color: "#f2c46c", win: "SIDE MATCH", loss: "SIDE MISSED" },
  "dragon-tiger": { glyph: "D/T", color: "#ff9561", win: "TABLE DOMINANCE", loss: "TABLE TURNED" },
  "dragon-tower": { glyph: "♛", color: "#ff9c45", win: "SUMMIT REACHED", loss: "DRAGON STRUCK" },
  limbo: { glyph: "×", color: "#bd79ff", win: "WARP LOCKED", loss: "WARP COLLAPSE" },
  "teen-patti": { glyph: "A♠", color: "#f1c56b", win: "HAND TAKES POT", loss: "TABLE CLAIMS IT" },
  "jhandi-munda": { glyph: "6", color: "#f6d27a", win: "SYMBOLS ALIGNED", loss: "NO MATCH" },
  "nex-slots": { glyph: "7", color: "#f6d27a", win: "REELS ALIGNED", loss: "REELS MISSED" },
  "colour-prediction": { glyph: "9", color: "#a78bfa", win: "COLOUR HIT", loss: "ROUND MISSED" },
  "neon-vault": { glyph: "◆", color: "#f3c76b", win: "CORE RECOVERED", loss: "VAULT SEALED" },
  "rift-runner": { glyph: "RIFT", color: "#49e8f3", win: "RIFT CLEARED", loss: "RUN ENDED" },
  starfall: { glyph: "✦", color: "#9caeff", win: "STARS ALIGNED", loss: "DARK SKY" },
};

const STYLE = `
@keyframes grf-wash{0%{opacity:0}14%{opacity:.7}100%{opacity:0}}
@keyframes grf-ring{0%{transform:translate(-50%,-50%) scale(.2) rotate(0);opacity:0}22%{opacity:.8}100%{transform:translate(-50%,-50%) scale(1.7) rotate(32deg);opacity:0}}
@keyframes grf-sigil{0%{opacity:0;transform:translate(-50%,-50%) scale(.12) rotate(-28deg)}28%{opacity:1;transform:translate(-50%,-50%) scale(1.18) rotate(4deg)}52%{transform:translate(-50%,-50%) scale(1) rotate(0)}100%{opacity:0;transform:translate(-50%,-68%) scale(.78) rotate(0)}}
@keyframes grf-loss{0%{opacity:0;transform:translate(-50%,-50%) scale(1.45)}18%{opacity:.8;transform:translate(-50%,-50%) scale(.92)}38%{opacity:.35;transform:translate(-50%,-50%) scale(1.12)}100%{opacity:0;transform:translate(-50%,-50%) scale(.65)}}
@keyframes grf-particle{0%{opacity:0;transform:translate(-50%,-50%) scale(.15) rotate(0)}15%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(.2) rotate(240deg)}}
@keyframes grf-caption{0%,12%{opacity:0;letter-spacing:.42em;transform:translate(-50%,8px)}28%,70%{opacity:1;letter-spacing:.22em;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-8px)}}
@keyframes grf-coin{0%{transform:translate(-50%,-50%) rotateY(0) rotateZ(-35deg) scale(.2)}45%{transform:translate(-50%,-50%) rotateY(540deg) rotateZ(15deg) scale(1.15)}100%{transform:translate(-50%,-70%) rotateY(900deg) scale(.7);opacity:0}}
@keyframes grf-dice{0%{transform:translate(-50%,-50%) rotate(80deg) scale(.2)}45%{transform:translate(-50%,-50%) rotate(-18deg) scale(1.15)}65%{transform:translate(-50%,-50%) rotate(8deg) scale(1)}100%{transform:translate(-50%,-70%) rotate(0) scale(.72);opacity:0}}
@keyframes grf-wheel{0%{transform:translate(-50%,-50%) rotate(0) scale(.25)}65%{transform:translate(-50%,-50%) rotate(650deg) scale(1.08)}100%{transform:translate(-50%,-70%) rotate(790deg) scale(.65);opacity:0}}
@keyframes grf-card{0%{transform:translate(-50%,-50%) rotateY(90deg) rotateZ(-16deg) scale(.3)}45%{transform:translate(-50%,-50%) rotateY(0) rotateZ(4deg) scale(1.1)}100%{transform:translate(-50%,-72%) rotateY(-35deg) scale(.65);opacity:0}}
@keyframes grf-warp{0%{transform:translate(-50%,-50%) scaleX(.1) scaleY(1.8);opacity:0}35%{transform:translate(-50%,-50%) scaleX(1.3) scaleY(.72);opacity:1}100%{transform:translate(-50%,-50%) scaleX(2.2) scaleY(.15);opacity:0}}
@keyframes grf-flame{0%{transform:translate(-50%,-50%) scale(.2) rotate(-24deg);opacity:0}35%{transform:translate(-50%,-50%) scale(1.15) rotate(6deg);opacity:1}100%{transform:translate(-50%,-75%) scale(.6) rotate(15deg);opacity:0}}
@keyframes grf-shake{0%,100%{translate:0 0}20%{translate:-7px 1px}40%{translate:6px -2px}60%{translate:-4px 2px}80%{translate:3px 0}}
.grf-layer{position:fixed;inset:0;z-index:130;overflow:hidden;pointer-events:none;display:grid;place-items:center;isolation:isolate;color:var(--grf-color)}
.grf-wash{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,color-mix(in srgb,var(--grf-color) 22%,transparent),transparent 62%);animation:grf-wash 1.45s ease-out both}
.grf-ring{position:absolute;left:50%;top:50%;width:min(42vw,380px);aspect-ratio:1;border:2px solid color-mix(in srgb,var(--grf-color) 70%,transparent);border-radius:50%;box-shadow:0 0 38px color-mix(in srgb,var(--grf-color) 26%,transparent),inset 0 0 32px color-mix(in srgb,var(--grf-color) 15%,transparent);animation:grf-ring 1.25s cubic-bezier(.14,.7,.24,1) both}
.grf-ring+.grf-ring{width:min(58vw,520px);animation-delay:70ms;opacity:.45}
.grf-mark{position:absolute;left:50%;top:48%;width:clamp(74px,12vw,132px);height:clamp(74px,12vw,132px);display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--grf-color) 75%,transparent);border-radius:28px;background:radial-gradient(circle at 35% 25%,rgba(255,255,255,.19),rgba(7,10,21,.93) 68%);box-shadow:0 0 48px color-mix(in srgb,var(--grf-color) 45%,transparent),inset 0 1px rgba(255,255,255,.28);font:900 clamp(24px,4vw,42px)/1 ui-monospace,monospace;letter-spacing:-.08em;text-shadow:0 0 28px currentColor;animation:grf-sigil 1.35s cubic-bezier(.16,.8,.2,1) both}
.grf-caption{position:absolute;left:50%;top:calc(48% + 90px);white-space:nowrap;font:900 11px/1 ui-monospace,monospace;text-transform:uppercase;animation:grf-caption 1.45s ease-out both}
.grf-particle{position:absolute;left:50%;top:48%;width:8px;height:8px;border-radius:2px;background:currentColor;box-shadow:0 0 16px currentColor;animation:grf-particle 1.2s cubic-bezier(.14,.7,.2,1) both}
.grf-loss .grf-wash{background:radial-gradient(ellipse at 50% 50%,rgba(255,52,82,.2),transparent 66%);animation:grf-wash .9s ease-out both}
.grf-loss .grf-ring{border-color:rgba(255,73,92,.68);box-shadow:0 0 36px rgba(255,40,70,.26);animation:grf-loss .8s ease-out both}
.grf-loss .grf-mark{border-color:rgba(255,93,115,.65);color:#ff6c7b;box-shadow:0 0 38px rgba(255,50,70,.32);animation:grf-loss .72s ease-out both}
.grf-loss .grf-particle{background:#ff6574;animation-duration:.7s}
.grf-loss .grf-caption{color:#ff8792}
.grf-coinflip .grf-mark{border-radius:50%;border-width:4px;animation-name:grf-coin;backface-visibility:hidden}
.grf-dice .grf-mark,.grf-lucky-seven .grf-mark,.grf-jhandi-munda .grf-mark{border-radius:22%;animation-name:grf-dice}
.grf-lucky-wheel .grf-mark{border-radius:50%;border-width:5px;outline:7px dotted color-mix(in srgb,var(--grf-color) 65%,transparent);animation-name:grf-wheel}
.grf-hi-lo .grf-mark,.grf-andar-bahar .grf-mark{border-radius:14px 14px 26px 14px;animation-name:grf-card}
.grf-teen-patti .grf-mark{border-radius:14px 14px 28px 14px;animation-name:grf-card}
.grf-plinko .grf-mark,.grf-keno .grf-mark{border-radius:50%;animation-name:grf-dice}
.grf-limbo .grf-ring,.grf-rift-runner .grf-ring{border-radius:50%;transform:scaleX(1.45);animation-name:grf-warp}
.grf-dragon-tower .grf-mark{animation-name:grf-flame}
.grf-dragon-tiger .grf-mark{border-radius:50% 18% 50% 18%;animation-name:grf-flame}
.grf-mines .grf-mark{border-radius:12px;transform:translate(-50%,-50%) rotate(45deg);animation-name:grf-dice}
.grf-neon-vault .grf-mark{border-radius:50%;border-width:4px;outline:3px double color-mix(in srgb,var(--grf-color) 60%,transparent)}
.grf-starfall .grf-mark{border-radius:50%;clip-path:polygon(50% 0,61% 36%,99% 38%,69% 59%,79% 96%,50% 73%,20% 96%,30% 59%,1% 38%,39% 36%)}
.grf-loss .grf-mark{animation-name:grf-shake,grf-loss}
@media(prefers-reduced-motion:reduce){.grf-layer *{animation-duration:.01ms!important;animation-iteration-count:1!important}}
`;

export function GameResultFxLayer() {
  const [event, setEvent] = useState<ResultFxEvent | null>(null);

  useEffect(() => {
    const handle = (raw: Event) => {
      const detail = (raw as CustomEvent<ResultFxEvent>).detail;
      if (detail && detail.game in FX) setEvent(detail);
    };
    window.addEventListener(EVENT_NAME, handle);
    return () => window.removeEventListener(EVENT_NAME, handle);
  }, []);

  useEffect(() => {
    if (!event) return;
    const timeout = window.setTimeout(() => setEvent(null), 1500);
    return () => window.clearTimeout(timeout);
  }, [event]);

  if (!event) return null;
  const skin = FX[event.game];
  const particles = Array.from({ length: 18 }, (_, index) => {
    const angle = (index / 18) * Math.PI * 2;
    const distance = 100 + (index % 4) * 42;
    return { x: `${Math.cos(angle) * distance}px`, y: `${Math.sin(angle) * distance}px`, delay: `${(index % 6) * 24}ms` };
  });

  return (
    <div key={event.id} aria-hidden="true" className={`grf-layer ${event.won ? "grf-win" : "grf-loss"} grf-${event.game}`} style={{ "--grf-color": skin.color } as CSSProperties & { "--grf-color": string }}>
      <style>{STYLE}</style>
      <div className="grf-wash" />
      <div className="grf-ring" />
      <div className="grf-ring" />
      <div className="grf-mark">{skin.glyph}</div>
      <div className="grf-caption">{event.won ? skin.win : skin.loss}</div>
      {particles.map((particle, index) => <span key={`${event.id}-${index}`} className="grf-particle" style={{ "--x": particle.x, "--y": particle.y, animationDelay: particle.delay } as CSSProperties & { "--x": string; "--y": string }} />)}
    </div>
  );
}
