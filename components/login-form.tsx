"use client";

import { UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthQuickLogin } from "@/components/auth/auth-quick-login";
import type { AuthFormHooks } from "@/components/auth/types";
import { useEffect, useState } from "react";
import { AuthError, AuthField, AuthSubmit, authLinkClass } from "@/components/auth/auth-fields";
import { passwordForAuthProvider } from "@/lib/auth/password-policy";
import { createClient } from "@/lib/supabase/client";

const REMEMBERED_EMAIL_KEY = "x111:remembered-email";

export function LoginForm({
  onSwitchView,
  onSuccess,
  nextPath,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & AuthFormHooks) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberEmail, setRememberEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    try {
      const remembered = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (remembered) {
        setEmail(remembered);
        setRememberEmail(true);
      }
    } catch {
      // Login works when browser storage is unavailable.
    }
  }, []);

  function changeRememberEmail(remember: boolean) {
    setRememberEmail(remember);
    if (!remember) {
      try {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      } catch {
        // Browser storage is optional.
      }
    }
  }

  function switchTo(view: "signup" | "forgot" | "support", href: string) {
    if (onSwitchView) onSwitchView(view);
    else router.push(href);
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    const accountEmail = email.trim();
    setIsLoading(true);
    setError(null);

    try {
      const { error, data: authData } = await supabase.auth.signInWithPassword({
        email: accountEmail,
        password: passwordForAuthProvider(password),
      });
      if (error) throw error;

      // Block login if email not yet confirmed — hand off to the OTP view so
      // the user can resend a code and finish verification on the spot.
      if (!authData.user?.email_confirmed_at) {
        await supabase.auth.signOut();
        if (onSuccess) {
          onSuccess({ view: "verify-otp", email: accountEmail });
          return;
        }
        setError("Please verify your email before logging in. Enter the code we sent to your inbox.");
        return;
      }

      const userId = authData.user.id;

      // Ensure a profile + wallet row exists. Handles the edge case where a
      // user confirmed their email through a path that didn't run ensureUserProfile
      // (e.g. a Supabase admin manually confirmed the account).
      await fetch("/api/auth/setup-profile", { method: "POST" });

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_banned, ban_reason")
        .eq("id", userId)
        .single();

      // Block banned users
      if (profile?.is_banned) {
        await supabase.auth.signOut();
        setError(profile.ban_reason ? `Your account has been suspended: ${profile.ban_reason}` : "Your account has been suspended. Contact support.");
        return;
      }

      if (rememberEmail) {
        try {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, accountEmail);
        } catch {
          // Browser storage is optional.
        }
      }

      const redirectTo = (profile?.role === "admin" || profile?.role === "superadmin") ? "/admin" : "/protected";
      if (onSuccess) onSuccess({ redirectTo });
      else router.push(redirectTo);
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthCard
      {...props}
      loadingTitle={isLoading ? "Signing you in" : undefined}
      tabs={{ active: "login", select: () => switchTo("signup", "/auth/sign-up") }}
    >
      <form onSubmit={handleLogin} className="flex flex-col gap-3.5">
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
          placeholder="Password"
          autoComplete="current-password"
          required
        />
        <label className="flex min-h-8 w-fit cursor-pointer items-center gap-2.5 text-[13px] font-medium">
          <input
            type="checkbox"
            checked={rememberEmail}
            onChange={(event) => changeRememberEmail(event.target.checked)}
            className="size-4 accent-[#00bb30]"
          />
          Remember email
        </label>
        <AuthError message={error} />
        <AuthSubmit disabled={isLoading}>{isLoading ? "Signing in…" : "Login"}</AuthSubmit>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-[13px]">
        <button type="button" className={`inline-flex min-h-9 items-center ${authLinkClass}`} onClick={() => switchTo("support", "/?auth=support")}>
          Customer Service
        </button>
        <button type="button" className={`inline-flex min-h-9 items-center ${authLinkClass}`} onClick={() => switchTo("forgot", "/auth/forgot-password")}>
          Forgot Password
        </button>
      </div>
      <AuthQuickLogin next={nextPath} />
    </AuthCard>
  );
}
