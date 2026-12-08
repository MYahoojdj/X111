"use client";

import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CashierActions } from "@/components/protected/cashier-actions";
import { WalletBalanceLine } from "@/components/protected/wallet-balance-line";
import { PaymentMethodLogo } from "@/components/payment-method-logo";
import { useToast } from "@/components/ui/toast-provider";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowUpRight, Check, Lock, ShieldCheck, X } from "lucide-react";
import { playClick } from "@/lib/sound";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";
import {
  trackWithdrawal,
  withdrawalSubmittedToast,
} from "@/lib/withdrawal-tracker";
import {
  MIN_WITHDRAWAL,
  MAX_WITHDRAWAL,
  WITHDRAW_MIN_TOTAL_DEPOSIT,
  fmtPkr,
} from "@/lib/finance-limits";
import { maskPaymentDestination } from "@/lib/payment-privacy";

const METHOD_META: Record<string, { label: string; placeholder: string }> = {
  jazzcash:    { label: "JazzCash",  placeholder: "03001234567" },
  easypaisa:   { label: "Easypaisa", placeholder: "03001234567" },
  crypto_usdt: { label: "USDT",      placeholder: "Wallet address" },
  crypto_eth:  { label: "ETH",       placeholder: "0x..." },
};
const inputCls = "w-full rounded-lg border border-[#34465d] bg-[#162231] px-4 py-3 text-sm text-bp-text placeholder:text-slate-400 focus:border-blue-400 focus:outline-none";
const primaryModalButtonCls = "x111-primary min-h-12 w-full rounded-lg px-4 text-sm font-semibold disabled:pointer-events-none disabled:border-[#52617a] disabled:bg-[#3e4e64] disabled:text-slate-200/60";

type Step = "form" | "submitting";

/**
 * While the request is in flight the sheet walks through what the server is
 * doing — checking, reserving the amount, handing it on. Each stage is shown
 * for at least a beat so a fast response doesn't flash the screen.
 */
const STAGE_AT_MS = [0, 700, 1500];
const MIN_SUBMIT_MS = 1800;
const CONFIRM_BEAT_MS = 450;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface WithdrawSheetProps {
  open: boolean;
  onClose: () => void;
  balance: number;
  /** Lifetime deposits — withdrawals stay locked below WITHDRAW_MIN_TOTAL_DEPOSIT. */
  totalDeposited?: number;
  /** Optional: switch the drawer over to the deposit flow from the locked screen. */
  onDeposit?: () => void;
}

