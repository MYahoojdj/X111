type GemStyle = "circle" | "diamond";
type TileState = "hidden" | "safe" | "mine" | "hidden-revealed-safe" | "hidden-revealed-mine";
function GemGlyph({ style }: { style: GemStyle }) {
  if (style === "circle") {
    return (
      <div className="relative h-[42%] w-[42%]">
        <div
          className="absolute inset-0 rounded-full bg-bp-win"
          style={{
            boxShadow:
              "inset 0 -3px 8px rgba(0,0,0,.35), inset 0 3px 6px rgba(255,255,255,.55), 0 0 18px rgba(94,234,212,.55)",
          }}
        />
        <div className="absolute left-[26%] top-[22%] h-[26%] w-[26%] rounded-full bg-white/70 blur-[2px]" />
      </div>
    );
  }
  return (
    <div className="relative h-[44%] w-[44%]" style={{ transform: "rotate(45deg)" }}>
      <div
        className="absolute inset-0 rounded-[6px] bg-gradient-to-br from-[#9bf6e7] via-bp-win to-[#1eb39b]"
        style={{
          boxShadow:
            "inset 0 -4px 10px rgba(0,0,0,.35), inset 0 4px 8px rgba(255,255,255,.55), 0 0 22px rgba(94,234,212,.55)",
        }}
      />
      <div className="absolute left-[12%] top-[12%] h-[24%] w-[24%] rounded-[3px] bg-white/70" />
    </div>
  );
}

function MineGlyph() {
  return (
    <div className="relative h-[46%] w-[46%]">
      <div
        className="absolute inset-0 rounded-full"
        style={{
          background:
            "radial-gradient(circle at 30% 28%, #4d3a3f 0%, #1c0e16 60%, #0b0507 100%)",
          boxShadow:
            "inset 0 -3px 8px rgba(0,0,0,.6), inset 0 3px 6px rgba(255,255,255,.18), 0 0 22px rgba(255,93,115,.55)",
        }}
      />
      <div className="absolute left-[22%] top-[20%] h-[22%] w-[22%] rounded-full bg-white/40 blur-[1.5px]" />
      <div className="absolute left-[58%] top-[-12%] h-[28%] w-[8%] rotate-[18deg] rounded-full bg-[#3a2628]" />
      <div
        className="absolute left-[64%] top-[-18%] h-[18%] w-[18%] rounded-full bg-bp-accent"
        style={{ boxShadow: "0 0 14px rgba(43,140,255,.85), 0 0 4px rgba(255,255,255,.9) inset" }}
      />
    </div>
  );
}

export function Tile({ state, gemStyle, multAtReveal, onClick, dim, isJustRevealedMine, disabled = false }: {
  state: TileState;
  gemStyle: GemStyle;
  multAtReveal?: number;
  onClick: () => void;
  dim?: boolean;
  isJustRevealedMine?: boolean;
  disabled?: boolean;
}) {
  const isHidden = state === "hidden";
  const isSafe = state === "safe" || state === "hidden-revealed-safe";
  const isMine = state === "mine" || state === "hidden-revealed-mine";
  const wasReveal = state === "safe" || state === "mine";

  return (
    <button
      onClick={onClick}
      disabled={!isHidden || disabled}
      className={`group relative h-full w-full overflow-hidden rounded-[12px] sm:rounded-[16px] border transition-all duration-200
        ${isHidden
          ? "border-white/[0.06] bg-gradient-to-b from-[#131b2f] to-[#091121] hover:border-bp-accent/40 hover:from-[#18233d] hover:to-[#0e1629] active:scale-[.97]"
          : ""
        }
        ${state === "safe" ? "border-bp-win/30 bg-bp-win/[0.06]" : ""}
        ${state === "mine" ? "border-bp-lose/50 bg-bp-lose/[0.10]" : ""}
        ${state === "hidden-revealed-safe" ? "border-white/[0.04] bg-bp-win/[0.04] opacity-60" : ""}
        ${state === "hidden-revealed-mine" ? "border-white/[0.04] bg-bp-lose/[0.06] opacity-60" : ""}
        ${dim && isHidden ? "opacity-50" : ""}
      `}
      style={{ cursor: isHidden ? "pointer" : "default" }}
    >
      {isHidden && (
        <>
          <div className="pointer-events-none absolute inset-1 rounded-[10px] sm:rounded-[14px] border border-white/[0.04]" />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(255,255,255,.05) 0%, transparent 60%)" }}
          />
          <div className="absolute inset-0 flex items-center justify-center font-bp-mono text-[10px] font-black tracking-wider text-white/15 group-hover:text-bp-accent/50">
            ?
          </div>
        </>
      )}

      {isSafe && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ animation: wasReveal ? "mines-reveal-safe .42s ease-out" : "none" }}
        >
          <GemGlyph style={gemStyle} />
          {wasReveal && multAtReveal != null && (
            <div className="absolute bottom-1 left-1 right-1 text-center font-bp-mono text-[8px] sm:text-[9px] font-black text-bp-win/80">
              {multAtReveal.toFixed(2)}×
            </div>
          )}
        </div>
      )}

      {isMine && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ animation: isJustRevealedMine ? "mines-reveal-mine .55s ease-out" : "none" }}
        >
          <MineGlyph />
          {isJustRevealedMine && (
            <>
              <div
                className="pointer-events-none absolute inset-0 rounded-full border border-bp-lose/60"
                style={{ animation: "mines-shockwave .8s ease-out forwards" }}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{ background: "radial-gradient(circle at 50% 50%, rgba(255,93,115,.35) 0%, transparent 65%)" }}
              />
            </>
          )}
        </div>
      )}
    </button>
  );
}



