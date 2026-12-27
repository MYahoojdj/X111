"use client";

import { useEffect, type CSSProperties } from "react";
import { JHANDI_SYMBOLS, type JhandiSymbol } from "../../lib/games/jhandi-munda";
import { SymbolFace } from "./symbol-faces";

export type JhandiDicePhase = "idle" | "rolling" | "landing";

const FACE_TRANSFORMS: readonly string[] = [
  "translateZ(calc(var(--jm-size) / 2))",
  "rotateY(180deg) translateZ(calc(var(--jm-size) / 2))",
  "rotateY(90deg) translateZ(calc(var(--jm-size) / 2))",
  "rotateY(-90deg) translateZ(calc(var(--jm-size) / 2))",
  "rotateX(90deg) translateZ(calc(var(--jm-size) / 2))",
  "rotateX(-90deg) translateZ(calc(var(--jm-size) / 2))",
];

const FINAL_TRANSFORMS: Record<JhandiSymbol, string> = {
  heart: "rotateX(0deg) rotateY(0deg)",
  spade: "rotateX(0deg) rotateY(180deg)",
  diamond: "rotateX(0deg) rotateY(-90deg)",
  club: "rotateX(0deg) rotateY(90deg)",
  flag: "rotateX(-90deg) rotateY(0deg)",
  crown: "rotateX(90deg) rotateY(0deg)",
};

type DieStyle = CSSProperties & {
  "--jm-final": string;
  "--jm-from-x": string;
  "--jm-from-y": string;
  "--jm-from-z": string;
  "--jm-delay": string;
};

const STYLE = `
@keyframes jm-wait{0%{transform:rotateX(0deg) rotateY(0deg) rotateZ(0deg) translateY(0)}50%{transform:rotateX(190deg) rotateY(260deg) rotateZ(90deg) translateY(-7px)}100%{transform:rotateX(380deg) rotateY(540deg) rotateZ(180deg) translateY(0)}}
@keyframes jm-land{0%{transform:rotateX(var(--jm-from-x)) rotateY(var(--jm-from-y)) rotateZ(var(--jm-from-z)) scale(.86);filter:blur(.5px)}68%{transform:var(--jm-final) scale(1.06) translateY(-5px);filter:blur(0)}82%{transform:var(--jm-final) scale(.96) translateY(2px)}100%{transform:var(--jm-final) scale(1) translateY(0)}}
@keyframes jm-match-pulse{0%{transform:translateY(0) scale(1);box-shadow:0 0 0 rgba(246,210,122,0)}45%{transform:translateY(-10px) scale(1.07);box-shadow:0 0 0 4px rgba(246,210,122,.95),0 0 30px rgba(246,210,122,.82)}72%{transform:translateY(-5px) scale(.99);box-shadow:0 0 0 2px rgba(246,210,122,.72),0 0 18px rgba(246,210,122,.55)}100%{transform:translateY(-6px) scale(1.02);box-shadow:0 0 0 2px rgba(246,210,122,.8),0 0 20px rgba(246,210,122,.5)}}
.jm-die-scene{--jm-size:66px;width:var(--jm-size);height:var(--jm-size);perspective:520px;transition:opacity .28s ease,filter .28s ease,transform .28s ease}
.jm-die-cube{position:relative;width:100%;height:100%;transform-style:preserve-3d;transform:var(--jm-final);will-change:transform}
.jm-die-cube[data-phase="rolling"]{animation:jm-wait .68s linear infinite;animation-delay:var(--jm-delay)}
.jm-die-cube[data-phase="landing"]{animation:jm-land 1.4s cubic-bezier(.16,.78,.19,1) var(--jm-delay) both}
.jm-die-face{position:absolute;inset:0;display:grid;place-items:center;border:1px solid rgba(86,61,24,.22);border-radius:15px;background:radial-gradient(circle at 32% 24%,#fffef4 0%,#f5efd9 62%,#dfd2ad 100%);box-shadow:inset 0 2px 4px rgba(255,255,255,.9),inset 0 -4px 8px rgba(91,64,24,.16);backface-visibility:hidden;transform:var(--jm-face)}
.jm-die-scene[data-result="true"]{opacity:.6;filter:saturate(.72)}
.jm-die-scene[data-match="true"]{z-index:2;border-radius:17px;opacity:1;filter:none;animation:jm-match-pulse .72s cubic-bezier(.16,.8,.2,1) both}
@media(max-height:859px){.jm-die-scene{--jm-size:52px}}@media(max-height:660px){.jm-die-scene{--jm-size:44px}}@media(min-width:640px) and (min-height:860px){.jm-die-scene{--jm-size:76px}}
@media(prefers-reduced-motion:reduce){.jm-die-cube[data-phase="rolling"]{animation:jm-wait .25s linear infinite}.jm-die-cube[data-phase="landing"]{animation:jm-land .12s ease-out var(--jm-delay) both}.jm-die-scene{transition:none}.jm-die-scene[data-match="true"]{animation:none;transform:translateY(-5px);box-shadow:0 0 0 2px rgba(246,210,122,.8),0 0 18px rgba(246,210,122,.45)}}
`;

export function JhandiDice({
  dice,
  selectedSymbol,
  phase,
  landingToken,
  highlightMatches,
  onSettled,
}: {
  dice: readonly JhandiSymbol[];
  selectedSymbol: JhandiSymbol;
  phase: JhandiDicePhase;
  landingToken: number;
  highlightMatches: boolean;
  onSettled: () => void;
}) {
  useEffect(() => {
    if (phase !== "landing") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(onSettled, reduced ? 220 : 1_720);
    return () => window.clearTimeout(timer);
  }, [landingToken, onSettled, phase]);

  return (
    <>
      <style>{STYLE}</style>
      <div className="grid grid-cols-3 gap-x-4 gap-y-2.5 [@media(min-height:860px)]:gap-y-5 sm:gap-x-7" aria-label="Six Jhandi Munda dice">
        {Array.from({ length: 6 }, (_, index) => {
          const symbol = dice[index] ?? JHANDI_SYMBOLS[index];
          const turns = 3 + ((landingToken + index * 7) % 3);
          const style: DieStyle = {
            "--jm-final": FINAL_TRANSFORMS[symbol],
            "--jm-from-x": `${turns * 360 + index * 47}deg`,
            "--jm-from-y": `${(turns + 1) * 360 + index * 61}deg`,
            "--jm-from-z": `${(turns - 1) * 180 + index * 29}deg`,
            "--jm-delay": `${index * 45}ms`,
          };
          const isResult = highlightMatches && phase === "idle";
          const isMatch = isResult && symbol === selectedSymbol;
          return (
            <div
              key={`${landingToken}-${index}`}
              className="jm-die-scene"
              data-result={isResult}
              data-match={isMatch}
              aria-label={`Die ${index + 1}: ${symbol}`}
            >
              <div className="jm-die-cube" data-phase={phase} style={style}>
                {JHANDI_SYMBOLS.map((face, faceIndex) => (
                  <div
                    key={face}
                    className="jm-die-face"
                    style={{ "--jm-face": FACE_TRANSFORMS[faceIndex] } as CSSProperties & { "--jm-face": string }}
                  >
                    <SymbolFace symbol={face} className="h-[58%] w-[58%] drop-shadow-sm" />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
