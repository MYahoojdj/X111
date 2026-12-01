import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

type AuthPageShellProps = {
  children: ReactNode;
  eyebrow?: string;
  title: string;
  description: string;
  stats?: Array<[string, string]>;
  feed?: string[];
  actionHref?: string;
  actionLabel?: string;
  aligment?: boolean;
};

export function AuthPageShell({
  children,
  eyebrow = "Live Casino Floor",
  title,
  description,
  feed = ["Table open", "Hot round", "Cashout ready"],
  actionHref = "/auth/login",
  actionLabel = "Login",
}: AuthPageShellProps) {
  return (
    <main className="relative min-h-svh w-full overflow-hidden bg-[#101925] font-bp-ui text-bp-text">
      <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_0%,rgba(34,117,236,0.10),transparent_32%)]" />

      <header className="relative z-10 mx-4 mt-4 flex items-center justify-between rounded-full border border-white/[0.08] bg-[#151f2e] py-2 pl-5 pr-2">
        <Link href="/" aria-label="X111 home">
          <Image
            src="/brand/x111/logo.webp"
            alt="X111"
            width={150}
            height={40}
            className="h-9 w-auto object-contain"
            priority
          />
        </Link>

        <Link
          href={actionHref}
          className="rounded-full bg-blue-500 px-6 py-2.5 text-[13px] font-black text-white shadow-[0_0_24px_rgba(34,117,236,0.35)] transition-all hover:bg-blue-400 active:scale-95"
        >
          {actionLabel}
        </Link>
      </header>

      <div className={
        `relative z-10 grid min-h-[calc(100svh-130px)] items-center px-5 pb-10 pt-6`
      }>
        <section className="hidden">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-bp-accent/25 bg-bp-accent/10 px-4 py-1.5 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-bp-accent" />
            <span className="text-[10px] font-bold uppercase tracking-[0.32em] text-bp-accent">
              {eyebrow}
            </span>
          </div>

          <h1 className="max-w-[620px] bg-gradient-to-b from-white to-white/60 bg-clip-text text-[clamp(3.25rem,7vw,6.8rem)] font-black leading-[0.92] tracking-tight text-transparent">
            {title}
          </h1>
          <p className="mt-5 max-w-[430px] text-base font-medium leading-7 text-white/50">
            {description}
          </p>

          {/* <div className="mt-9 grid max-w-[560px] grid-cols-3 gap-3">
            {stats.map(([value, label]) => (
              <div
                key={label}
                className="group relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.035] px-4 py-3 backdrop-blur-sm transition-colors hover:border-bp-accent/30"
              >
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-bp-accent/60 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
                <p className="font-mono text-lg font-black text-bp-accent">
                  {value}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/28">
                  {label}
                </p>
              </div>
            ))}
          </div> */}

          <div className="mt-5 flex max-w-[560px] items-center gap-2 overflow-hidden rounded-full border border-white/[0.08] bg-white/[0.03] px-5 py-3 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/38 backdrop-blur-sm">
            <span className="text-bp-win">Live</span>
            <span className="h-1 w-1 rounded-full bg-white/20" />
            {feed.map((item, index) => (
              <span
                key={item}
                className={index === 1 ? "text-bp-accent" : index === 2 ? "text-sky-300" : undefined}
              >
                {item}
              </span>
            ))}
          </div>
        </section>

        <div className="relative mx-auto w-full max-w-[420px]">
          <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[48px] bg-blue-500/[0.06] blur-3xl" />
          {children}
          <p className="mx-auto mt-5 w-fit rounded-full border border-white/[0.06] bg-[#151f2e] px-4 py-1.5 text-center text-[10px] leading-relaxed text-white/35">
            18+ only. Play responsibly. Gambling can be addictive.
          </p>
        </div>
      </div>
    </main>
  );
}