export function WithdrawSheet({ open, onClose, balance, totalDeposited = 0, onDeposit }: WithdrawSheetProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [availableMethods, setAvailableMethods] = useState<{ gateway: string; logo: string | null }[] | null>(null);
  const [method, setMethod]           = useState("jazzcash");
  const [amount, setAmount]           = useState("");
  const [destination, setDestination] = useState("");
  const [accountName, setAccountName] = useState("");
  const [error, setError]             = useState<string | null>(null);
  const [step, setStep]               = useState<Step>("form");
  const [submitStage, setSubmitStage] = useState(0);
  const [firstDepositReminderDismissed, setFirstDepositReminderDismissed] = useState(false);
  const reminderRef = useRef<HTMLDialogElement>(null);
  const reminderDepositRef = useRef<HTMLButtonElement>(null);
  // Bumped on every reset, so a request still in flight when the sheet is
  // closed can tell it no longer owns the screen.
  const attemptRef = useRef(0);

  const visibleMethods = (availableMethods ?? []).map((a) => ({
    id: a.gateway,
    label: METHOD_META[a.gateway]?.label ?? a.gateway,
    placeholder: METHOD_META[a.gateway]?.placeholder ?? "Account / address",
    logo: a.logo,
  }));

  const selectedMethod =
    visibleMethods.find((m) => m.id === method) ??
    visibleMethods[0] ?? { id: "", label: "your account", placeholder: "Account / address", logo: null };

  const eligible = totalDeposited >= WITHDRAW_MIN_TOTAL_DEPOSIT;
  const remainingToUnlock = Math.max(0, WITHDRAW_MIN_TOTAL_DEPOSIT - totalDeposited);
  const showFirstDepositReminder = open && totalDeposited === 0 && !firstDepositReminderDismissed;

  useEffect(() => {
    const dialog = reminderRef.current;
    if (showFirstDepositReminder && dialog && !dialog.open) {
      dialog.showModal();
      reminderDepositRef.current?.focus();
    } else if (!showFirstDepositReminder && dialog?.open) {
      dialog.close();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [showFirstDepositReminder]);

  useEffect(() => {
    if (!open) setFirstDepositReminderDismissed(false);
  }, [open]);

  // Load available withdrawal methods whenever the sheet opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/withdrawals/methods", { cache: "no-store" });
        if (!res.ok) throw new Error("Unable to load withdrawal methods.");
        const data = await res.json();
        if (cancelled) return;
        setAvailableMethods(Array.isArray(data.methods) ? data.methods : []);
      } catch {
        if (!cancelled) { setAvailableMethods([]); setError("Unable to load withdrawal methods. Reopen the form to try again."); }
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  const reset = () => {
    attemptRef.current += 1;
    setMethod("jazzcash");
    setAmount("");
    setDestination("");
    setAccountName("");
    setError(null);
    setStep("form");
    setSubmitStage(0);
  };

  const handleClose = () => { reset(); onClose(); };

  const handleSubmit = async () => {
    if (!eligible) {
      setError(`Withdrawals unlock after ${fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)} in total deposits.`);
      return;
    }
    const amt = Number(amount);
    if (!amt || amt < MIN_WITHDRAWAL) { setError(`Minimum withdrawal is ${fmtPkr(MIN_WITHDRAWAL)}.`); return; }
    if (amt > MAX_WITHDRAWAL)         { setError(`Maximum withdrawal is ${fmtPkr(MAX_WITHDRAWAL)}.`); return; }
    if (amt > balance)       { setError("Amount exceeds your available balance."); return; }
    if (!destination.trim()) { setError(`Enter your ${selectedMethod.label} account or address.`); return; }
    if (!selectedMethod.id) { setError("Choose a withdrawal method."); return; }

    const attempt = ++attemptRef.current;
    const live = () => attemptRef.current === attempt;
    const sent = { amount: amt, methodLabel: selectedMethod.label };

    setError(null);
    setSubmitStage(0);
    setStep("submitting");
    const stageTimers = STAGE_AT_MS.slice(1).map((at, i) =>
      setTimeout(() => { if (live()) setSubmitStage(i + 1); }, at)
    );
    const minShown = wait(MIN_SUBMIT_MS);

    // Back to the form with the reason, unless the sheet was closed meanwhile.
    const fail = (message: string) => {
      if (!live()) return;
      setStep("form");
      setError(message);
    };

    // Tick every stage off before moving on, so the hand-off reads as finished.
    const finishStages = async () => {
      if (!live()) return false;
      setSubmitStage(STAGE_AT_MS.length);
      await wait(CONFIRM_BEAT_MS);
      return live();
    };

    try {
      const res  = await fetch("/api/withdrawals/initiate", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          method: selectedMethod.id,
          amount: amt,
          destination: destination.trim(),
          accountName: accountName.trim(),
        }),
      });
      const data = await res.json();
      await minShown;

      if (!res.ok) {
        fail(data.error ?? "Something went wrong. Please try again.");
        return;
      }

      // Submitted and waiting to be paid out. There's nothing more for the
      // player to do here, so the sheet closes; the finance provider's watcher
      // posts the "sent" toast once it has actually been paid.
      trackWithdrawal({ id: data.withdrawalId, ...sent });
      router.refresh();
      if (await finishStages()) handleClose();
      const t = withdrawalSubmittedToast(sent);
      toast(t.message, "success", { description: t.description, duration: 6000 });

    } catch {
      await minShown;
      fail("Unable to reach payment service. Please check your connection and try again.");
    } finally {
      stageTimers.forEach(clearTimeout);
    }
  };

  const submitStages = [
    { label: "Checking your details", urdu: "آپ کی تفصیلات چیک کی جا رہی ہیں" },
    { label: `Reserving ${fmtPkr(Number(amount) || 0)} from your balance`, urdu: "رقم آپ کے بیلنس میں محفوظ کی جا رہی ہے" },
    {
      label: "Submitting for review",
      urdu: "آپ کی درخواست جمع کی جا رہی ہے",
    },
  ];

  return (
    <>
    <BottomSheet open={open} onClose={handleClose} title="Withdraw" cashierActions={<CashierActions history="withdrawals" onNavigate={handleClose} />}>
      <div className="space-y-4 px-4 pb-5 pt-2">

        {/* ── LOCKED (deposit threshold not met) ────────── */}
        {step === "form" && (
          <div className="border-b border-[#27364a] pb-2"><WalletBalanceLine fallback={balance} /></div>
        )}

        {step === "form" && !eligible && (
          <section className="space-y-4 rounded-lg border border-[#33465e] bg-[#162231] p-4">
            {totalDeposited === 0 ? (
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-400/10 text-blue-300"><ArrowDownToLine size={18} /></span>
                <div>
                  <h3 className="font-semibold text-white">Make a deposit to continue</h3>
                  <p className="mt-1 text-sm text-slate-300">Please make your first deposit to get started with withdrawals.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-400/10 text-amber-300"><Lock size={18} /></span>
                  <div>
                    <h3 className="font-semibold text-white">Withdrawal locked</h3>
                    <p className="mt-1 text-sm text-slate-300">Deposit {fmtPkr(remainingToUnlock)} more to unlock withdrawals.</p>
                    <p dir="rtl" lang="ur" className="mt-1 text-left text-xs text-slate-400">رقم نکلوانے کے لیے پہلے مطلوبہ رقم جمع کریں</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="flex justify-between gap-2 text-xs text-slate-300"><span>Deposited so far</span><span>{fmtPkr(totalDeposited)} / {fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)}</span></p>
                  <div role="progressbar" aria-label="Withdrawal eligibility" aria-valuemin={0} aria-valuemax={WITHDRAW_MIN_TOTAL_DEPOSIT} aria-valuenow={totalDeposited} className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-blue-400" style={{ width: (100 * totalDeposited / WITHDRAW_MIN_TOTAL_DEPOSIT) + "%" }} />
                  </div>
                </div>
              </>
            )}
            {onDeposit && (
              <button type="button" onClick={() => { playClick(); onDeposit(); }} className={primaryModalButtonCls}>Deposit now</button>
            )}
          </section>
        )}

        {step === "form" && eligible && (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-white">Withdrawal method</p>
                <p dir="rtl" lang="ur" className="text-[12px] font-semibold text-white/50">رقم وصول کرنے کا طریقہ</p>
              </div>
              {availableMethods === null ? (
                <div className="grid grid-cols-2 gap-2">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-full border border-white/[0.06] bg-white/[0.03]" />
                  ))}
                </div>
              ) : visibleMethods.length === 0 ? (
                <div className="rounded-[28px] border border-white/[0.07] py-6 text-center text-sm text-white/50"
                  style={{ background: "rgba(255,255,255,0.02)" }}>
                  No withdrawal methods are available right now.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {visibleMethods.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => { playClick(); setMethod(m.id); setDestination(""); }}
                      className={`flex min-h-12 items-center gap-2.5 rounded-lg border py-2 pl-3 pr-4 text-sm font-semibold transition-colors
                        ${method === m.id
                          ? "border-blue-500 text-bp-text shadow-[0_0_24px_rgba(34,117,236,0.3)]"
                          : "border-white/[0.07] text-white/55 hover:border-white/[0.14] hover:text-bp-text"
                        }`}
                      style={{ background: method === m.id ? "rgba(34,117,236,0.08)" : "rgba(255,255,255,0.02)" }}
                    >
                      <span
                        className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${method === m.id ? "border-blue-500" : "border-white/20"}`}
                        aria-hidden="true"
                      >
                        {method === m.id && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />}
                      </span>
                      <PaymentMethodLogo gateway={m.id} label={m.label} src={m.logo} size={26} />
                      <span className="min-w-0 truncate">{m.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Amount */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-white">Withdrawal amount</p>
                <p dir="rtl" lang="ur" className="text-[12px] font-semibold text-white/50">کتنی رقم نکلوانی ہے؟</p>
              </div>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`${fmtPkr(MIN_WITHDRAWAL)} – ${fmtPkr(MAX_WITHDRAWAL)}`}
                className={inputCls}
              />
              <div className="flex flex-wrap gap-2">
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => { playClick(); setAmount(String(Math.floor((balance * pct) / 100))); }}
                    className="rounded-full border border-white/[0.1] bg-white/[0.03] px-4 py-2 text-xs font-black text-bp-text transition-all hover:border-blue-500/50 hover:bg-blue-500/10 active:scale-95"
                  >
                    {pct === 100 ? "Max" : `${pct}%`}
                  </button>
                ))}
              </div>
              {Number(amount) > 0 && Number(amount) <= balance && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.025] px-3 py-2 text-[10px] text-white/35">
                  <span>Balance after: {(balance - Number(amount)).toLocaleString()}</span>
                  <span dir="rtl" lang="ur">باقی رقم</span>
                </div>
              )}
            </div>

            {/* Destination */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                  {selectedMethod.label} account / address
                </p>
                <p dir="rtl" lang="ur" className="text-[12px] font-semibold text-white/50">اکاؤنٹ نمبر یا ایڈریس</p>
              </div>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={selectedMethod.placeholder}
                className={`${inputCls} font-mono`}
              />
            </div>

            {/* Account holder — the payout is rejected if this doesn't match */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                  Account holder name
                  <span className="ml-1 text-white/25">(optional)</span>
                </p>
                <p dir="rtl" lang="ur" className="text-[12px] font-semibold text-white/50">اکاؤنٹ ہولڈر کا نام</p>
              </div>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="Name registered on the account"
                className={inputCls}
              />
              <div className="flex items-center gap-2 rounded-xl border border-amber-300/[0.08] bg-amber-300/[0.035] px-3 py-2.5 text-[10px] text-white/35">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-300/65" />
                <span>Must match your {selectedMethod.label} account · <span dir="rtl" lang="ur">نام اکاؤنٹ کے مطابق ہونا چاہیے</span></span>
              </div>
            </div>

            {error && (
              <div
                className="rounded-2xl border border-bp-lose/20 px-4 py-3 text-xs font-semibold text-bp-lose"
                style={{ background: "rgba(255,93,115,0.07)" }}
              >
                <p>{error}</p>
                <p dir="rtl" lang="ur" className="mt-1 text-right text-[11px] font-medium text-white/55">براہ کرم درج کی گئی معلومات دوبارہ چیک کریں۔</p>
              </div>
            )}

            <button
              disabled={!eligible || visibleMethods.length === 0}
              onClick={() => { playClick(); handleSubmit(); }}
              className={`${primaryModalButtonCls} flex items-center justify-between text-left`}
            >
              <span>
                <span className="block">Request withdrawal</span>
                <span dir="rtl" lang="ur" className="mt-0.5 block text-left text-[11px] font-semibold tracking-normal text-white/60">رقم نکلوانے کی درخواست دیں</span>
              </span>
              <ArrowUpRight className="h-5 w-5" />
            </button>
          </>
        )}

        {/* ── SUBMITTING (request in flight) ────────────── */}
        {step === "submitting" && (
          <div className="py-4 space-y-5" aria-live="polite">
            <div className="flex flex-col items-center text-center">
              <div className="relative h-[88px] w-[88px]">
                {/* A spinning arc around the method's own logo. */}
                <svg
                  viewBox="0 0 88 88"
                  className="absolute inset-0 h-full w-full animate-spin [animation-duration:1.4s]"
                  aria-hidden
                >
                  <circle cx="44" cy="44" r="40" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="4" />
                  <circle
                    cx="44" cy="44" r="40" fill="none" stroke="#398af9" strokeWidth="4"
                    strokeLinecap="round" strokeDasharray="70 182"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <PaymentMethodLogo
                    gateway={selectedMethod.id}
                    label={selectedMethod.label}
                    src={selectedMethod.logo}
                    size={44}
                  />
                </div>
              </div>

              <p className="mt-4 text-base font-black text-bp-text">
                {submitStage >= submitStages.length ? "Request received" : "Processing your withdrawal"}
              </p>
              <p dir="rtl" lang="ur" className="mt-1 text-[13px] font-semibold text-white/55">
                {submitStage >= submitStages.length ? "آپ کی درخواست موصول ہو گئی ہے" : "آپ کی رقم نکلوانے کی درخواست پر کام جاری ہے"}
              </p>
              <p className="mt-1 font-mono text-2xl font-black text-blue-500">
                {fmtPkr(Number(amount) || 0)}
              </p>
              <p className="mt-1 max-w-full truncate text-xs text-white/40">
                to {selectedMethod.label} · <span className="font-mono">{maskPaymentDestination(destination)}</span>
              </p>
            </div>

            <ol
              className="space-y-3 rounded-[28px] border border-white/[0.07] p-5"
              style={{ background: "rgba(255,255,255,0.02)" }}
            >
              {submitStages.map((stage, i) => (
                <SubmitStage
                  key={i}
                  label={stage.label}
                  urdu={stage.urdu}
                  state={i < submitStage ? "done" : i === submitStage ? "active" : "todo"}
                />
              ))}
            </ol>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-white/35">
              <ShieldCheck className="h-3.5 w-3.5 text-bp-win/70" />
              Secured — this only takes a moment · محفوظ کارروائی
            </p>
          </div>
        )}

      </div>
    </BottomSheet>
    <dialog
      ref={reminderRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="withdraw-first-deposit-title"
      aria-describedby="withdraw-first-deposit-description"
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-y-auto border-0 bg-transparent p-4 text-white backdrop:bg-[#04070d80] backdrop:backdrop-blur-[5px]"
      onCancel={(event) => {
        event.preventDefault();
        setFirstDepositReminderDismissed(true);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) setFirstDepositReminderDismissed(true);
      }}
    >
      <div className="grid min-h-full content-center justify-items-center">
        <div className="grid w-full max-w-[330px] justify-items-center gap-3 text-center">
          <div className="w-full rounded-xl border border-[#314256] bg-[#151d2a] p-4 shadow-[0_18px_48px_rgba(0,0,0,.5)]">
            <h2 id="withdraw-first-deposit-title" className="text-lg font-semibold text-white">Reminder</h2>
            <p id="withdraw-first-deposit-description" className="mt-4 text-sm text-slate-200">
              Make your first deposit to get started with withdrawals.
            </p>
            {/* <p className="mt-2 text-xs text-slate-400">
              Withdrawals unlock after {fmtPkr(WITHDRAW_MIN_TOTAL_DEPOSIT)} in total deposits.
            </p> */}
            {onDeposit && (
              <button
                type="button"
                ref={reminderDepositRef}
                className="x111-primary relative mt-5 min-h-11 w-full rounded-lg text-sm font-semibold"
                onClick={() => {
                  setFirstDepositReminderDismissed(true);
                  onDeposit();
                }}
              >
                Deposit
                <DepositBonusBadge className="absolute -right-1 -top-2" />
              </button>
            )}
          </div>
          <button
            type="button"
            className="grid size-11 place-items-center rounded-full border-2 border-white text-white transition-colors hover:bg-white/15"
            aria-label="Dismiss withdrawal reminder"
            onClick={() => setFirstDepositReminderDismissed(true)}
          >
            <X size={21} strokeWidth={2.3} aria-hidden />
          </button>
        </div>
      </div>
    </dialog>
    </>
  );
}

function SubmitStage({ label, urdu, state }: { label: string; urdu: string; state: "done" | "active" | "todo" }) {
  return (
    <li className="flex items-center gap-3">
      {state === "done" ? (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bp-win/15 text-bp-win animate-in zoom-in-50 duration-200">
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      ) : state === "active" ? (
        <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-blue-500/20 border-t-blue-500" />
      ) : (
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.1]">
          <span className="h-1.5 w-1.5 rounded-full bg-white/15" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span
          className={`block text-sm transition-colors ${
          state === "active" ? "font-semibold text-bp-text" : state === "done" ? "text-white/60" : "text-white/30"
          }`}
        >
          {label}
        </span>
        <span
          dir="rtl"
          lang="ur"
          className={`mt-0.5 block text-right text-[11px] transition-colors ${state === "active" ? "font-semibold text-white/65" : state === "done" ? "text-white/40" : "text-white/20"}`}
        >
          {urdu}
        </span>
      </span>
    </li>
  );
}
