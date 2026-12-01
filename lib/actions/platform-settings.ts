"use server";

import { db } from "@/lib/db";
import { platform_settings, admin_audit_log } from "@/lib/supabase/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { verifyCapability, verifySuperadmin } from "@/lib/auth/permissions";
import { MAINTENANCE_MODE_KEY, invalidateMaintenanceCache } from "@/lib/maintenance";
import {
  SUPPORT_CONTACTS_KEY,
  EMPTY_SUPPORT_CONTACTS,
  normalizeSupportContacts,
  readSupportContacts,
  type SupportContacts,
} from "@/lib/support-contacts";

/** Read a platform setting, returning `fallback` when the key is unset. Not admin-gated. */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const [row] = await db
      .select({ value: platform_settings.value })
      .from(platform_settings)
      .where(eq(platform_settings.key, key))
      .limit(1);
    return row ? (row.value as T) : fallback;
  } catch {
    // Table missing (migration not yet applied) or transient error — fall back safely.
    return fallback;
  }
}

async function setSetting(key: string, value: unknown) {
  await db
    .insert(platform_settings)
    .values({ key, value })
    .onConflictDoUpdate({
      target: platform_settings.key,
      set: { value, updated_at: new Date() },
    });
}

/** Current maintenance flag, read straight from the database (no proxy cache). Not admin-gated. */
export async function getMaintenanceMode(): Promise<boolean> {
  return (await getSetting<unknown>(MAINTENANCE_MODE_KEY, false)) === true;
}

export async function setMaintenanceMode(enabled: boolean) {
  const actor = await verifySuperadmin();
  const next = enabled === true;

  await setSetting(MAINTENANCE_MODE_KEY, next);

  await db.insert(admin_audit_log).values({
    admin_id:    actor.id,
    action:      "set_maintenance_mode",
    target_type: "platform_setting",
    target_id:   actor.id,
    details:     { key: MAINTENANCE_MODE_KEY, value: next },
  });

  invalidateMaintenanceCache();
  // Affects every page, so drop the whole route cache rather than a few paths.
  revalidatePath("/", "layout");
}

/** Support channels shown to players. All blank until an admin fills them in. Not admin-gated. */
export async function getSupportContacts(): Promise<SupportContacts> {
  return readSupportContacts(await getSetting<unknown>(SUPPORT_CONTACTS_KEY, EMPTY_SUPPORT_CONTACTS));
}

export async function setSupportContacts(input: Partial<SupportContacts>) {
  const admin = await verifyCapability("manage_support_contacts");

  const { contacts, errors } = normalizeSupportContacts(input);
  const firstError = Object.values(errors)[0];
  if (firstError) throw new Error(firstError);

  await setSetting(SUPPORT_CONTACTS_KEY, contacts);

  await db.insert(admin_audit_log).values({
    admin_id:    admin.id,
    action:      "set_support_contacts",
    target_type: "platform_setting",
    target_id:   admin.id,
    details:     { key: SUPPORT_CONTACTS_KEY, value: contacts },
  });

  revalidatePath("/admin/settings");
  revalidatePath("/protected/support");
  revalidatePath("/");
  return contacts;
}
