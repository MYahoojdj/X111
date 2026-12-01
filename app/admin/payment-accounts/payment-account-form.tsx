"use client";

import { useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import {
  createPaymentAccount,
  updatePaymentAccount,
  type GatewayType,
  type PaymentAccountCredentials,
} from "@/lib/actions/payment-accounts";
import { compressImage } from "@/lib/image";
import { CRYPTO_NETWORKS } from "@/lib/crypto-deposits";
import { MAX_QR_IMAGE_BYTES } from "@/lib/manual-payments";
import { useRouter } from "next/navigation";

const GATEWAYS = [
  { value: "jazzcash", label: "JazzCash", type: "fiat" },
  { value: "easypaisa", label: "Easypaisa", type: "fiat" },
  { value: "crypto_usdt", label: "USDT", type: "crypto" },
  { value: "crypto_eth", label: "ETH", type: "crypto" },
] as const;

type PaymentAccountFormProps = {
  mode: "create" | "edit";
  accountId?: string;
  initialData?: {
    gateway: GatewayType;
    label: string;
    credentials: PaymentAccountCredentials;
    daily_limit: string | number;
    priority: number;
    is_deposit: boolean;
    is_withdrawal: boolean;
    is_active?: boolean;
  };
};

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TextInput({
  id,
  value,
  onChange,
  placeholder,
  mono,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  disabled?: boolean;
}) {
  return (
    <input
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      className={`w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-70 ${mono ? "font-mono" : ""}`}
    />
  );
}

export function PaymentAccountForm({ mode, accountId, initialData }: PaymentAccountFormProps) {
  const router = useRouter();
  const credentials = initialData?.credentials ?? {};
  const [gateway, setGateway] = useState<GatewayType>(initialData?.gateway ?? "jazzcash");
  const [label, setLabel] = useState(initialData?.label ?? "");
  const [dailyLimit, setDailyLimit] = useState(String(initialData?.daily_limit ?? "50000"));
  const [priority, setPriority] = useState(String(initialData?.priority ?? 0));
  const [isDeposit, setIsDeposit] = useState(initialData?.is_deposit ?? true);
  const [isWithdrawal, setIsWithdrawal] = useState(initialData?.is_withdrawal ?? true);
  const [isActive, setIsActive] = useState(initialData?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [cryptoAddress, setCryptoAddress] = useState(String(credentials.wallet_address ?? ""));
  const [cryptoNetwork, setCryptoNetwork] = useState(credentials.network || "TRC20");
  const [cryptoMode, setCryptoMode] = useState(initialData ? (credentials.crypto_mode || "disabled") : "standby");
  const [cryptoRate, setCryptoRate] = useState(credentials.pkr_per_usdt ?? "");

  // Manual-flow display fields (shown to players on the deposit checkout).
  const [accountTitle, setAccountTitle] = useState(String(credentials.account_title ?? ""));
  const [accountNumber, setAccountNumber] = useState(String(credentials.account_number ?? ""));
  const [tillId, setTillId] = useState(credentials.till_id ?? "");
  const [qrImage, setQrImage] = useState(credentials.qr_image ?? "");
  const [qrLoading, setQrLoading] = useState(false);
  const [logo, setLogo] = useState(String(credentials.logo ?? ""));
  const [instructions, setInstructions] = useState(String(credentials.instructions ?? ""));
  const [logoLoading, setLogoLoading] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const isCrypto = gateway.startsWith("crypto");

  const handleLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoLoading(true);
    setError(null);
    try {
      setLogo(await compressImage(file, { maxDim: 256, quality: 0.8 }));
    } catch {
      setError("Could not process the logo image. Try a different file.");
    } finally {
      setLogoLoading(false);
      e.target.value = "";
    }
  };

  const handleQrPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > MAX_QR_IMAGE_BYTES) {
      setError("Choose a PNG, JPEG or WebP QR image under 400 KB.");
      return;
    }
    setError(null);
    setQrLoading(true);
    const reader = new FileReader();
    reader.onload = () => setQrImage(String(reader.result));
    reader.onerror = () => setError("Could not read the QR image.");
    reader.onloadend = () => setQrLoading(false);
    reader.readAsDataURL(file);
  };

  const buildCredentials = (): PaymentAccountCredentials => {
    const display = { account_title: accountTitle, logo, instructions };
    return isCrypto ? {
      ...display, wallet_address: cryptoAddress, network: cryptoNetwork,
      crypto_mode: cryptoMode, pkr_per_usdt: cryptoRate, qr_image: qrImage,
    } : { ...display, account_number: accountNumber, till_id: tillId, qr_image: qrImage };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === "create") {
        await createPaymentAccount({
          gateway,
          label,
          credentials: buildCredentials(),
          daily_limit: Number(dailyLimit),
          priority: Number(priority),
          is_deposit: isDeposit,
          is_withdrawal: isWithdrawal,
        });
      } else {
        if (!accountId) throw new Error("Missing payment account id.");

        await updatePaymentAccount(accountId, {
          label,
          credentials: buildCredentials(),
          daily_limit: Number(dailyLimit),
          priority: Number(priority),
          is_active: isActive,
          is_deposit: isDeposit,
          is_withdrawal: isWithdrawal,
        });
      }

      router.push("/admin/payment-accounts");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed");
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => router.back()}
          className="inline-flex h-11 items-center justify-center rounded-2xl border border-border bg-card px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Go back"
        >
          Back
        </button>
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary/80">Admin Setup</p>
          <h1 className="text-3xl font-bold tracking-tight">
            {mode === "create" ? "Add payment account" : "Edit payment account"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {mode === "create"
              ? "Create a new payment route for deposits, withdrawals, or both."
              : "Update routing, credentials, and account behavior without leaving the admin flow."}
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_340px]">
        <form onSubmit={handleSubmit} className="rounded-[28px] border border-border/70 bg-card/80 p-6 shadow-sm sm:p-8">
          <div className="space-y-8">
            <section className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Account basics</h2>
                <p className="text-sm text-muted-foreground">Choose a gateway, name it clearly, and decide how traffic should be routed.</p>
              </div>

              <Field label="Gateway">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {GATEWAYS.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => mode === "create" && setGateway(g.value)}
                      disabled={mode === "edit"}
                      className={`rounded-2xl border px-3 py-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-80 ${
                        gateway === g.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-secondary hover:bg-accent"
                      }`}
                    >
                      <p className="font-medium">{g.label}</p>
                      <p className="mt-1 text-xs uppercase tracking-[0.18em] text-muted-foreground">{g.type}</p>
                    </button>
                  ))}
                </div>
                {mode === "edit" && <p className="text-[11px] text-muted-foreground">Gateway is locked for existing accounts to avoid accidental routing changes.</p>}
              </Field>

              <Field label="Internal label" hint="e.g. JazzCash Merchant #1">
                <TextInput value={label} onChange={setLabel} placeholder="Account label" />
              </Field>
            </section>

            <section className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Payment details (shown to players)</h2>
                <p className="text-sm text-muted-foreground">
                  These appear on the deposit checkout. Finance reviews each deposit before crediting the wallet.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Account holder name" htmlFor="payment-account-title" hint="e.g. Muhammad Ali">
                  <TextInput id="payment-account-title" value={accountTitle} onChange={setAccountTitle} placeholder="Name on the account" />
                </Field>
                {!isCrypto && (
                  <>
                    <Field label="Account number" htmlFor="payment-account-number" hint="Number players can send money to">
                      <TextInput id="payment-account-number" value={accountNumber} onChange={setAccountNumber} placeholder="03001234567" mono />
                    </Field>
                    <Field label="Till ID" htmlFor="payment-till-id" hint="Enter the Till ID provided by your payment app">
                      <TextInput id="payment-till-id" value={tillId} onChange={setTillId} placeholder="Till ID" mono />
                    </Field>
                  </>
                )}
              </div>

              {(!isCrypto || gateway === "crypto_usdt") && (
                <div className="space-y-2">
                  <label htmlFor="payment-qr-image" className="text-sm font-medium">Payment QR code</label>
                  <input id="payment-qr-image" type="file" accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrPick} disabled={qrLoading} className="block w-full text-sm text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">Upload the QR for this receiving address. PNG, JPEG or WebP, up to 400 KB.</p>
                  {qrImage && (
                    <div className="flex items-start gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qrImage} alt="Payment QR preview" className="max-h-40 max-w-40 rounded-md bg-white p-2 object-contain [image-rendering:pixelated]" />
                      <button type="button" onClick={() => setQrImage("")} disabled={qrLoading} className="text-sm text-destructive">Remove QR</button>
                    </div>
                  )}
                </div>
              )}

              <Field label="Logo" hint="Optional — shown next to the method (PNG/JPG)">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-secondary">
                    {logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logo} alt="logo" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">None</span>
                    )}
                  </div>
                  <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoPick} />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={logoLoading}
                    className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-2 text-sm transition-colors hover:bg-accent disabled:opacity-60"
                  >
                    <Upload className="h-4 w-4" />
                    {logoLoading ? "Processing…" : logo ? "Change logo" : "Upload logo"}
                  </button>
                  {logo && !logoLoading && (
                    <button
                      type="button"
                      onClick={() => setLogo("")}
                      className="inline-flex items-center gap-1 text-sm text-destructive transition-colors hover:opacity-80"
                    >
                      <X className="h-4 w-4" /> Remove
                    </button>
                  )}
                </div>
              </Field>

              <Field label="Instructions" hint="Optional — extra guidance shown to the player">
                <textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g. Send the exact amount, then upload your payment screenshot."
                  rows={3}
                  className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </Field>
            </section>

            {isCrypto && (
              <section className="space-y-4">
                <Field label="Wallet address" hint="Players send funds to this address">
                  <TextInput value={cryptoAddress} onChange={setCryptoAddress} placeholder="TRC20 / ERC20 address" mono />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Network">
                    <select
                      value={cryptoNetwork}
                      onChange={(e) => setCryptoNetwork(e.target.value)}
                      className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      {Object.entries(CRYPTO_NETWORKS).map(([id, network]) => <option key={id} value={id}>{network.label}</option>)}
                      {cryptoNetwork === "BEP20" && <option value="BEP20">BEP20 (legacy)</option>}
                    </select>
                  </Field>
                  {gateway === "crypto_usdt" && <>
                    <Field label="Deposit wallet role" htmlFor="crypto-wallet-mode" hint="Saving a primary wallet moves the previous primary on this network to standby.">
                      <select id="crypto-wallet-mode" value={cryptoMode} onChange={(event) => setCryptoMode(event.target.value)} className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm">
                        <option value="primary">Primary</option>
                        <option value="standby">Standby</option>
                        <option value="disabled">Disabled</option>
                      </select>
                    </Field>
                    <Field label="PKR per USDT" htmlFor="crypto-rate" hint="New quotes use this rate.">
                      <TextInput id="crypto-rate" value={cryptoRate} onChange={setCryptoRate} placeholder="e.g. 280.00" />
                    </Field>
                  </>}
                </div>
              </section>
            )}

            <section className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">Routing rules</h2>
                <p className="text-sm text-muted-foreground">Set daily capacity and decide where this account can be used.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Daily limit (PKR)">
                  <input
                    type="number"
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(e.target.value)}
                    className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </Field>
                <Field label="Priority" hint="Higher values are picked first">
                  <input
                    type="number"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[{ label: "Accepts deposits", v: isDeposit, set: setIsDeposit }, { label: "Sends withdrawals", v: isWithdrawal, set: setIsWithdrawal }].map(({ label: optionLabel, v, set }) => (
                  <label key={optionLabel} className="flex items-center gap-3 rounded-2xl border border-border bg-background/70 px-4 py-3">
                    <input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} className="h-4 w-4 accent-primary" />
                    <span className="text-sm">{optionLabel}</span>
                  </label>
                ))}
              </div>

              {mode === "edit" && (
                <label className="flex items-center gap-3 rounded-2xl border border-border bg-background/70 px-4 py-3">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-primary" />
                  <span className="text-sm">Account is active</span>
                </label>
              )}
            </section>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <button
              type="submit"
              disabled={loading || qrLoading}
              className="w-full rounded-2xl bg-primary py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? (mode === "create" ? "Saving..." : "Updating...") : mode === "create" ? "Save account" : "Update account"}
            </button>
          </div>
        </form>

        <aside className="space-y-4">
          <div className="rounded-[28px] border border-border/70 bg-card/80 p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
              {mode === "create" ? "Tips" : "Editing notes"}
            </p>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
              <li>Use a clear internal label so operators can identify the right account quickly.</li>
              <li>Keep priority higher on the accounts you want the system to route first.</li>
              <li>{mode === "create" ? "Disable deposit or withdrawal support if an account should only be used for one side of the flow." : "Gateway stays locked during editing so existing routing rules do not shift unexpectedly."}</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
