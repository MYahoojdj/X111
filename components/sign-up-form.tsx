"use client";

import { UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthQuickLogin } from "@/components/auth/auth-quick-login";
import type { AuthFormHooks } from "@/components/auth/types";
import { Ticket } from "lucide-react";
import { useState } from "react";
import { AuthError, AuthField, AuthSubmit } from "@/components/auth/auth-fields";
import { MIN_PASSWORD_LENGTH, passwordLengthError } from "@/lib/auth/password-policy";

type SignUpFormProps = React.ComponentPropsWithoutRef<"div"> & AuthFormHooks & {
  initialReferralCode?: string;
};

export function SignUpForm({
  initialReferralCode = "",
  onSwitchView,
  onSuccess,
  nextPath,
  ...props
}: SignUpFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(passwordLengthError());
      setIsLoading(false);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    try {
      // A single request creates the account and its signed-in player profile.
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, referralCode }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error ?? "Could not create account.");

      if (onSuccess) onSuccess({ redirectTo: result.redirectTo ?? "/" });
      else {
        router.replace(result.redirectTo ?? "/");
        router.refresh();
      }
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthCard
      {...props}
      loadingTitle={isLoading ? "Creating your account" : undefined}
      tabs={{
        active: "signup",
        select: () => onSwitchView ? onSwitchView("login") : router.push("/auth/login"),
      }}
    >
      <form onSubmit={handleSignUp} className="flex flex-col gap-3.5">
        <AuthField
          label="Email address"
          icon={UserRound}
          type="email"
          name="email"
          value={email}
          onChange={setEmail}
          placeholder="Email address"
          autoComplete="username"
          autoCapitalize="none"
          required
        />
        <AuthField
          label="Password"
          type="password"
          name="password"
          value={password}
          onChange={setPassword}
          placeholder={`Password (${MIN_PASSWORD_LENGTH}+ characters)`}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <AuthField
          label="Confirm password"
          type="password"
          name="password-confirmation"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Confirm password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        {/* <AuthField
          label="Referral code (optional)"
          icon={Ticket}
          name="referral-code"
          value={referralCode}
          onChange={setReferralCode}
          placeholder="Referral code"
          autoComplete="off"
        /> */}
        <AuthError message={error} />
        <div className="mt-1">
          <AuthSubmit disabled={isLoading}>{isLoading ? "Registering…" : "Register"}</AuthSubmit>
        </div>
      </form>
      <AuthQuickLogin next={nextPath} refCode={referralCode} />
    </AuthCard>
  );
}
