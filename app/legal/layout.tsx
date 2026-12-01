import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { AuthLink } from "@/components/auth/auth-link";

export const metadata: Metadata = {
  title: { template: "%s — Nex11", default: "Legal — Nex11" },
};

const LINKS = [
  ["Terms", "/legal/terms"],
  ["Privacy", "/legal/privacy"],
  ["Responsible", "/legal/responsible"],
];

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-[#050b1a] font-[Inter,system-ui,sans-serif] text-[#f0f5ff]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_at_top,rgba(43,140,255,0.14),transparent_65%)]" />

      {/* Sticky header */}
      <header className="sticky top-0 z-20 h-[61px] border-b border-white/[0.06] bg-[#050b1a]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-[600px] items-center justify-between gap-3 px-5">
          <Link href="/" className="shrink-0">
            <Image
              src="/brand/x111/logo.webp"
              alt="X111"
              width={130}
              height={50}
              className="h-10 w-auto object-contain"
            />
          </Link>

          <nav className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] p-1">
            {LINKS.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="rounded-full px-3 py-1.5 text-[11px] font-semibold text-white/50 transition-colors hover:bg-[#2b8cff]/15 hover:text-white"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {/* Page content */}
      <main className="relative mx-auto w-full max-w-[600px] px-5 py-8 pb-24">
        {children}
      </main>

      {/* Footer */}
      <footer className="relative border-t border-white/[0.05] py-8 text-center">
        <div className="mx-auto flex w-fit flex-wrap items-center justify-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.03] px-4 py-2">
          <Link href="/" className="rounded-full px-3 py-1 text-[11px] text-white/40 transition-colors hover:text-white/80">← Home</Link>
          <AuthLink view="login" className="rounded-full px-3 py-1 text-[11px] text-white/40 transition-colors hover:text-white/80">Login</AuthLink>
          <AuthLink view="signup" className="rounded-full px-3 py-1 text-[11px] text-white/40 transition-colors hover:text-white/80">Sign Up</AuthLink>
          <span className="px-2 text-[11px] text-white/20">© 2026 Nex11</span>
        </div>
      </footer>
    </div>
  );
}
