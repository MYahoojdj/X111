"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAuthModal } from "@/components/auth/auth-modal-provider";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";
import { useFinanceDrawer } from "@/components/protected/finance-drawer-provider";
import type { DailyRewardStatus } from "@/lib/daily-reward";
import { fmtPkr } from "@/lib/finance-limits";
import styles from "./daily-reward.module.css";

export function DailyReward() {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={styles.offer}>
        <Image src="/reward/image_2.png" alt="" width={34} height={45} unoptimized className="shrink-0 drop-shadow-[0_0_12px_#ffb84980]" />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-amber-50">Daily Reward</span>
          <span className="block text-xs text-amber-100/75">Claim once per day</span>
        </span>
        <span className="rounded-full bg-[#ffc354] px-3 py-2 text-xs font-bold text-[#382000]">View reward</span>
      </button>
      {open && <DailyRewardDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

function DailyRewardDialog({ onClose }: { onClose: () => void }) {
  const { isLoggedIn, openFinance, refresh } = useFinanceDrawer();
  const { openAuth } = useAuthModal();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const claimButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const reminderButton = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<DailyRewardStatus | null>(null);
  const [reminder, setReminder] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextReset = status?.nextResetAt;
  const claimedAmount = status?.claimedAmount ?? null;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    closeButton.current?.focus();
    return () => dialog?.close();
  }, []);

  const loadStatus = useCallback(async (signal?: AbortSignal) => {
    setError(null);
    try {
      const response = await fetch("/api/daily-reward", { cache: "no-store", signal });
      if (!response.ok) throw new Error("Status request failed.");
      setStatus(await response.json() as DailyRewardStatus);
    } catch {
      if (!signal?.aborted) setError("Unable to load today’s reward. Please try again.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (!nextReset) {
      void loadStatus(controller.signal);
      return () => controller.abort();
    }
    const remaining = Math.max(1000, Date.parse(nextReset) - Date.now());
    const timeout = setTimeout(() => void loadStatus(controller.signal), remaining);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [loadStatus, nextReset]);

  useEffect(() => {
    if (reminder) reminderButton.current?.focus();
  }, [reminder]);

  function dismissReminder() {
    setReminder(false);
    requestAnimationFrame(() => claimButton.current?.focus());
  }

  function closeDialog() {
    dialogRef.current?.close();
    onClose();
  }

  function promptLogin() {
    closeDialog();
    openAuth("login", { next: window.location.pathname });
  }

  async function claim() {
    if (!isLoggedIn) return promptLogin();
    if (!status || pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/daily-reward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day: status.day }),
      });
      const result = await response.json();
      if (response.ok) {
        setStatus(result as DailyRewardStatus);
        refresh();
        if (dialogRef.current?.open) closeButton.current?.focus();
      } else if (response.status === 401) {
        if (dialogRef.current?.open) promptLogin();
      } else if (response.status === 403 && result.code === "deposit_required") {
        setReminder(true);
      } else if (response.status === 409 && result.code === "day_changed") {
        setStatus(null);
      } else {
        setError(result.error ?? "Unable to claim today’s reward. Please try again.");
      }
    } catch {
      setError("Unable to claim today’s reward. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (reminder) dismissReminder();
        else closeDialog();
      }}
      onClick={(event) => { if (event.target === event.currentTarget && !reminder) closeDialog(); }}
    >
      <div className={styles.reward} inert={reminder}>
        <div className={styles.stage}>
          <div className={styles.rays} aria-hidden="true" />
          <div className={styles.confetti} aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
          <Image src="/reward/image_1.png" alt="" width={443} height={261} unoptimized className={styles.pillow} />
          <Image src="/reward/image_5.png" alt="" width={41} height={67} unoptimized className={styles.tasselLeft} />
          <Image src="/reward/image_3.png" alt="" width={40} height={58} unoptimized className={styles.tasselRight} />
          <Image src="/reward/image_4.png" alt="" width={58} height={84} unoptimized className={styles.tasselCenter} />
          <Image src="/reward/image_2.png" alt="" width={358} height={477} unoptimized className={styles.egg} />
          <div className={styles.eggText}>
            <h2 id={reminder ? undefined : titleId}>{claimedAmount === null ? "Daily Reward" : "Reward claimed"}</h2>
            {status && <p className={styles.amount} role="status">PKR {fmtPkr(claimedAmount ?? status.amount)}</p>}
            {claimedAmount !== null && <p className={styles.credited}>Added to your wallet</p>}
            {nextReset && <Countdown endsAt={nextReset} />}
            {!status && !error && <p role="status" className={styles.credited}>Loading reward…</p>}
          </div>
          <button
            type="button"
            ref={claimButton}
            className={styles.claim}
            disabled={pending || (!status && !error)}
            onClick={claimedAmount !== null ? closeDialog : status ? claim : () => void loadStatus()}
          >
            {pending ? "Claiming…" : claimedAmount !== null ? "Done" : !status && error ? "Try again" : "Claim"}
          </button>
        </div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button type="button" ref={closeButton} className={styles.close} aria-label="Close daily reward" onClick={closeDialog}><X size={20} /></button>
      </div>

      {reminder && (
        <div className={styles.reminderBackdrop}>
          <div className={styles.reminder}>
            <div className={styles.reminderCard}>
              <h2 id={titleId} className="text-lg font-semibold text-white">Reminder</h2>
              <p className="mt-4 text-sm text-slate-200">Make your first deposit to claim the Daily Reward.</p>
              <button
                type="button"
                ref={reminderButton}
                className="x111-primary relative mt-7 min-h-11 w-full rounded-lg text-sm font-semibold"
                onClick={() => { closeDialog(); openFinance("deposit"); }}
              >
                Deposit
                <DepositBonusBadge className="absolute -right-1 -top-2" />
              </button>
            </div>
            <button type="button" className={styles.close} aria-label="Dismiss reminder" onClick={dismissReminder}><X size={20} /></button>
          </div>
        </div>
      )}
    </dialog>
  );
}

function Countdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000));
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
  return <p className={styles.countdown}>Resets in <span role="timer">{time}</span></p>;
}
