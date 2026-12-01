"use client";

import { AuthCard } from "@/components/auth/auth-card";
import { AuthError, AuthField, AuthSubmit, authLinkClass } from "@/components/auth/auth-fields";
import { createClient } from "@/lib/supabase/client";
import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AuthFormHooks, AuthView } from "@/components/auth/types";

export function ForgotPasswordForm({
  onSwitchView,
  onSuccess,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & AuthFormHooks) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const switchTo = (view: AuthView, href: string) => {
    if (onSwitchView) onSwitchView(view);
    else router.push(href);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    try {
      // OTP-only recovery: the "Reset password" email delivers a numeric code
      // ({{ .Token }}) verified in the next view, so there is no link and no
      // `redirectTo` to allow-list.
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
      if (onSuccess) onSuccess({ view: "verify-recovery", email });
      else setSuccess(true);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <AuthCard {...props} heading="Check your email" description="If an account exists for that email, you’ll receive a password reset code.">
        <button
          type="button"
          onClick={() => switchTo("verify-recovery", "/?auth=verify-recovery")}
          className={`mx-auto mt-4 block text-xs ${authLinkClass}`}
        >
          Enter reset code
        </button>
      </AuthCard>
    );
  }

  return (
    <AuthCard {...props} heading="Reset password" description="Enter your account email to receive a reset code." loadingTitle={isLoading ? "Sending reset code" : undefined}>
      <form onSubmit={handleForgotPassword} className="mt-4 flex flex-col gap-3">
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
        <AuthError message={error} />
        <div className="mt-1">
          <AuthSubmit disabled={isLoading}>Send reset code</AuthSubmit>
        </div>
      </form>
      <button type="button" className={`mx-auto mt-3 block text-xs ${authLinkClass}`} onClick={() => switchTo("login", "/auth/login")}>
        Back to login
      </button>
    </AuthCard>
  );
}
