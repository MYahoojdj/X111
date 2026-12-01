import type { ReactNode } from "react";
import { TowerIcon } from "./tower-icons";

type ResultPanelProps = { title: string; actualReturn?: string; profit?: string; practiceScore?: string; children?: ReactNode; onReplay?: () => void };
export function TowerResultPanel({ title, actualReturn, profit, practiceScore, children, onReplay }: ResultPanelProps) {
  return <section role="dialog" aria-labelledby="tower-result-title" className="rounded-2xl border-2 border-[#ffd348]/60 bg-[#10243e]/95 p-5 text-white shadow-2xl backdrop-blur">
    <h2 id="tower-result-title" className="text-center text-xl font-black text-[#fff0a1]">{title}</h2>
    <dl className="mt-4 grid grid-cols-2 gap-3 text-center">
      {actualReturn && <div className="rounded-xl bg-white/[0.08] p-3"><dt className="text-xs text-white/60">Actual return</dt><dd className="font-black">{actualReturn}</dd></div>}
      {profit && <div className="rounded-xl bg-white/[0.08] p-3"><dt className="text-xs text-white/60">Profit</dt><dd className="font-black text-[#ffd348]">{profit}</dd></div>}
      {practiceScore && <div className="col-span-2 rounded-xl bg-white/[0.08] p-3"><dt className="text-xs text-white/60">Practice score</dt><dd className="font-black text-[#ffd348]">{practiceScore}</dd></div>}
    </dl>
    {children}
    {onReplay && <button type="button" onClick={onReplay} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#148ecb] font-black outline-none focus-visible:ring-4 focus-visible:ring-white"><TowerIcon name="replay" className="size-5"/>PLAY AGAIN</button>}
  </section>;
}

export function TowerReconnectPanel({ message }: { message: string }) {
  return <div role="status" className="rounded-xl border border-white/20 bg-[#10243e]/[0.92] p-4 text-center text-sm text-white"><div className="font-black text-[#fff0a1]">Reconnecting safely</div><p className="mt-1 text-white/75">{message}</p></div>;
}

export function TowerFirstUseHint({ input = "touch" }: { input?: "touch" | "keyboard" }) {
  return <div className="flex items-center gap-2 rounded-full bg-[#10243e]/[0.88] px-4 py-2 text-xs font-bold text-white shadow-lg"><TowerIcon name={input} className="size-5 text-[#ffd348]"/>{input === "touch" ? "BUILD risks the next block · COLLECT locks your return" : "Press B to build · C to collect"}</div>;
}
