"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { admin_audit_log, daily_spin_config, type DailySpinSegment } from "@/lib/supabase/schema";
import { validateSegments } from "@/lib/daily-spin";
import { verifyCapability } from "@/lib/auth/permissions";

export type DailySpinConfigInput = {
  enabled: boolean;
  creditType: "cash" | "bonus";
  wageringMultiplier: number | null;
  segments: DailySpinSegment[];
};

export async function updateDailySpinConfig(input: DailySpinConfigInput) {
  const actor = await verifyCapability("manage_platform_settings");
  const segments = validateSegments(input.segments);
  if (input.creditType !== "cash" && input.creditType !== "bonus") throw new Error("Invalid credit type.");
  const wagering = input.creditType === "bonus" ? Number(input.wageringMultiplier ?? 0) : null;
  if (wagering != null && (!Number.isFinite(wagering) || wagering < 0 || wagering > 100)) throw new Error("Wagering multiplier must be between 0 and 100.");

  await db.transaction(async (tx) => {
    await tx.insert(daily_spin_config).values({
      id: 1, segments, enabled: input.enabled, credit_type: input.creditType,
      wagering_multiplier: wagering == null ? null : String(wagering), updated_at: new Date(),
    }).onConflictDoUpdate({
      target: daily_spin_config.id,
      set: { segments, enabled: input.enabled, credit_type: input.creditType, wagering_multiplier: wagering == null ? null : String(wagering), updated_at: new Date() },
    });
    await tx.insert(admin_audit_log).values({
      admin_id: actor.id, action: "update_daily_spin_config", target_type: "daily_spin_config", target_id: "00000000-0000-0000-0000-000000000001",
      details: { enabled: input.enabled, creditType: input.creditType, wageringMultiplier: wagering, segments },
    });
  });
  revalidatePath("/admin/daily-spin");
  revalidatePath("/");
}
