import { getAdminGames } from "@/lib/actions/game-admin";
import { LIVE_GAMES } from "@/lib/games-catalogue";
import { GamesTable } from "./games-table";

export async function GamesContent() {
  const games = await getAdminGames();
  const registeredSlugs = new Set(games.map((game) => game.slug));
  const missingGames = LIVE_GAMES.filter((game) => !registeredSlugs.has(game.slug));
  const live = games.filter((g) => g.status === "live").length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-primary/80">Admin Panel</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Games</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {live} live &middot; {games.length} total &middot; controls the lobby &amp; what players can open
        </p>
      </div>

      {missingGames.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-sm">
          <p className="font-semibold text-amber-200">
            {missingGames.length} code-backed game{missingGames.length === 1 ? " is" : "s are"} missing from the registry.
          </p>
          <p className="mt-1 text-muted-foreground">
            This page lists database registry rows, not every game in the code catalogue. Run{" "}
            <code className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-xs text-foreground">npm run db:seed-games</code>{" "}
            with <code className="font-mono text-xs">DB_URL</code> configured to add missing games without overwriting existing admin settings.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Missing: {missingGames.map((game) => game.title).join(", ")}
          </p>
        </div>
      )}

      <GamesTable games={games} />
    </div>
  );
}
