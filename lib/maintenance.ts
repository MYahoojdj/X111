import { createClient } from "@supabase/supabase-js";

/**
 * Maintenance mode flag, stored as a row in `platform_settings`.
 *
 * Read from proxy.ts on every page request, so this deliberately avoids the
 * drizzle/postgres-js pool in `lib/db.ts` (a new connection pool per proxy
 * instance, and not usable if the host ever runs the proxy outside Node). It
 * uses one PostgREST call with the service-role key instead — the table is
 * deny-all under RLS, so the publishable key can't read it. Server-only.
 *
 * Fails OPEN: if the read errors or times out the app is treated as live, so a
 * database blip can't lock everyone (superadmin included) out of the site.
 */
export const MAINTENANCE_MODE_KEY = "maintenance_mode";

// Per-instance cache so the proxy isn't a database round-trip per request.
// A flip therefore takes up to this long to reach other server instances.
const CACHE_TTL_MS = 3_000;
const READ_TIMEOUT_MS = 2_000;

let cached: { value: boolean; at: number } | null = null;

export function invalidateMaintenanceCache() {
  cached = null;
}

export async function isMaintenanceMode(): Promise<boolean> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await supabase
      .from("platform_settings")
      .select("value")
      .eq("key", MAINTENANCE_MODE_KEY)
      .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS))
      .maybeSingle();
    if (error) throw error;
    cached = { value: data?.value === true, at: now };
  } catch {
    // Keep serving the last known value if we have one; otherwise fail open.
    cached = { value: cached?.value ?? false, at: now };
  }
  return cached.value;
}
