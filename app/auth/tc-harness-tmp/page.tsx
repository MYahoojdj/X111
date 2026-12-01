"use client";

// TEMPORARY harness for Tower Crash visual checks. Delete after use.
import dynamic from "next/dynamic";

const TowerCrashGame = dynamic(() => import("@/components/games/tower-crash/tower-crash-game").then((m) => m.TowerCrashGame), { ssr: false });

export default function TowerHarnessPage() {
  return <div style={{ height: "100dvh" }}><TowerCrashGame initialBalance={5000} /></div>;
}
