import { eq } from "drizzle-orm";
import { createClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { profiles } from "@/lib/supabase/schema";
import { getOrCreateWallet } from "@/lib/actions/wallet";
import { getActiveLobbyPromotions } from "@/lib/actions/promotions";
import { LobbyExperience } from "@/components/lobby/lobby-experience";
import { parseGameParam } from "@/lib/games-catalogue";
import { getLobbyGames } from "@/lib/games-registry";
import { getSupportContacts } from "@/lib/actions/platform-settings";
import { EMPTY_SUPPORT_CONTACTS } from "@/lib/support-contacts";

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{ game?: string }>;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const email = data?.claims?.email as string | undefined;
  const isLoggedIn = Boolean(userId);

  const gameParam = (await searchParams)?.game;
  const initialGame = parseGameParam(gameParam);

  const [activePromos, lobbyGames, supportContacts] = await Promise.all([
    getActiveLobbyPromotions().catch(() => []),
    getLobbyGames(), // falls back to the static catalogue if the table is empty/unavailable
    getSupportContacts().catch(() => EMPTY_SUPPORT_CONTACTS),
  ]);


  const banner = activePromos.filter((p) => p.type === "banner");
  const toast = activePromos.filter((p) => p.type === "toast");
  const modal = activePromos.filter((p) => p.type === "modal");

  // Logged-in players get their wallet balance + display name up front so the
  // SPA game views can mount without an extra server round-trip.
  let serverBalance = 0;
  let userName: string | undefined;
  let avatarUrl: string | undefined;
  if (userId) {
    const [wallet, profileRow] = await Promise.all([
      getOrCreateWallet(userId),
      db
        .select({ display_name: profiles.display_name, username: profiles.username, avatar_url: profiles.avatar_url })
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1)
        .then((r) => r[0] ?? null),
    ]);
    serverBalance = Number(wallet.balance);
    userName = profileRow?.display_name ?? profileRow?.username ?? undefined;
    avatarUrl = profileRow?.avatar_url ?? undefined;
  }

  return (
    <LobbyExperience
      isLoggedIn={isLoggedIn}
      playerId={userId}
      email={email}
      initialGame={initialGame}
      serverBalance={serverBalance}
      userName={userName}
      avatarUrl={avatarUrl}
      promos={{ banner, toast, modal }}
      games={lobbyGames}
      supportContacts={supportContacts}
    />
  );
}
