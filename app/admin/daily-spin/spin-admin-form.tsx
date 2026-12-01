"use client";

import { useMemo, useState } from "react";
import type { DailySpinSegment } from "@/lib/supabase/schema";
import type { DailySpinConfig } from "@/lib/daily-spin.server";
import { expectedValue } from "@/lib/daily-spin";
import { updateDailySpinConfig } from "@/lib/actions/daily-spin-admin";

const input = "w-full rounded-xl border border-border/70 bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40";

export function DailySpinAdminForm({ initial }: { initial: DailySpinConfig }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [creditType, setCreditType] = useState<"cash" | "bonus">(initial.creditType);
  const [wagering, setWagering] = useState(initial.wageringMultiplier ?? 0);
  const [segments, setSegments] = useState<DailySpinSegment[]>(initial.segments);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const weight = useMemo(() => segments.reduce((sum, segment) => sum + Number(segment.weight || 0), 0), [segments]);
  const ev = useMemo(() => expectedValue(segments), [segments]);
  const change = (index: number, patch: Partial<DailySpinSegment>) => setSegments((current) => current.map((segment, i) => i === index ? { ...segment, ...patch } : segment));

  async function save() {
    setSaving(true); setMessage("");
    try {
      await updateDailySpinConfig({ enabled, creditType, wageringMultiplier: creditType === "bonus" ? wagering : null, segments });
      setMessage("Saved. New spins now use this configuration.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save."); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5 rounded-2xl border border-border/70 bg-card/60 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold">Reward configuration</h2><p className="mt-1 text-xs text-muted-foreground">Weights must equal 100%. Amounts must stay within PKR 25–5,000.</p></div><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-4 w-4" /> Feature enabled</label></div>
    <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Credit balance<select className={`${input} mt-1.5`} value={creditType} onChange={(event) => setCreditType(event.target.value as "cash" | "bonus")}><option value="cash">Cash balance</option><option value="bonus">Bonus balance</option></select></label><label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Wagering multiplier<input className={`${input} mt-1.5`} type="number" min="0" max="100" step="0.1" disabled={creditType !== "bonus"} value={wagering} onChange={(event) => setWagering(Number(event.target.value))} /></label></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead><tr className="text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="pb-2">Label</th><th className="pb-2">Amount</th><th className="pb-2">Weight %</th><th className="pb-2">Color</th></tr></thead><tbody>{segments.map((segment, index) => <tr key={index}><td className="pr-2 py-1"><input className={input} value={segment.label} onChange={(event) => change(index, { label: event.target.value })} /></td><td className="pr-2 py-1"><input className={input} type="number" min="25" max="5000" value={segment.amount} onChange={(event) => change(index, { amount: Number(event.target.value) })} /></td><td className="pr-2 py-1"><input className={input} type="number" min="0.0001" step="0.1" value={segment.weight} onChange={(event) => change(index, { weight: Number(event.target.value) })} /></td><td className="py-1"><div className="flex items-center gap-2"><input type="color" value={segment.color} onChange={(event) => change(index, { color: event.target.value })} /><input className={input} value={segment.color} onChange={(event) => change(index, { color: event.target.value })} /></div></td></tr>)}</tbody></table></div>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background/60 p-3 text-sm"><span>Weight: <b className={Math.abs(weight - 100) < .0001 ? "text-emerald-400" : "text-rose-400"}>{weight.toFixed(2)}%</b> · Expected cost: <b>PKR {ev.toFixed(2)}</b></span><button type="button" onClick={save} disabled={saving || Math.abs(weight - 100) > .0001} className="rounded-xl bg-primary px-5 py-2 font-semibold text-primary-foreground disabled:opacity-40">{saving ? "Saving…" : "Save configuration"}</button></div>
    {message && <p className="text-sm text-muted-foreground">{message}</p>}
  </section>;
}
