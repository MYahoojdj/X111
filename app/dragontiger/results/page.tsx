import type { Metadata } from "next";
import localFont from "next/font/local";
import { SignalBackdrop } from "@/app/x/[slug]/signal-chrome";
import { DragonTigerResults } from "./results-view";

const orbitron = localFont({
  src: "../../../public/fonts/orbitron-variable.ttf",
  weight: "400 900",
  variable: "--font-orbitron",
  display: "swap",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dragon Tiger Results",
  robots: { index: false, follow: false, nocache: true },
};

export default function DragonTigerResultsPage() {
  return (
    <main className={`${orbitron.variable} relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#06070a] px-3 py-5 text-white sm:px-5 sm:py-8`}>
      <SignalBackdrop />
      <DragonTigerResults initialNow={Date.now()} />
    </main>
  );
}
