import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ensureUserProfile } from "@/lib/auth/ensure-profile";
import { identityFromEmail } from "@/lib/auth/email-identity";
import {
  MIN_PASSWORD_LENGTH,
  passwordForAuthProvider,
  passwordLengthError,
} from "@/lib/auth/password-policy";

// Direct sign-up with no email OTP. The user is created pre-confirmed via the
// service-role client, so this works regardless of the dashboard's
// "Confirm email" setting. This same request creates the session and player.
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const referredBy =
      typeof body?.referralCode === "string" && body.referralCode.trim()
        ? body.referralCode.trim()
        : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: passwordLengthError() },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const emailIdentity = identityFromEmail(email);
    const providerPassword = passwordForAuthProvider(password);
    const userMetadata = {
      email,
      full_name: emailIdentity.displayName,
      preferred_username: emailIdentity.username,
      referred_by_code: referredBy,
    };
    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password: providerPassword,
      email_confirm: true,
      user_metadata: userMetadata,
    });

    if (error) {
      if (/already|registered|exists/i.test(error.message)) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please log in instead." },
          { status: 409 },
        );
      }
      console.error("[auth/register]", error.message);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (!created.user) {
      return NextResponse.json({ error: "Could not create account." }, { status: 500 });
    }

    // Complete session, profile, and wallet setup inside the same browser
    // request. These operations are independent and can run concurrently.
    const supabase = await createClient();
    const [, signIn] = await Promise.all([
      ensureUserProfile(created.user.id, userMetadata),
      supabase.auth.signInWithPassword({ email, password: providerPassword }),
    ]);

    if (signIn.error) {
      console.error("[auth/register] sign-in after create:", signIn.error.message);
      return NextResponse.json(
        { error: "Your account was created. Please log in to continue." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, redirectTo: "/" });
  } catch (err) {
    console.error("[auth/register]", err);
    return NextResponse.json({ error: "Could not create account." }, { status: 500 });
  }
}
