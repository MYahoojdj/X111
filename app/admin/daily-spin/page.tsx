import { requireCapabilityPage } from "@/lib/auth/permissions";
import { expectedValue } from "@/lib/daily-spin";
import { getDailySpinAdminStats, getDailySpinConfig } from "@/lib/daily-spin.server";
import { DailySpinAdminForm } from "./spin-admin-form";

export default async function DailySpinAdminPage() {
  await requireCapabilityPage("manage_platform_settings");
  const [config, stats] = await Promise.all([getDailySpinConfig(), getDailySpinAdminStats()]);
  return (
    <div className="space-y-6">
      <div><p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary/80">Admin Panel</p><h1 className="mt-1 text-2xl font-bold tracking-tight">Daily Free Spin</h1><p className="mt-1 text-sm text-muted-foreground">Control reward cost, settlement type, and today’s activity.</p></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Expected value / spin" value={`PKR ${expectedValue(config.segments).toFixed(2)}`} />
        <Stat label="Spins today" value={stats.spinCount.toLocaleString("en-PK")} />
        <Stat label="Payout today" value={`PKR ${stats.totalPayout.toLocaleString("en-PK")}`} />
      </div>
      <DailySpinAdminForm initial={config} />
      <section className="overflow-hidden rounded-2xl border border-border/70 bg-card/60"><div className="border-b border-border/60 px-4 py-3"><h2 className="font-semibold">Recent winners</h2></div><div className="divide-y divide-border/50">{stats.recent.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No spins yet.</p> : stats.recent.map((winner) => <div key={`${winner.userId}-${winner.createdAt.toISOString()}`} className="flex items-center justify-between gap-4 px-4 py-3 text-sm"><span><b>{winner.displayName ?? winner.username ?? "Player"}</b><small className="ml-2 text-muted-foreground">{winner.createdAt.toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}</small></span><strong className="text-emerald-400">PKR {Number(winner.amount).toLocaleString("en-PK")}</strong></div>)}</div></section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-border/70 bg-card/60 p-4"><p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>;
}
