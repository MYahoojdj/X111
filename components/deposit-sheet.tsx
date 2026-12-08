"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CashierActions } from "@/components/protected/cashier-actions";
import { WalletBalanceLine } from "@/components/protected/wallet-balance-line";
import { PaymentMethodLogo, paymentMethodLabel } from "@/components/payment-method-logo";
import { DepositBonusBadge } from "@/components/deposit-bonus-badge";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, BadgeCheck, CheckCircle, XCircle, Copy, Check, CircleDollarSign, Clock, ImagePlus, Info, QrCode, RotateCcw, Smartphone } from "lucide-react";
import { playClick } from "@/lib/sound";
import { compressImage } from "@/lib/image";
import { calculateDepositBonus, DEPOSIT_BONUS_PERCENT, MIN_DEPOSIT, MAX_DEPOSIT, fmtPkr, fmtWalletCredit } from "@/lib/finance-limits";

import type { DepositMethod } from "@/lib/actions/payment-accounts";
import {
  CRYPTO_NETWORKS, MAX_CRYPTO_DEPOSIT, MIN_CRYPTO_DEPOSIT, cryptoDepositPkr, getCryptoDepositLimits, isCryptoNetwork,
  isCryptoRate, normalizeCryptoHash, type CryptoCheckout, type CryptoDepositCurrency, type CryptoDepositMethod,
  type CryptoNetwork,
} from "@/lib/crypto-deposits";

const WALLET_PRESETS = [1000, 2000, 3000, 5000, 7500, 10000, 15000, 20000];
const USDT_PRESETS = [5, 10, 15, 20, 30, 40, 50, 60, 75, 100, 200, 500];

type Step = "method" | "checkout" | "waiting" | "done" | "failed";

interface DepositSheetProps {
  open: boolean;
  onClose: () => void;
  includePaddingBottom?: boolean;
  cashier?: boolean;
}

const inputCls = "w-full rounded-md border border-[#34465d] bg-[#162231] px-4 py-3 text-sm text-bp-text placeholder:text-slate-400 focus:border-blue-400 focus:outline-none";
const methodButtonCls = "min-h-11 min-w-0 rounded-md border border-[#304158] bg-[#172332] px-2 text-sm font-semibold text-slate-200 hover:border-sky-400/70 aria-pressed:border-sky-400 aria-pressed:bg-[#112b46] aria-pressed:text-sky-300 disabled:opacity-60";
const primaryModalButtonCls = "x111-primary min-h-11 w-full rounded-lg px-4 text-sm font-semibold disabled:pointer-events-none disabled:border-[#43566f] disabled:bg-[#35465d] disabled:text-slate-300";
const secondaryModalButtonCls = "min-h-12 w-full rounded-2xl border border-white/[0.1] bg-white/[0.045] px-5 text-sm font-bold text-white/70 transition-all hover:border-blue-300/25 hover:bg-blue-400/[0.09] hover:text-white active:scale-[0.975]";

