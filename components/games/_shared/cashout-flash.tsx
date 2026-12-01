export const CASHOUT_FLASH_MS = 1300;

export function CashoutFlash({ amount }: { amount: number }) {
  return (
    <>
      <style>{`
        @keyframes cf-bg { 0%{opacity:0.55} 35%{opacity:0.55} 100%{opacity:0} }
        @keyframes cf-rise { 0%{transform:translateY(0) scale(1);opacity:1} 100%{transform:translateY(-80px) scale(1.18);opacity:0} }
      `}</style>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-30 rounded-[inherit] motion-reduce:!animate-none"
        style={{ background: "radial-gradient(ellipse at 50% 60%, rgba(16,185,129,0.28) 0%, transparent 70%)", animation: `cf-bg ${CASHOUT_FLASH_MS}ms ease-out forwards` }}
      />
      <div
        role="status"
        className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center motion-reduce:!animate-none"
        style={{ animation: `cf-rise ${CASHOUT_FLASH_MS}ms ease-out forwards` }}
      >
        <span className="sr-only">Cashed out </span>
        <span className="rounded-2xl border border-emerald-400/40 bg-emerald-500/20 px-5 py-2 font-mono text-2xl font-black text-emerald-300 shadow-[0_0_32px_rgba(16,185,129,0.45)] backdrop-blur-sm">
          +{amount.toFixed(2)}
        </span>
      </div>
    </>
  );
}
