"use client";

import { AuthCard } from "@/components/auth/auth-card";
import { AuthError, AuthField, AuthSubmit, authLinkClass } from "@/components/auth/auth-fields";
import { createClient } from "@/lib/supabase/client";
import { KeyRound, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AuthFormHooks } from "./types";

const RESEND_COOLDOWN_S = 60;

// Supabase's "Email OTP Length" (Authentication → Providers → Email) is a
// dashboard setting that can be 6, 7 or 8. Accept the whole range instead of
// hard-coding 6 — a shorter maxLength silently truncates the pasted code and
// every verify then fails with "invalid".
const OTP_MIN_LENGTH = 6;
const OTP_MAX_LENGTH = 8;
const OTP_PATTERN = new RegExp(`^\\d{${OTP_MIN_LENGTH},${OTP_MAX_LENGTH}}$`);

/** Which OTP email the code came from — both flows are code-only, no links. */
export type OtpPurpose = "signup" | "recovery";

const COPY: Record<
  OtpPurpose,
  { title: string; locked: string; unlocked: string }
> = {
  signup: {
    title: "Verify your email",
    locked: "Enter it below to activate your account.",
    unlocked: "Enter the email you signed up with and the code we sent you.",
  },
  recovery: {
    title: "Enter reset code",
    locked: "Enter it below to choose a new password.",
    unlocked: "Enter your email and the reset code we sent you.",
  },
};

/**
 * Email verification by numeric OTP, for both the sign-up confirmation and the
 * password-reset codes. The email normally arrives as a prop (set by the
 * sign-up / forgot-password form through the modal provider); when the card is
 * reached without one (deep link / page refresh) it asks for the email so the
 * user can resend a code and continue.
 */
export function VerifyOtpCard({
  email: initialEmail = "",
  purpose = "signup",
  onSuccess,
  onSwitchView,
}: AuthFormHooks & { email?: string; purpose?: OtpPurpose }) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const router = useRouter();

  const emailLocked = Boolean(initialEmail);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const token = code.trim();
    if (!OTP_PATTERN.test(token)) {
      setError(
        `Enter the ${OTP_MIN_LENGTH}-${OTP_MAX_LENGTH} digit code from your email.`,
      );
      return;
    }
    if (!email.trim()) {
      setError("Enter the email you signed up with.");
      return;
    }

    const supabase = createClient();
    setIsVerifying(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: purpose,
      });
      if (error) throw error;

      // Recovery: the code only opens a session — the new password is set in
      // the next step (UpdatePasswordForm).
      if (purpose === "recovery") {
        if (onSuccess) onSuccess({ view: "update-password", email: email.trim() });
        else {
          router.push("/auth/update-password");
          router.refresh();
        }
        return;
      }

      // Same post-confirmation steps as the old link flow (/auth/confirm):
      // keep only this session, then create the profile + wallet rows.
      await supabase.auth.signOut({ scope: "others" });
      await fetch("/api/auth/setup-profile", { method: "POST" });

      if (onSuccess) onSuccess({});
      else {
        router.push("/protected");
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Verification failed";
      setError(
        /expired|invalid/i.test(msg)
          ? "That code is invalid or has expired. Request a new one below."
          : msg,
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError("Enter the email you signed up with.");
      return;
    }

    const supabase = createClient();
    setIsResending(true);
    try {
      // `auth.resend` has no "recovery" type — a new reset code is issued by
      // asking for the reset email again.
      const { error } =
        purpose === "recovery"
          ? await supabase.auth.resetPasswordForEmail(email.trim())
          : await supabase.auth.resend({ type: "signup", email: email.trim() });
      if (error) throw error;
      setNotice("A new code is on its way — check your inbox.");
      setCooldown(RESEND_COOLDOWN_S);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend the code");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthCard
      heading={COPY[purpose].title}
      description={emailLocked ? <>We sent a code to <strong>{email}</strong>. {COPY[purpose].locked}</> : COPY[purpose].unlocked}
      loadingTitle={isVerifying ? "Verifying code" : undefined}
    >
      <form onSubmit={handleVerify} className="mt-4 flex flex-col gap-3">
        {!emailLocked && (
          <AuthField
            label="Email address"
            icon={Mail}
            type="email"
            name="email"
            value={email}
            onChange={setEmail}
            placeholder="Email address"
            autoComplete="email"
            required
          />
        )}
        <AuthField
          label="Verification code"
          icon={KeyRound}
          name="code"
          value={code}
          onChange={(value) => setCode(value.replace(/\D/g, "").slice(0, OTP_MAX_LENGTH))}
          placeholder="Enter code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={OTP_MAX_LENGTH}
          required
        />
        <AuthError message={error} />
        {notice && <p role="status" className="text-xs text-green-300">{notice}</p>}
        <div className="mt-1">
          <AuthSubmit disabled={isVerifying}>Verify &amp; Continue</AuthSubmit>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={handleResend}
          disabled={isVerifying || isResending || cooldown > 0}
          className={authLinkClass}
        >
          {cooldown > 0 ? `Resend code in ${cooldown}s` : isResending ? "Sending…" : "Resend code"}
        </button>
        <button type="button" onClick={() => onSwitchView ? onSwitchView("login") : router.push("/auth/login")} className={authLinkClass}>
          Back to login
        </button>
      </div>
    </AuthCard>
  );
}
