import type { ReactNode } from "react";

export function slugify(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Title block + sticky table-of-contents chip rail. */
export function LegalHero({
  eyebrow = "Legal",
  title,
  meta,
  intro,
  toc,
}: {
  eyebrow?: string;
  title: string;
  meta?: string;
  intro?: string;
  toc: string[];
}) {
  return (
    <>
      <div className="relative mb-2 overflow-hidden rounded-[32px] border border-white/[0.07] bg-[radial-gradient(circle_at_top_right,rgba(43,140,255,0.22),transparent_55%),linear-gradient(160deg,#0a1530,#050b1a)] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.35)] sm:p-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#2b8cff]/20 blur-3xl" />
        <span className="inline-flex items-center gap-2 rounded-full border border-[#2b8cff]/30 bg-[#2b8cff]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.28em] text-[#7db8ff]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2b8cff]" />
          {eyebrow}
        </span>
        <h1 className="mt-4 text-[34px] font-black leading-[1.05] tracking-tight text-[#f4f1ff] sm:text-5xl">
          {title}
        </h1>
        {meta && <p className="mt-3 text-[12px] text-white/35">{meta}</p>}
        {intro && (
          <p className="mt-5 max-w-2xl text-[16px] leading-[1.75] text-white/60">{intro}</p>
        )}
      </div>

      <nav
        aria-label="Table of contents"
        className="sticky top-[61px] z-10 -mx-5 mb-10 border-b border-white/[0.05] bg-[#050b1a]/85 px-5 py-3 backdrop-blur-md"
      >
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {toc.map((t) => (
            <a
              key={t}
              href={`#${slugify(t)}`}
              className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-[11px] font-semibold text-white/55 transition-colors hover:border-[#2b8cff]/50 hover:bg-[#2b8cff]/10 hover:text-white"
            >
              {t}
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const m = title.match(/^(\d+)\.\s*(.*)$/);
  return (
    <section
      id={slugify(title)}
      className="mb-6 scroll-mt-32 rounded-[28px] border border-white/[0.06] bg-white/[0.02] p-6 sm:p-8"
    >
      <div className="mb-5 flex items-center gap-3">
        {m && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#2b8cff]/15 font-mono text-[12px] font-black text-[#2b8cff]">
            {m[1].padStart(2, "0")}
          </span>
        )}
        <h2 className="text-xl font-extrabold tracking-tight text-[#f4f1ff] sm:text-2xl">
          {m ? m[2] : title}
        </h2>
      </div>
      <div className="space-y-4 text-[15px] leading-[1.8] text-white/60">{children}</div>
    </section>
  );
}

export function Item({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-[11px] h-1 w-3 shrink-0 rounded-full bg-[#2b8cff]/60" />
      <p>{children}</p>
    </div>
  );
}
