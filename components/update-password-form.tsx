"use client";

import { AuthCard } from "@/components/auth/auth-card";
import { AuthError, AuthField, AuthSubmit } from "@/components/auth/auth-fields";
import { createClient } from "@/lib/supabase/client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AuthFormHooks } from "@/components/auth/types";
import {
  MIN_PASSWORD_LENGTH,
  passwordForAuthProvider,
  passwordLengthError,
} from "@/lib/auth/password-policy";

export function UpdatePasswordForm({
  onSuccess,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & Pick<AuthFormHooks, "onSuccess">) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(passwordLengthError());
      setIsLoading(false);
      return;
    }

    try {
      const { error } = await supabase.auth.updateUser({
        password: passwordForAuthProvider(password),
      });
      if (error) throw error;
      if (onSuccess) onSuccess({});
      else router.push("/protected");
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthCard {...props} heading="New password" loadingTitle={isLoading ? "Saving password" : undefined}>
      <form onSubmit={handleUpdatePassword} className="mt-4 flex flex-col gap-3">
        <AuthField
          label="New password"
          type="password"
          name="password"
          value={password}
          onChange={setPassword}
          placeholder={`New password (${MIN_PASSWORD_LENGTH}+ characters)`}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <AuthField
          label="Confirm new password"
          type="password"
          name="password-confirmation"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Confirm new password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
        <AuthError message={error} />
        <div className="mt-1">
          <AuthSubmit disabled={isLoading}>Save password</AuthSubmit>
        </div>
      </form>
    </AuthCard>
  );
}
