"use client";

import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { PaymentMethodLogo, paymentMethodLabel } from "@/components/payment-method-logo";
import { maskPaymentDestination } from "@/lib/payment-privacy";
import { fmtWalletCredit } from "@/lib/finance-limits";
import { PaymentActionIcon } from "./payment-action-icon";
import { PanelHeader } from "./panel-header";

interface Deposit {
  id: string;
  amount: string;
  bonus?: number | null;
  status: string;
  gateway?: string | null;
  account_label?: string | null;
  created_at: string;
}

interface Withdrawal {
  id: string;
  amount: string;
  method: string;
  destination: string;
  status: string;
  rejection_reason?: string | null;
  created_at: string;
}

interface RecordsData {
  deposits: Deposit[];
  withdrawals: Withdrawal[];
}

function depositStatus(s: string): { label: string; tone: string } {
  switch (s) {
    case "confirmed": return { label: "Confirmed", tone: "text-bp-win" };
    case "pending":   return { label: "Pending approval", tone: "text-blue-300" };
    case "cancelled":
    case "failed":    return { label: "Declined", tone: "text-bp-lose" };
    default:          return { label: s, tone: "text-white/40" };
  }
}

function withdrawalStatus(s: string): { label: string; tone: string } {
  switch (s) {
    case "completed":  return { label: "Paid", tone: "text-bp-win" };
    case "pending":
    case "processing": return { label: "Pending", tone: "text-blue-300" };
    case "rejected":
    case "failed":     return { label: "Rejected", tone: "text-bp-lose" };
    default: return { label: s || "Unknown", tone: "text-slate-400" };
  }
}

export function PaymentsHistoryPanel({
  kind,
  onBack,
}: {
  kind: "deposit" | "withdrawal";
  onBack: () => void;
}) {
  const [data, setData] = useState<RecordsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/records", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load");
      setData(await res.json());
    } catch {
      setError("Could not load history. Tap refresh to retry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRecords(); }, []);

  const isDeposit = kind === "deposit";
  const deposits = data?.deposits ?? [];
  const withdrawals = data?.withdrawals ?? [];
  const count = isDeposit ? deposits.length : withdrawals.length;

  return (
    <div className="relative m-auto flex min-h-0 w-full max-w-[600px] flex-1 flex-col bg-[#101925] font-bp-ui">
      <PanelHeader title={isDeposit ? "Deposits" : "Withdrawals"} icon={<PaymentActionIcon kind={isDeposit ? "deposit" : "withdraw"} className="size-6" />} onBack={onBack} />

      {/* Sub-header */}
      <div className="mx-3.5 mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#2d3d50] bg-[#162231] py-1 pl-3 pr-1.5">
        <span className="text-xs text-slate-300">
          {loading ? "Loading…" : `${count} ${isDeposit ? "deposit" : "withdrawal"}${count === 1 ? "" : "s"}`}
        </span>
        <button
          type="button"
          onClick={fetchRecords}
          disabled={loading}
          aria-label="Refresh payment history"
          className="x111-icon-button w-auto min-w-10 grid-flow-col gap-1.5 px-2.5 text-xs font-semibold text-blue-300"
        >
          <RefreshCw size={12} className={loading ? "motion-safe:animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* List */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3.5 pb-6 pt-3">
        {error ? (
          <EmptyState message={error} />
        ) : loading ? (
          <LoadingRows />
        ) : isDeposit ? (
          deposits.length === 0 ? (
            <EmptyState icon={<ShieldCheck size={34} strokeWidth={1.25} className="text-blue-300" />} message="Your deposit history will appear here." />
          ) : (
            deposits.map((d) => {
              const st = depositStatus(d.status);
              const gateway = d.gateway ?? "deposit";
              const method = d.gateway ? paymentMethodLabel(d.gateway) : "Deposit";
              return (
                <Row
                  key={d.id}
                  icon={<PaymentMethodLogo gateway={gateway} label={method} size={40} />}
                  title={method}
                  subtitle={d.account_label ?? undefined}
                  date={d.created_at}
                  amount={`+${fmtWalletCredit(Number(d.amount))}`}
                  amountTone="text-bp-win"
                  statusLabel={st.label}
                  statusTone={st.tone}
                  credit={d.status === "confirmed" && d.bonus ? `${fmtWalletCredit(Number(d.amount) + d.bonus)} credited` : undefined}
                />
              );
            })
          )
        ) : withdrawals.length === 0 ? (
          <EmptyState icon={<ShieldCheck size={34} strokeWidth={1.25} className="text-blue-300" />} message="Your withdrawal history will appear here." />
        ) : (
          withdrawals.map((w) => {
            const st = withdrawalStatus(w.status);
            const method = paymentMethodLabel(w.method);
            return (
              <Row
                key={w.id}
                icon={<PaymentMethodLogo gateway={w.method} label={method} size={40} />}
                title={method}
                subtitle={maskPaymentDestination(w.destination)}
                date={w.created_at}
                amount={`-${fmtWalletCredit(Number(w.amount))}`}
                amountTone="text-bp-text"
                statusLabel={st.label}
                statusTone={st.tone}
                note={w.status === "rejected" && w.rejection_reason ? w.rejection_reason : undefined}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

function Row({
  icon, title, subtitle, date, amount, amountTone, statusLabel, statusTone, note, credit,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  date: string;
  amount: string;
  amountTone: string;
  statusLabel: string;
  statusTone: string;
  note?: string;
  credit?: string;
}) {
  return (
    <div className="rounded-lg border border-[#2a3b52] bg-[#151f2e] p-[14px_16px]">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white/[0.05] ring-1 ring-white/[0.08]">
            {icon}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-bp-text">{title}</p>
            {subtitle && (
              <p className="mt-0.5 max-w-[180px] truncate font-bp-mono text-[10px] text-white/30">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className={`font-bp-mono text-[13px] font-bold ${amountTone}`}>{amount}</p>
          <p className={`mt-0.5 text-[9px] font-bold uppercase tracking-[0.3px] ${statusTone}`}>
            {statusLabel}
          </p>
        </div>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400">{formatDate(date)}</span>
        {credit && <span className="text-right text-xs text-amber-300">{credit}</span>}
      </div>
      {note && (
        <p className="mt-2 rounded-[10px] border border-bp-lose/20 bg-bp-lose/[0.08] px-2.5 py-[7px] text-[10px] text-bp-lose">
          {note}
        </p>
      )}
    </div>
  );
}

function EmptyState({ message, icon }: { message: string; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-start gap-2.5 px-4 pt-10 text-slate-400">
      {icon}
      <p className="text-center text-xs">{message}</p>
    </div>
  );
}

function LoadingRows() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={`h-16 rounded-lg border border-[#2a3b52] bg-[#151f2e] ${["opacity-100", "opacity-85", "opacity-70", "opacity-55", "opacity-40"][i]}`} />
      ))}
    </>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return (
    d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit" }) +
    " " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}