export function DepositSheet({ includePaddingBottom = true, cashier = false, open, onClose }: DepositSheetProps) {
  const router = useRouter();
  const fieldId = useId();
  const [methods, setMethods] = useState<DepositMethod[] | null>(null);
  const [tab, setTab] = useState<"online" | "crypto">("online");
  const [cryptoMethods, setCryptoMethods] = useState<CryptoDepositMethod[]>([]);
  const [network, setNetwork] = useState<CryptoNetwork | null>(null);
  const [checkouts, setCheckouts] = useState<CryptoCheckout[]>([]);
  const [quote, setQuote] = useState<CryptoCheckout | null>(null);
  const [quoteExpired, setQuoteExpired] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<"transfer" | "scan">("transfer");
  const [amount, setAmount] = useState("");
  const [cryptoCurrency, setCryptoCurrency] = useState<CryptoDepositCurrency>("USDT");
  const [receipt, setReceipt] = useState<{ id: string; principal: number; bonus: number } | null>(null);
  const [step, setStep] = useState<Step>("method");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [proof, setProof] = useState("");
  const [transactionHash, setTransactionHash] = useState("");
  const [proofLoading, setProofLoading] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const requestRef = useRef(0);

  const finalAmount = Number(amount);
  const isCrypto = tab === "crypto";
  const rate = cryptoMethods.find((method) => method.network === network)?.rate;
  const currency = isCrypto ? cryptoCurrency : "PKR";
  const cryptoLimits = rate ? getCryptoDepositLimits(rate) : null;
  const minimum = isCrypto ? (currency === "USDT" ? MIN_CRYPTO_DEPOSIT : cryptoLimits?.minPkr ?? 0) : MIN_DEPOSIT;
  const maximum = currency === "USDT" ? cryptoLimits?.maxUsdt ?? 0 : isCrypto ? MAX_CRYPTO_DEPOSIT : MAX_DEPOSIT;
  const principal = quote ? Number(quote.pkr) : rate && isCrypto ? cryptoDepositPkr(finalAmount, currency, rate) : finalAmount;
  const bonus = quote ? quote.bonus : calculateDepositBonus(principal);
  const validAmount = Number.isFinite(finalAmount) && finalAmount > 0 && Number(finalAmount.toFixed(2)) === finalAmount &&
    finalAmount >= minimum && finalAmount <= maximum;

  const localOptions = (methods ?? []).flatMap((method) => [
    ...(method.account_number || method.till_id ? [{ method, mode: "transfer" as const }] : []),
    ...(method.qr_image ? [{ method, mode: "scan" as const }] : []),
  ]).sort((a, b) => b.method.gateway.localeCompare(a.method.gateway) || Number(a.mode === "scan") - Number(b.mode === "scan"));
  const selectedOption = localOptions.find((option) => option.method.id === accountId && option.mode === paymentMode) ?? localOptions[0];
  const selectedAccount = selectedOption?.method;
  const { account_title: accountTitle, account_number: accountNumber, till_id: tillId, qr_image: qrImage, instructions } = selectedAccount ?? {};
  const gateway = selectedAccount?.gateway;
  const gatewayLabel = paymentMethodLabel(gateway);

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  };

  useEffect(() => () => stopPolling(), []);

  // Load the receiving accounts when the sheet opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const [res, openQuotes] = await Promise.all([
          fetch("/api/deposits/methods", { cache: "no-store" }),
          fetch("/api/deposits/crypto", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).catch(() => null),
        ]);
        if (!res.ok) throw new Error("Unable to load deposit methods.");
        const data = await res.json();
        if (cancelled) return;
        const accounts: DepositMethod[] = Array.isArray(data.accounts) ? data.accounts : [];
        setMethods(accounts);
        const enabled = Array.isArray(data.cryptoMethods)
          ? (data.cryptoMethods as CryptoDepositMethod[]).filter((item) => isCryptoNetwork(item.network) && isCryptoRate(item.rate))
          : [];
        const requests: CryptoCheckout[] = Array.isArray(openQuotes?.checkouts) ? openQuotes.checkouts : [];
        setCryptoMethods(enabled);
        setNetwork(enabled[0]?.network ?? null);
        setCheckouts(requests);
        setTab(!accounts.length && (enabled.length || requests.length) ? "crypto" : "online");
      } catch {
        if (!cancelled) { setMethods([]); setError("Unable to load deposit methods. Reopen the deposit form to try again."); }
      }
    })();
    return () => { cancelled = true; };
  }, [open]);

  const startPolling = (id: string, request: number) => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/deposits/status/${id}`);
        const data = await res.json();
        if (requestRef.current !== request) return;
        if (data.status === "confirmed") {
          stopPolling();
          setReceipt({ id, principal: Number(data.amount), bonus: Number(data.bonus ?? 0) });
          setStep("done");
          router.refresh();
        }
        if (data.status === "failed" || data.status === "cancelled") { stopPolling(); setStep("failed"); }
      } catch { /* ignore transient errors */ }
    }, 3000);
  };

  const reset = () => {
    requestRef.current += 1;
    stopPolling();
    setTab(!methods?.length && (cryptoMethods.length || checkouts.length) ? "crypto" : "online");
    setAmount(""); setCryptoCurrency("USDT"); setReceipt(null);
    setStep("method"); setError(null); setTransactionHash("");
    setProof(""); setProofLoading(false); setCopied(null); setLoading(false);
    setAccountId(null); setPaymentMode("transfer");
    setQuote(null);
  };

  const handleClose = () => { reset(); onClose(); };

  useEffect(() => {
    if (!quote || quoteExpired) return;
    const timer = setTimeout(() => setQuoteExpired(true), Math.max(0, Date.parse(quote.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [quote, quoteExpired]);

  const openQuote = (checkout: CryptoCheckout) => {
    setQuote(checkout);
    setQuoteExpired(Date.parse(checkout.expiresAt) <= Date.now());
    setTransactionHash("");
    setCopied(null);
    setError(null);
    setStep("checkout");
  };

  const handleCryptoQuote = async () => {
    setError(null);
    if (!network || loading || !validAmount) return;
    const request = ++requestRef.current;
    setLoading(true);
    try {
      const res = await fetch("/api/deposits/crypto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "quote", network, amount: finalAmount, currency }),
      });
      const data = await res.json();
      if (requestRef.current !== request) return;
      if (!res.ok) throw new Error(data.error ?? "Unable to prepare payment.");
      const checkout = data.quote as CryptoCheckout;
      setCheckouts((current) => [checkout, ...current.filter((item) => item.id !== checkout.id)].slice(0, 10));
      openQuote(checkout);
    } catch (caught) {
      if (requestRef.current === request) setError(caught instanceof Error ? caught.message : "Unable to prepare payment.");
    } finally {
      if (requestRef.current === request) setLoading(false);
    }
  };

  const handleProofPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file || loading || proofLoading) return;
    const request = requestRef.current;
    setProofLoading(true); setError(null);
    try {
      const image = await compressImage(file, { maxDim: 1280, quality: 0.6 });
      if (requestRef.current === request) setProof(image);
    } catch {
      if (requestRef.current === request) setError("Could not process the screenshot. Try another image.");
    } finally {
      if (requestRef.current === request) setProofLoading(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch { /* clipboard unavailable */ }
  };

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleManualSubmit = async () => {
    if (loading) return;
    if (isCrypto) {
      if (!quote || !normalizeCryptoHash(transactionHash)) { setError("Enter the transfer’s transaction hash."); return; }
    } else {
      if (!selectedAccount || proofLoading || !validAmount) return;
      if (!proof) { setError("Please attach your payment screenshot."); return; }
    }

    const request = ++requestRef.current;
    setLoading(true); setError(null);
    try {
      const res = await fetch(isCrypto ? "/api/deposits/crypto" : "/api/deposits/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isCrypto ? { action: "submit", id: quote?.id, hash: transactionHash } :
          { gateway, accountId: selectedAccount?.id, amount: finalAmount, proof }),
      });
      const data = await res.json();
      if (requestRef.current !== request) return;
      if (!res.ok) throw new Error(data.error ?? "Failed");

      if (quote) setCheckouts((current) => current.filter((item) => item.id !== quote.id));
      setReceipt({ id: data.depositId, principal, bonus });
      setStep("waiting");
      startPolling(data.depositId, request);
    } catch (e: unknown) {
      if (requestRef.current === request) setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      if (requestRef.current === request) setLoading(false);
    }
  };

  const showingForm = step === "method";
  const showingCheckout = step === "checkout";
  const backToMethods = () => {
    setStep("method");
    setQuote(null);
    setCopied(null);
    setError(null);
  };
  const amountReady = validAmount && (isCrypto ? Boolean(rate) : Boolean(selectedAccount));
  const canSubmit = isCrypto ? Boolean(quote && normalizeCryptoHash(transactionHash)) : amountReady && Boolean(proof) && !proofLoading;
  const checkoutBusy = loading || proofLoading;
  const primaryAction = (showingForm || showingCheckout) && (
    <button
      type="button"
      disabled={loading || (showingForm ? !amountReady : !canSubmit)}
      onClick={() => {
        playClick();
        if (showingCheckout) return handleManualSubmit();
        if (isCrypto) return handleCryptoQuote();
        setError(null);
        setStep("checkout");
      }}
      className={primaryModalButtonCls}
    >
      {loading ? (showingForm ? "Preparing payment…" : "Submitting…") : showingForm ? "Deposit Now" : "Submit for review"}
    </button>
  );
  const footerAction = showingCheckout ? (
    <div className="space-y-2">
      <div className="grid grid-cols-[1fr_1.2fr] gap-2">
        <button type="button" disabled={checkoutBusy} onClick={backToMethods}
          className="min-h-11 rounded-lg border border-sky-400/50 px-2 text-sm font-semibold text-sky-200 hover:bg-sky-400/10 disabled:opacity-50">
          Change amount
        </button>
        {primaryAction}
      </div>
      <Link href="/protected/support" onClick={handleClose} className="block w-fit mx-auto rounded px-2 py-1 text-xs font-medium text-sky-300 hover:underline">
        Payment support
      </Link>
    </div>
  ) : primaryAction;

  const presets = (currency === "USDT" ? USDT_PRESETS : isCrypto ? [minimum, ...WALLET_PRESETS] : WALLET_PRESETS)
    .filter((preset, index, all) => preset >= minimum && preset <= maximum && all.indexOf(preset) === index)
    .slice(0, 8);
  const amountError = amount && !validAmount
    ? `Enter an amount from ${fmtPkr(minimum)} to ${fmtPkr(maximum)}${currency === "USDT" ? " USDT" : ""} with up to two decimal places.`
    : null;

  const switchCurrency = () => {
    if (!rate || !cryptoLimits) return;
    const nextCurrency = cryptoCurrency === "USDT" ? "PKR" : "USDT";
    if (validAmount) {
      const converted = nextCurrency === "PKR"
        ? principal
        : Math.min(cryptoLimits.maxUsdt, Number((finalAmount / Number(rate)).toFixed(2)));
      setAmount(String(converted));
    } else {
      setAmount("");
    }
    setCryptoCurrency(nextCurrency);
    setError(null);
  };

  return (
    <BottomSheet open={open} onClose={handleClose} title={showingCheckout ? "Deposit details" : "Deposit"}
      cashierBack={showingCheckout ? { onClick: backToMethods, disabled: checkoutBusy } : undefined}
      cashierActions={cashier ? <CashierActions history="deposits" onNavigate={handleClose} showSupport={!showingCheckout} /> : undefined}
      depositLayout
      footer={footerAction || undefined}
    >
      <div className={`space-y-3 px-3.5 pt-2 sm:px-4 ${includePaddingBottom ? "pb-5" : "pb-4"}`}>
        {showingForm && (
          <>
            {open && cashier && <WalletBalanceLine />}
            <div role="group" aria-label="Deposit type" className="flex gap-5 border-b border-[#2b3b50]">
              {(["online", "crypto"] as const).map((option) => (
                <button key={option} type="button" aria-pressed={tab === option} disabled={loading}
                  onClick={() => {
                    if (tab === option) return;
                    playClick();
                    setTab(option); setAmount(""); setProof(""); setError(null);
                  }}
                  className="flex min-h-10 items-center gap-1.5 border-b-2 border-transparent px-1 text-sm font-semibold text-slate-300 hover:text-white aria-pressed:border-sky-400 aria-pressed:text-sky-300"
                >
                  {option === "online" ? <Smartphone size={17} aria-hidden /> : <CircleDollarSign size={17} className="text-amber-300" aria-hidden />}
                  {option === "online" ? "Online deposit" : "Crypto"}
                  <DepositBonusBadge />
                </button>
              ))}
            </div>

            <section aria-labelledby={fieldId + "-method-title"} className="space-y-2.5">
              <h3 id={fieldId + "-method-title"} className="text-sm font-semibold text-white">Payment method</h3>
              {methods === null ? (
                <div className="grid grid-cols-2 gap-2" aria-label="Loading payment methods">
                  <div className="h-11 animate-pulse rounded-md bg-white/5" />
                  <div className="h-11 animate-pulse rounded-md bg-white/5" />
                </div>
              ) : isCrypto ? (
                <>
                  {cryptoMethods.length ? (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex min-h-11 items-center gap-2 rounded-md border border-sky-400 bg-[#112b46] px-2 text-sm font-semibold text-sky-300">
                          <PaymentMethodLogo gateway="crypto_usdt" label="USDT" size={27} />
                          USDT
                        </div>
                      </div>
                      <div role="group" aria-label="USDT network" className="grid grid-cols-2 gap-2 border-t border-[#26364a] pt-2.5">
                        {cryptoMethods.map(({ network: id }) => (
                          <button key={id} type="button" title={CRYPTO_NETWORKS[id].label} aria-pressed={id === network} disabled={loading}
                            onClick={() => {
                              playClick();
                              setNetwork(id); setError(null);
                            }}
                            className={`${methodButtonCls} flex flex-col items-center justify-center py-1`}
                          >
                            {id}
                            <span className="text-[11px] font-normal text-slate-400">Min {MIN_CRYPTO_DEPOSIT} USDT</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : <p className="text-sm text-slate-400">New USDT deposits are unavailable right now.</p>}
                </>
              ) : localOptions.length ? (
                <div className="grid grid-cols-2 gap-2">
                  {localOptions.map(({ method, mode }) => {
                    const label = paymentMethodLabel(method.gateway);
                    const scan = mode === "scan";
                    const showLabel = localOptions.some((option) => option.method.gateway === method.gateway && option.mode === mode && option.method.id !== method.id);
                    return (
                      <button key={method.id + mode} type="button" aria-pressed={selectedOption?.method.id === method.id && selectedOption.mode === mode}
                        onClick={() => {
                          playClick();
                          if (selectedOption?.method.id !== method.id || selectedOption.mode !== mode) setProof("");
                          setAccountId(method.id); setPaymentMode(mode); setError(null);
                        }}
                        className={`${methodButtonCls} flex items-center gap-2 text-left`}
                      >
                        <PaymentMethodLogo gateway={method.gateway} label={label} src={method.logo} size={27} />
                        <span className="min-w-0 flex-1 py-1">
                          <span className="block">{label}{scan && <span className="block text-[11px] font-normal text-slate-300">Scan code</span>}</span>
                          {showLabel && <span className="block truncate text-[11px] font-normal text-slate-400">{method.label}</span>}
                        </span>
                        {scan && <QrCode size={14} className="hidden shrink-0 sm:block" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-400">Online deposits are unavailable right now.</p>
              )}
            </section>

            {(!isCrypto || rate) && (
              <section className="space-y-2.5 border-t border-[#2b3b50] pt-3">
                <label htmlFor={fieldId + "-amount"} className="block text-sm font-semibold text-white">Deposit amount</label>
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    {isCrypto && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-300">{currency === "USDT" ? "USDT" : "Balance"}</span>}
                    <input id={fieldId + "-amount"} type="number" inputMode="decimal" min={minimum} max={maximum} step="0.01"
                      disabled={loading} value={amount} placeholder={`Min ${fmtPkr(minimum)} · Max ${fmtPkr(maximum)}`}
                      aria-invalid={Boolean(amountError)} aria-describedby={amountError ? fieldId + "-amount-error" : undefined}
                      onChange={(event) => { setAmount(event.target.value); setError(null); setProof(""); }}
                      className={inputCls + (isCrypto ? " pl-16" : "") + " aria-[invalid=true]:border-rose-400 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"}
                    />
                  </div>
                  {isCrypto && (
                    <button type="button" onClick={switchCurrency} disabled={loading}
                      aria-label={currency === "USDT" ? "Enter amount as balance credit" : "Enter amount in USDT"}
                      className="grid w-11 shrink-0 place-items-center rounded-md border border-[#34465d] bg-[#172332] text-sky-300 hover:border-sky-400"
                    >
                      <ArrowRightLeft size={17} aria-hidden />
                    </button>
                  )}
                </div>
                {rate && isCrypto && (
                  <div className="space-y-0.5 text-xs text-slate-400">
                    <p>Dollar exchange rate · 1 USDT adds {fmtPkr(Number(rate))} to your balance before bonus</p>
                    <p>Crypto deposit limit · {fmtPkr(MAX_CRYPTO_DEPOSIT)} before bonus</p>
                  </div>
                )}
                {amountError && <p id={fieldId + "-amount-error"} className="text-xs text-rose-200">{amountError}</p>}

                {presets.length > 0 && (
                  <div className="grid grid-cols-4 gap-2" aria-label="Preset deposit amounts">
                    {presets.map((preset) => {
                      const presetPrincipal = rate && isCrypto ? cryptoDepositPkr(preset, currency, rate) : preset;
                      const presetCredit = fmtWalletCredit(presetPrincipal + calculateDepositBonus(presetPrincipal));
                      return (
                        <button key={preset} type="button" aria-pressed={Boolean(amount) && finalAmount === preset} disabled={loading}
                          aria-label={`${fmtPkr(preset)}${currency === "USDT" ? " USDT" : ""}, adds ${presetCredit} to your balance`}
                          onClick={() => { playClick(); setAmount(String(preset)); setError(null); setProof(""); }}
                          className="overflow-hidden rounded-md border border-[#2b3b50] bg-[#101925] font-semibold tabular-nums text-white hover:border-sky-400 aria-pressed:border-sky-400 aria-pressed:bg-[#112b46]"
                        >
                          <span className="block px-0.5 py-1 text-xs sm:text-sm">{fmtPkr(preset)}</span>
                          <span className="block border-t border-amber-300/10 bg-amber-300/10 px-0.5 py-0.5 text-[10px] text-amber-300 sm:text-[11px]">+{presetCredit}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <div aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span>Added to balance · includes {DEPOSIT_BONUS_PERCENT}% extra</span>
                  {validAmount && <span className="font-semibold tabular-nums text-amber-300">+{fmtWalletCredit(principal + bonus)}</span>}
                </div>
              </section>
            )}

            <aside aria-label="Payment reminder" className="flex items-start gap-2 border-t border-[#2b3b50] pt-3 text-xs leading-relaxed text-slate-300">
              <Info size={15} className="mt-0.5 shrink-0 text-sky-300" aria-hidden />
              <p>
                <strong className="font-semibold text-white">Reminder.</strong>{" "}
                {isCrypto
                  ? "Send the exact USDT amount to the quoted address on the selected network before the quote expires. Submit the transaction hash for review."
                  : "Send the exact amount shown at checkout to the listed receiving account. Attach a screenshot of the completed payment for review."}{" "}
                The deposit is added to your balance after approval.
              </p>
            </aside>

            {isCrypto && checkouts.length > 0 && (
              <details className="border-t border-[#2b3b50] pt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-sky-300">Open crypto requests ({checkouts.length})</summary>
                <div className="mt-2 space-y-2">
                  {checkouts.map((item) => (
                    <button key={item.id} type="button" onClick={() => openQuote(item)} disabled={loading}
                      className="block w-full rounded-md border border-[#304158] bg-[#172332] p-2.5 text-left text-slate-200 hover:border-sky-400">
                      {item.amount} USDT · {item.network} · {new Date(item.createdAt).toLocaleString()}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </>
        )}

        {showingCheckout && !isCrypto && selectedAccount && (
          <>
            <CheckoutSummary amount={fmtWalletCredit(principal)} principal={principal} bonus={bonus}
              amountCopied={copied === principal.toFixed(2)} onCopyAmount={() => copyToClipboard(principal.toFixed(2))}>
              <InfoRow label="Payment method" value={<MethodLabel gateway={selectedAccount.gateway} label={gatewayLabel} logo={selectedAccount.logo} />} />
              {selectedOption.mode === "transfer" && (accountTitle || accountNumber) ? (
                <div role="group" aria-label="Recipient account details" className="space-y-2.5 rounded-lg border border-sky-300/25 bg-gradient-to-br from-sky-300/[0.09] to-blue-400/[0.04] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-200/80">Send payment to</p>
                  {accountTitle && <InfoRow label="Account title" value={accountTitle} prominent />}
                  {accountNumber && <CopyRow label="Account number" value={accountNumber} mono prominent copied={copied === accountNumber} onCopy={() => copyToClipboard(accountNumber)} />}
                </div>
              ) : accountTitle && <InfoRow label="Account title" value={accountTitle} />}
              {selectedOption.mode === "transfer" && tillId && <CopyRow label="Till ID" value={tillId} mono copied={copied === tillId} onCopy={() => copyToClipboard(tillId)} />}
            </CheckoutSummary>

            {selectedOption.mode === "scan" && qrImage && (
              <figure className="space-y-2 rounded-md border border-[#304158] p-3 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrImage} alt={gatewayLabel + " payment QR code"} className="mx-auto max-h-52 max-w-full rounded-md bg-white p-2 [image-rendering:pixelated]" />
                <figcaption className="text-xs text-slate-300">Scan this QR code in your payment app.</figcaption>
                <a href={qrImage} download="payment-qr" className="inline-block text-xs font-semibold text-sky-300 underline">Download QR</a>
              </figure>
            )}
            {instructions && <p className="whitespace-pre-line text-sm text-sky-300">{instructions}</p>}

            <section className="space-y-2 border-t border-[#2b3b50] pt-3">
              <h3 className="text-sm font-semibold">Payment screenshot</h3>
              <p className="text-xs text-slate-300">Check the recipient and send the exact amount before attaching your payment screenshot.</p>
              <input ref={proofInputRef} type="file" accept="image/*" className="hidden" onChange={handleProofPick} />
              {proof && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={proof} alt="Attached payment screenshot" className="max-h-52 w-full rounded-lg border border-[#2b3b50] bg-black/30 object-contain" />
              )}
              <button type="button" disabled={loading || proofLoading} onClick={() => { playClick(); proofInputRef.current?.click(); }}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-dashed border-[#34465d] bg-[#172332] px-3 text-sm font-semibold text-sky-300 hover:border-sky-400 disabled:opacity-60">
                <ImagePlus size={19} aria-hidden />
                {proofLoading ? "Processing screenshot…" : proof ? "Change screenshot" : "Attach screenshot"}
              </button>
            </section>
          </>
        )}

        {showingCheckout && isCrypto && quote && (
          <>
            <CheckoutSummary amount={quote.amount} principal={principal} bonus={bonus} rate={quote.rate} expired={quoteExpired}
              amountCopied={copied === quote.amount} onCopyAmount={quoteExpired ? undefined : () => copyToClipboard(quote.amount)}>
              <InfoRow label="Payment method" value={<MethodLabel gateway="crypto_usdt" label="USDT" />} />
              <InfoRow label="Network" value={CRYPTO_NETWORKS[quote.network].label} />
              {quoteExpired
                ? <InfoRow label="Receiving address" value={quote.address} mono />
                : <CopyRow label="Receiving address" value={quote.address} mono copied={copied === quote.address} onCopy={() => copyToClipboard(quote.address)} />}
              <CopyRow label="Deposit reference" value={quote.id} mono copied={copied === quote.id} onCopy={() => copyToClipboard(quote.id)} />
            </CheckoutSummary>
            {quote.qrImage && !quoteExpired && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={quote.qrImage} alt="USDT receiving address QR" className="mx-auto max-h-48 max-w-full bg-white p-2 [image-rendering:pixelated]" />
            )}
            <div className="space-y-2 border-t border-[#2b3b50] pt-3">
              <label htmlFor={fieldId + "-hash"} className="block text-sm font-semibold">Transaction hash</label>
              <p id={fieldId + "-payment-window"} className="text-xs text-slate-300">
                {quoteExpired ? "If you paid before the quote expired, submit the transaction hash." : "Send the exact amount by " + new Date(quote.expiresAt).toLocaleString() + "."}
              </p>
              <input id={fieldId + "-hash"} aria-describedby={fieldId + "-payment-window"} className={inputCls} maxLength={66} autoComplete="off" spellCheck={false}
                value={transactionHash} onChange={(event) => setTransactionHash(event.target.value)} />
            </div>
          </>
        )}

        {error && <p role="alert" className="rounded-md border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}

        {step === "waiting" && receipt && (
          <div className="space-y-4 py-2 text-center">
              <section className="relative overflow-hidden rounded-[28px] border border-amber-300/[0.14] bg-[linear-gradient(145deg,rgba(48,28,67,0.9),rgba(12,10,20,0.98)_66%)] px-5 py-7">
                <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-blue-500/14 blur-3xl" />
                <div className="relative mx-auto h-20 w-20">
                  <span className="absolute inset-0 animate-spin rounded-full border border-dashed border-amber-300/35 [animation-duration:8s]" />
                  <span className="absolute inset-2 grid place-items-center rounded-full border border-blue-300/15 bg-blue-400/10">
                    <Clock className="h-7 w-7 text-amber-300" />
                  </span>
                </div>
                <p className="relative mt-4 text-base font-black text-white">Deposit submitted</p>
                <p dir="rtl" lang="ur" className="relative mt-1 text-[14px] font-bold text-amber-200">آپ کی درخواست موصول ہو گئی ہے</p>
                <p className="relative mt-3 font-bp-mono text-2xl font-black text-white">{fmtWalletCredit(receipt.principal)}</p>
                <div className="relative mt-3 rounded-md bg-black/20 px-3 py-2 text-left">
                  <CopyRow label="Deposit reference" value={receipt.id} mono copied={copied === receipt.id} onCopy={() => copyToClipboard(receipt.id)} />
                </div>
              <p className="relative mx-auto mt-3 max-w-sm text-xs leading-5 text-white/40">The deposit is added to your balance after approval.</p>
                <p dir="rtl" lang="ur" className="relative mt-1 text-[12px] font-medium leading-6 text-white/55">تصدیق کے بعد رقم آپ کے والٹ میں شامل کر دی جائے گی۔</p>
                <div className="relative mx-auto mt-4 flex w-fit items-center justify-center gap-2 rounded-full border border-amber-300/10 bg-amber-300/[0.04] px-4 py-2 text-[10px] text-amber-100/55">
                  <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
                  Waiting for approval · تصدیق جاری ہے
                </div>
              </section>
            <button onClick={() => { playClick(); handleClose(); }} className="text-xs text-white/35 hover:text-white/60 underline underline-offset-2 transition-colors">
              Close · تصدیق جاری رہے گی
            </button>
          </div>
        )}

        {/* ── DONE ──────────────────────────────────── */}
        {step === "done" && receipt && (
          <div className="space-y-4 py-2 text-center">
            <section className="relative overflow-hidden rounded-[28px] border border-emerald-300/[0.18] bg-[linear-gradient(145deg,rgba(7,68,54,0.48),rgba(11,11,19,0.98)_63%)] px-5 py-7 shadow-[0_18px_45px_rgba(0,0,0,0.28)]">
              <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-emerald-400/14 blur-3xl" />
              <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-full border border-emerald-300/25 bg-emerald-400/[0.09] shadow-[0_0_34px_rgba(94,234,212,0.2)]">
                <CheckCircle className="h-9 w-9 text-bp-win" />
              </div>
              <div className="relative mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-400/[0.06] px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.15em] text-emerald-300/75">
                <BadgeCheck className="h-3.5 w-3.5" /> Payment verified
              </div>
              <h3 className="relative mt-3 text-lg font-black text-white">Deposit confirmed!</h3>
              <p dir="rtl" lang="ur" className="relative mt-1 text-[14px] font-bold text-emerald-200">آپ کی رقم کامیابی سے جمع ہو گئی ہے</p>
              <p className="relative mt-4 font-bp-mono text-3xl font-black text-white">{fmtWalletCredit(receipt.principal + receipt.bonus)}</p>
              {receipt.bonus > 0 && <p className="relative mt-1 text-xs text-amber-300">Includes a bonus of {fmtWalletCredit(receipt.bonus)}</p>}
              <div className="relative mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[10px] text-white/35">
                <span>Added to your balance</span>
                <span dir="rtl" lang="ur">والٹ میں شامل کر دی گئی</span>
              </div>
            </section>
            <button
              onClick={() => { playClick(); handleClose(); }}
              className={`${primaryModalButtonCls} flex items-center justify-between text-left`}
            >
              <span>
                <span className="block">Done</span>
                <span dir="rtl" lang="ur" className="mt-0.5 block text-left text-[11px] font-semibold tracking-normal text-white/60">مکمل</span>
              </span>
              <Check className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* ── FAILED ────────────────────────────────── */}
        {step === "failed" && (
          <div className="space-y-4 py-2 text-center">
            <section className="relative overflow-hidden rounded-[28px] border border-bp-lose/20 bg-[linear-gradient(145deg,rgba(92,22,45,0.34),rgba(12,10,20,0.98)_64%)] px-5 py-7">
              <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-rose-500/13 blur-3xl" />
              <div className="relative mx-auto grid h-20 w-20 place-items-center rounded-[26px] border border-bp-lose/25 bg-bp-lose/10 shadow-[0_0_32px_rgba(255,93,115,0.18)]">
                <XCircle className="h-9 w-9 text-bp-lose" />
              </div>
              <h3 className="relative mt-4 text-lg font-black text-bp-text">Deposit not approved</h3>
              <p dir="rtl" lang="ur" className="relative mt-1 text-[14px] font-bold text-rose-200/80">آپ کی ادائیگی منظور نہیں ہو سکی</p>
              <p className="relative mx-auto mt-3 max-w-sm text-xs leading-5 text-white/40">
                Check your payment details or contact support if you already sent the payment.
              </p>
              <p dir="rtl" lang="ur" className="relative mt-2 text-[12px] font-medium leading-6 text-white/55">
                اپنی ادائیگی کی تفصیلات چیک کریں یا سپورٹ سے رابطہ کریں۔
              </p>
            </section>
            <button
              onClick={() => { playClick(); reset(); }}
              className={`${secondaryModalButtonCls} flex items-center justify-between text-left`}
            >
              <span>
                <span className="block">Try again</span>
                <span dir="rtl" lang="ur" className="mt-0.5 block text-left text-[11px] font-semibold text-white/45">دوبارہ کوشش کریں</span>
              </span>
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

function CheckoutSummary({ amount, principal, bonus, rate, expired = false, amountCopied, onCopyAmount, children }: {
  amount: string;
  principal: number;
  bonus: number;
  rate?: string;
  expired?: boolean;
  amountCopied: boolean;
  onCopyAmount?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section aria-label="Payment summary" className="overflow-hidden rounded-xl border border-[#304158] bg-[#172332]">
      <div className="border-b border-[#304158] bg-[#102134] px-3 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-amber-300/10 text-amber-300">
            <Clock size={21} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h3 aria-live="polite" className="text-xs font-semibold text-amber-300">
              {expired ? "Quote expired" : "Awaiting payment"}
            </h3>
            <p className="font-mono text-xl font-bold tabular-nums text-white sm:text-2xl">
              {amount}{rate && <span className="ml-1.5 text-xs">USDT</span>}
            </p>
          </div>
          {onCopyAmount && (
            <button type="button" aria-label={amountCopied ? "Payment amount copied" : "Copy payment amount"}
              className="grid size-10 shrink-0 place-items-center rounded-lg text-sky-300 hover:bg-sky-300/10" onClick={onCopyAmount}>
              {amountCopied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
            </button>
          )}
        </div>
        {rate && <p className="mt-2 text-xs text-slate-400">Exchange rate · 1 USDT = {fmtPkr(Number(rate))}</p>}
      </div>
      <div className="space-y-2 px-3 py-3">
        {children}
        <div className="space-y-2 border-t border-[#304158] pt-2">
          {rate && <InfoRow label="Deposit amount" value={fmtWalletCredit(principal)} />}
          {bonus > 0 && (
            <InfoRow label="Deposit bonus" value={
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Image src="/brand/payments/deposit-bonus-gift.avif" alt="" width={16} height={16} unoptimized className="size-4 shrink-0" />
                +{fmtWalletCredit(bonus)}
              </span>
            } />
          )}
          <InfoRow label="Added to balance after approval" value={fmtWalletCredit(principal + bonus)} />
        </div>
      </div>
    </section>
  );
}

function MethodLabel({ gateway, label, logo }: { gateway: string; label: string; logo?: string | null }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <PaymentMethodLogo gateway={gateway} label={label} src={logo} size={18} />
      {label}
    </span>
  );
}

function InfoRow({ label, value, mono, prominent = false }: { label: string; value: React.ReactNode; mono?: boolean; prominent?: boolean }) {
  return (
    <div className={prominent ? "space-y-1.5 rounded-md border border-white/[0.07] bg-[#0e1b29]/70 px-3 py-2.5" : "flex items-center justify-between gap-2"}>
      <span className={prominent ? "block text-[10px] font-bold uppercase tracking-[0.12em] text-sky-100/65" : "text-xs text-slate-400"}>{label}</span>
      <span className={`min-w-0 font-semibold ${prominent ? "block break-words text-base leading-snug text-white" : "text-right text-bp-text"} ${mono ? "break-all font-mono text-xs" : prominent ? "" : "text-sm"}`}>{value}</span>
    </div>
  );
}

function CopyRow({ label, value, mono, prominent = false, copied, onCopy }: { label: string; value: string; mono?: boolean; prominent?: boolean; copied: boolean; onCopy: () => void }) {
  return (
    <div className={prominent ? "space-y-1.5" : "flex items-center justify-between gap-2"}>
      <span className={prominent ? "block text-[10px] font-bold uppercase tracking-[0.12em] text-sky-100/65" : "shrink-0 text-xs text-slate-400"}>{label}</span>
      <button type="button" onClick={onCopy} aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
        className={prominent
          ? "flex w-full min-w-0 items-center justify-start gap-4 rounded-lg border border-sky-300/25 bg-[#0e1b29] px-3 py-2.5 text-left text-white transition-colors hover:border-sky-300/50 hover:bg-[#102134]"
          : "flex min-w-0 items-center gap-1.5 text-right text-bp-text transition-colors hover:text-sky-300"}>
        <span className={`min-w-0 font-semibold ${prominent ? "break-all font-mono text-base tracking-wide" : mono ? "break-all font-mono text-xs" : "text-sm"}`}>{value}</span>
        {prominent ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-sky-300/10 px-2 py-1 text-[11px] font-semibold text-sky-200">
            {copied ? "Copied" : "Copy"}
            {copied ? <Check className="h-3.5 w-3.5 text-bp-win" /> : <Copy className="h-3.5 w-3.5" />}
          </span>
        ) : copied
          ? <Check className="h-3.5 w-3.5 shrink-0 text-bp-win" />
          : <Copy className="h-3.5 w-3.5 shrink-0 opacity-60" />}
      </button>
    </div>
  );
}
