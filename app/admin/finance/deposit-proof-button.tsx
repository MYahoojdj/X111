"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CRYPTO_NETWORKS, getCryptoQuote, normalizeCryptoHash, type CryptoQuote } from "@/lib/crypto-deposits";
import { isLocalPaymentGateway } from "@/lib/manual-payments";
import { Check, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import {
  adminCancelDeposit,
  adminForceCompleteDeposit,
  adminSetDepositPaymentClass,
  type DepositPaymentClass,
} from "@/lib/actions/admin";

export type ReviewDeposit = {
  id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  amount: string;
  currency: string;
  status: string;
  created_at: Date;
  gateway: string | null;
  proof_url: string | null;
  metadata: unknown;
};

type ReviewAction = "approve" | "reject";
type ReviewContextValue = {
  openProof: (id: string) => void;
  confirmAction: (id: string, action: ReviewAction) => void;
};

const ReviewContext = createContext<ReviewContextValue | null>(null);

function senderRefOf(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const ref = (metadata as Record<string, unknown>).sender_ref;
  return typeof ref === "string" && ref.trim() ? ref.trim() : null;
}

function displayName(deposit: ReviewDeposit) {
  return deposit.display_name || deposit.username || deposit.user_id.slice(0, 8);
}

function actionError(error: unknown) {
  return error instanceof Error ? error.message : "The action could not be completed.";
}

export function DepositReviewProvider({ deposits, children }: { deposits: ReviewDeposit[]; children: ReactNode }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ id: string; action: ReviewAction } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [verifiedReference, setVerifiedReference] = useState("");
  const [transferTime, setTransferTime] = useState("");
  const [transferChecked, setTransferChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedIndex = selectedId ? deposits.findIndex((deposit) => deposit.id === selectedId) : -1;
  const selected = selectedIndex >= 0 ? deposits[selectedIndex] : null;
  const reviewing = confirmation && deposits.find((deposit) => deposit.id === confirmation.id);
  const reviewQuote = getCryptoQuote(reviewing?.metadata);
  const selectedQuote = getCryptoQuote(selected?.metadata);
  const verifyReference = confirmation?.action === "approve" && (isLocalPaymentGateway(reviewing?.gateway) || Boolean(reviewQuote));
  const receiving = (selected?.metadata as { receiving_account?: { title?: string; number?: string; till_id?: string } } | null)?.receiving_account;

  const closeViewer = useCallback(() => {
    if (!processing && !confirmation) setSelectedId(null);
  }, [confirmation, processing]);

  const closeConfirmation = useCallback(() => {
    if (!processing) {
      setConfirmation(null);
      setError(null);
    }
  }, [processing]);

  const move = useCallback((direction: -1 | 1) => {
    if (deposits.length < 2 || selectedIndex < 0) return;
    const next = (selectedIndex + direction + deposits.length) % deposits.length;
    setSelectedId(deposits[next].id);
  }, [deposits, selectedIndex]);

  useEffect(() => {
    if (!selectedId && !confirmation) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (confirmation) closeConfirmation();
        else closeViewer();
      } else if (!confirmation && event.key === "ArrowLeft") move(-1);
      else if (!confirmation && event.key === "ArrowRight") move(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeConfirmation, closeViewer, confirmation, move, selectedId]);

  useEffect(() => {
    if (!selectedId && !confirmation) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [confirmation, selectedId]);

  const value = useMemo<ReviewContextValue>(() => ({
    openProof: setSelectedId,
    confirmAction: (id, action) => {
      setError(null);
      setVerifiedReference("");
      setTransferTime("");
      setTransferChecked(false);
      setConfirmation({ id, action });
    },
  }), []);

  const submit = async () => {
    if (!confirmation) return;
    setProcessing(true);
    setError(null);
    try {
      if (confirmation.action === "approve") {
        await adminForceCompleteDeposit(confirmation.id, verifiedReference, transferTime ? new Date(transferTime).toISOString() : undefined);
      }
      else await adminCancelDeposit(confirmation.id);
      setConfirmation(null);
      setSelectedId(null);
      router.refresh();
    } catch (caught) {
      setError(actionError(caught));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ReviewContext.Provider value={value}>
      {children}
      {selected && createPortal(
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#05030b]/92 p-3 backdrop-blur-xl sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) closeViewer(); }}>
          <section role="dialog" aria-modal="true" aria-label="Payment proof" className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-violet-300/15 bg-[linear-gradient(155deg,rgba(22,16,40,0.99),rgba(8,7,15,0.99)_64%)] shadow-[0_32px_100px_rgba(0,0,0,0.85)] sm:max-h-[calc(100dvh-3rem)]">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-base font-bold sm:text-lg">{displayName(selected)}</h2>
                  <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-semibold uppercase text-white/65">{selected.status}</span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {selected.username ? `@${selected.username}` : "No username"}
                  <span className="px-1.5">·</span>
                  {Number(selected.amount).toLocaleString("en-PK", { maximumFractionDigits: 2 })} {selected.currency}
                  {!selectedQuote && senderRefOf(selected.metadata) && <span> · TID {senderRefOf(selected.metadata)}</span>}
                </p>
                {receiving && <p className="mt-1 text-xs text-muted-foreground">Receiving account {[receiving.title, receiving.number, receiving.till_id && "Till " + receiving.till_id].filter(Boolean).join(" · ")}</p>}
              </div>
              <div className="flex items-center gap-2">
                {selected.status === "pending" && (
                  <>
                    <button type="button" onClick={() => value.confirmAction(selected.id, "approve")} className="h-9 rounded-xl bg-emerald-500/20 px-3 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/30">Approve</button>
                    <button type="button" onClick={() => value.confirmAction(selected.id, "reject")} className="h-9 rounded-xl bg-rose-500/20 px-3 text-xs font-bold text-rose-300 transition hover:bg-rose-500/30">Reject</button>
                  </>
                )}
                <button type="button" onClick={closeViewer} aria-label="Close proof viewer" className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.05] text-white/70 hover:bg-white/[0.1] hover:text-white"><X className="h-4 w-4" /></button>
              </div>
            </header>

            <div className="relative min-h-0 flex-1 overflow-auto p-3 sm:p-5">
              {selectedQuote ? <CryptoEvidence deposit={selected} quote={selectedQuote} /> : selected.proof_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={selected.proof_url} alt={`Payment proof from ${displayName(selected)}`} className="mx-auto max-h-[calc(100dvh-11rem)] max-w-full rounded-2xl border border-white/[0.08] object-contain" />
              ) : (
                <div className="grid min-h-72 place-items-center rounded-2xl border border-dashed border-white/10 bg-white/[0.025] text-sm text-muted-foreground">No screenshot was attached to this deposit.</div>
              )}
            </div>

            <footer className="flex shrink-0 items-center justify-between border-t border-white/[0.07] px-4 py-3 sm:px-6">
              <button type="button" onClick={() => move(-1)} disabled={deposits.length < 2} className="flex h-9 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs text-white/75 hover:bg-white/[0.06] disabled:opacity-35"><ChevronLeft className="h-4 w-4" /> Previous</button>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">{selectedIndex + 1} of {deposits.length}</span>
              <button type="button" onClick={() => move(1)} disabled={deposits.length < 2} className="flex h-9 items-center gap-1 rounded-xl border border-white/10 px-3 text-xs text-white/75 hover:bg-white/[0.06] disabled:opacity-35">Next <ChevronRight className="h-4 w-4" /></button>
            </footer>
          </section>
        </div>,
        document.body
      )}

      {confirmation && createPortal(
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#05030b]/80 p-4 backdrop-blur-md" onMouseDown={(event) => { if (event.target === event.currentTarget) closeConfirmation(); }}>
          <section role="alertdialog" aria-modal="true" aria-label={`${confirmation.action} deposit`} className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[26px] border border-violet-300/15 bg-[linear-gradient(155deg,#181127,#090810)] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.85)]">
            <div className={`mb-4 grid h-11 w-11 place-items-center rounded-2xl ${confirmation.action === "approve" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>{confirmation.action === "approve" ? <Check className="h-5 w-5" /> : <X className="h-5 w-5" />}</div>
            <h2 className="text-xl font-bold">{confirmation.action === "approve" ? "Approve this deposit?" : "Reject this deposit?"}</h2>
            <p className="mt-2 text-sm leading-6 text-white/60">{confirmation.action === "approve" ? "The payment will be confirmed as Actual and the player wallet will be credited immediately." : "The payment will be rejected and the player wallet will not be credited."}</p>
            {verifyReference && (
              <div className="mt-4 space-y-1.5">
                <label htmlFor="verified-deposit-reference" className="block text-sm font-semibold">{reviewQuote ? "Verified transaction hash" : "Reference on merchant statement"}</label>
                {reviewQuote && reviewing ? <CryptoEvidence deposit={reviewing} quote={reviewQuote} /> : senderRefOf(reviewing?.metadata) && <p className="text-xs text-white/60">Player reference {senderRefOf(reviewing?.metadata)}</p>}
                <input id="verified-deposit-reference" value={verifiedReference} onChange={(event) => setVerifiedReference(event.target.value)}
                  autoComplete="off" maxLength={100} className="w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-sm" />
                {reviewQuote && <>
                  <label className="block text-xs">Confirmed transfer time (local)
                    <input type="datetime-local" step="1" value={transferTime} onChange={(event) => setTransferTime(event.target.value)} className="block w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2" />
                  </label>
                  <label className="flex gap-2 text-xs">
                    <input type="checkbox" checked={transferChecked} onChange={(event) => setTransferChecked(event.target.checked)} />
                    I verified the confirmed USDT transfer, recipient and exact amount on-chain.
                  </label>
                </>}
              </div>
            )}
            {error && <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={closeConfirmation} disabled={processing} className="h-11 rounded-xl border border-white/10 px-4 text-sm font-semibold text-white/65 hover:bg-white/[0.06] disabled:opacity-45">Keep pending</button>
              <button type="button" onClick={submit} disabled={processing || (verifyReference && !verifiedReference.trim()) ||
                  (confirmation.action === "approve" && !!reviewQuote && (!transferTime || !transferChecked))} className={`flex h-11 min-w-28 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white disabled:opacity-60 ${confirmation.action === "approve" ? "bg-emerald-600 hover:bg-emerald-500" : "bg-rose-600 hover:bg-rose-500"}`}>
                {processing && <Loader2 className="h-4 w-4 animate-spin" />}
                {processing ? "Processing" : confirmation.action === "approve" ? "Confirm approval" : "Confirm rejection"}
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}
    </ReviewContext.Provider>
  );
}

function useReview() {
  const context = useContext(ReviewContext);
  if (!context) throw new Error("Deposit review controls must be inside DepositReviewProvider");
  return context;
}

function CryptoEvidence({ deposit, quote }: { deposit: ReviewDeposit; quote: CryptoQuote }) {
  const hash = normalizeCryptoHash(senderRefOf(deposit.metadata));
  const explorer = quote.network === "TRC20" ? "https://tronscan.org/#/transaction/" + hash : "https://etherscan.io/tx/0x" + hash;
  return (
    <div className="space-y-1 break-all rounded-lg border border-white/10 p-2 text-xs">
      <p>{quote.amount} USDT · {CRYPTO_NETWORKS[quote.network].label}</p>
      <p>Receiving address {quote.address}</p>
      <p>USDT contract {CRYPTO_NETWORKS[quote.network].contract}</p>
      <p>Quote window {new Date(deposit.created_at).toLocaleString()} through {new Date(quote.expiresAt).toLocaleString()}</p>
      {hash && <a href={explorer} target="_blank" rel="noreferrer" className="text-blue-300 underline">{hash}</a>}
    </div>
  );
}

export function DepositProofButton({ deposit }: { deposit: ReviewDeposit }) {
  const { openProof } = useReview();
  return (
    <button type="button" onClick={() => openProof(deposit.id)} aria-label={`View payment proof from ${displayName(deposit)}`} className="group relative h-11 w-14 overflow-hidden rounded-lg border border-white/10 bg-white/[0.04] transition hover:border-violet-300/40 hover:ring-2 hover:ring-violet-400/20">
      {deposit.proof_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={deposit.proof_url} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
      ) : (
        <span className="grid h-full place-items-center px-1 text-[9px] leading-tight text-muted-foreground">{getCryptoQuote(deposit.metadata) ? "Transfer" : "No image"}</span>
      )}
    </button>
  );
}

export function DepositActionButtons({ depositId }: { depositId: string }) {
  const { confirmAction } = useReview();
  return (
    <>
      <button type="button" onClick={() => confirmAction(depositId, "approve")} className="h-7 whitespace-nowrap rounded-lg bg-green-500/15 px-2.5 text-xs text-green-400 transition-colors hover:bg-green-500/25">Approve</button>
      <button type="button" onClick={() => confirmAction(depositId, "reject")} className="h-7 whitespace-nowrap rounded-lg bg-red-500/15 px-2.5 text-xs text-red-400 transition-colors hover:bg-red-500/25">Reject</button>
    </>
  );
}

export function DepositClassToggle({ depositId, value }: { depositId: string; value: DepositPaymentClass }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = value === "actual" ? "promotion" : "actual";

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={value === "promotion"}
        aria-label={`Change classification to ${next === "promotion" ? "Promotion / fake" : "Actual"}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await adminSetDepositPaymentClass(depositId, next);
            router.refresh();
          } catch (caught) {
            setError(actionError(caught));
          } finally {
            setBusy(false);
          }
        }}
        className={`relative h-7 w-[76px] rounded-full border p-0.5 text-[9px] font-bold transition disabled:opacity-60 ${value === "promotion" ? "border-amber-400/30 bg-amber-500/15 text-amber-300" : "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"}`}
      >
        <span className={`absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-current opacity-80 transition-all ${value === "promotion" ? "left-[52px]" : "left-1"}`} />
        <span className={value === "promotion" ? "pr-5" : "pl-5"}>{busy ? "…" : value === "promotion" ? "Promo" : "Actual"}</span>
      </button>
      {error && <span className="max-w-40 text-right text-[9px] leading-tight text-rose-300">{error}</span>}
    </div>
  );
}
