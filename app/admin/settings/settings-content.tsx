import { getTiers } from "@/lib/actions/game-settings";
import { getMaintenanceMode, getSupportContacts } from "@/lib/actions/platform-settings";
import { MaintenanceModeToggle } from "./maintenance-mode-toggle";
import { TiersTable } from "./tiers-table";
import { ResetDataCard } from "./reset-data-card";
import { SupportContactsCard } from "./support-contacts-card";
import { DiscordNotificationsCard } from "./discord-notifications-card";
import { ChangePasswordCard } from "./change-password-card";
import { getDiscordSettings } from "@/lib/actions/discord-settings";
import { can } from "@/lib/auth/roles";

export async function SettingsContent({ viewerRole }: { viewerRole: string }) {
  // Admins get Discord notifications and support contacts; everything else here
  // is superadmin-only.
  if (!can(viewerRole, "manage_platform_settings")) {
    const showDiscord = can(viewerRole, "manage_discord_notifications");
    const [supportContacts, discordSettings] = await Promise.all([
      getSupportContacts(),
      showDiscord ? getDiscordSettings() : null,
    ]);
    return (
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary/80">Admin Panel</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Discord notifications, support contacts and your password. Other platform settings are managed by a superadmin.
          </p>
        </div>

        {discordSettings && <DiscordNotificationsCard initial={discordSettings} />}

        <SupportContactsCard initial={supportContacts} />

        <ChangePasswordCard />
      </div>
    );
  }

  const [tiers, maintenanceMode, supportContacts, discordSettings] = await Promise.all([
    getTiers(),
    getMaintenanceMode(),
    getSupportContacts(),
    getDiscordSettings(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary/80">Admin Panel</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Maintenance, notifications, support contacts and per-round win probability tiers.
        </p>
      </div>

      <MaintenanceModeToggle initialEnabled={maintenanceMode} />

      <DiscordNotificationsCard initial={discordSettings} />

      <SupportContactsCard initial={supportContacts} />

      <ChangePasswordCard />

      <div>
        <h2 className="text-lg font-semibold tracking-tight">Game tiers</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {tiers.filter((t) => t.is_active).length} active tier{tiers.filter((t) => t.is_active).length !== 1 ? "s" : ""} &middot; win probabilities applied per-round
        </p>
      </div>

      <TiersTable tiers={tiers} />

      {/* Only superadmins reach this branch, and resetPlatformData re-checks
          the capability itself before deleting anything. */}
      <div className="pt-2">
        <ResetDataCard />
      </div>
    </div>
  );
}
