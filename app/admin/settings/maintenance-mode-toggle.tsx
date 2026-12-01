"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setMaintenanceMode } from "@/lib/actions/platform-settings";

export function MaintenanceModeToggle({ initialEnabled }: { initialEnabled: boolean }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);

  const change = async () => {
    if (saving) return;
    const next = !enabled;
    if (
      next &&
      !confirm(
        "Turn on maintenance mode? Everyone except superadmins — players, other admins and signed-out visitors — will see only a loading screen until you turn it off.",
      )
    ) {
      return;
    }
    setEnabled(next);
    setSaving(true);
    try {
      await setMaintenanceMode(next);
      router.refresh();
    } catch (e: unknown) {
      setEnabled(!next);
      alert(e instanceof Error ? e.message : "Failed to update maintenance mode");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className={`rounded-[24px] border p-6 ${
        enabled ? "border-amber-500/40 bg-amber-500/5" : "border-border/70 bg-card/80"
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xl space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-primary/80">Platform</p>
          <h2 className="text-xl font-bold tracking-tight">Maintenance mode</h2>
          <p className="text-sm text-muted-foreground">
            {enabled
              ? "The site is paused. Everyone except superadmins sees a loading screen on every page, including the admin panel. Sign-in and API routes stay reachable."
              : "Pause the whole app — public site, player areas and admin panel — for everyone except superadmins."}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Maintenance mode"
          onClick={change}
          disabled={saving}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:opacity-60 ${
            enabled ? "border-amber-500 bg-amber-500" : "border-border bg-background/70"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              enabled ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
    </section>
  );
}
