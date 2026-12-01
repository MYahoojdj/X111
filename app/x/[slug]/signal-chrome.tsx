"use client";

export const ACCENT_GRADIENT =
  "linear-gradient(110deg, #ff3154 0%, #e0113a 52%, #8e0928 100%)";

/** Atmospheric lobby-inspired background shared by the private signal route. */
export function SignalBackdrop() {
  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[#06070a]" />
        <div className="sig-grid absolute inset-0 opacity-35" />
        <div className="absolute -right-[18rem] -top-[18rem] h-[42rem] w-[42rem] rounded-full bg-[#6b28cd]/20 blur-[120px]" />
        <div className="absolute -left-52 bottom-[-18rem] h-[38rem] w-[38rem] rounded-full bg-[#d3133b]/15 blur-[130px]" />
        <div className="absolute left-[8%] top-[14%] h-px w-[34%] bg-gradient-to-r from-transparent via-[#f5ca63]/20 to-transparent" />
        <div className="absolute bottom-[12%] right-[5%] h-px w-[42%] bg-gradient-to-r from-transparent via-[#ff3154]/20 to-transparent" />
        {[
          ["12%", "24%", "7s", "-1s"],
          ["84%", "18%", "9s", "-4s"],
          ["76%", "72%", "8s", "-2s"],
          ["22%", "82%", "10s", "-6s"],
        ].map(([left, top, duration, delay]) => (
          <span
            key={`${left}-${top}`}
            className="sig-orbit-dot absolute h-1 w-1 rounded-full bg-[#f5ca63] shadow-[0_0_12px_#f5ca63]"
            style={{ left, top, animationDuration: duration, animationDelay: delay }}
          />
        ))}
      </div>
      <style>{`
        .sig-grid {
          background-image:
            linear-gradient(rgba(255,255,255,.022) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.022) 1px, transparent 1px);
          background-size: 44px 44px;
          mask-image: linear-gradient(to bottom, black 0%, transparent 92%);
        }
        @keyframes sig-pulse { 0%,100% { opacity: 1 } 50% { opacity: .28 } }
        @keyframes sig-breathe { 0%,100% { transform: scale(.96); opacity: .58 } 50% { transform: scale(1.04); opacity: 1 } }
        @keyframes sig-spin { to { transform: rotate(360deg) } }
        @keyframes sig-scan-sweep { to { transform: rotate(360deg) } }
        @keyframes sig-plane-drift { 0%,100% { transform: translate(-3px, 4px) rotate(-11deg) } 50% { transform: translate(4px, -4px) rotate(-7deg) } }
        @keyframes sig-orbit { 0%,100% { transform: translateY(0); opacity: .25 } 50% { transform: translateY(-16px); opacity: 1 } }
        .sig-orbit-dot { animation: sig-orbit 8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .sig-orbit-dot, .sig-animated { animation: none !important; }
        }
      `}</style>
    </>
  );
}

export function SignalCard({ children }: { children: React.ReactNode }) {
  return (
    <section className="relative z-10 w-full max-w-[940px] overflow-hidden rounded-[30px] border border-white/[0.09] bg-[#0b0b10]/90 shadow-[0_30px_110px_rgba(0,0,0,0.72),0_0_80px_rgba(109,39,192,0.10)] backdrop-blur-2xl">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#f5ca63]/50 to-transparent" />
      {children}
    </section>
  );
}

export function SignalTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-4 transition-colors hover:border-white/[0.12] hover:bg-white/[0.04]">
      <div className="mb-2 flex items-center gap-2">
        <span className={`h-1.5 w-1.5 rounded-full ${accent ? "bg-[#35e5aa] shadow-[0_0_10px_#35e5aa]" : "bg-[#f5ca63]/65"}`} />
        <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white/35">
          {label}
        </span>
      </div>
      <div
        className={`truncate font-mono text-[13px] font-semibold tracking-[0.02em] ${accent ? "text-[#35e5aa]" : "text-white/75"}`}
      >
        {value}
      </div>
    </div>
  );
}
