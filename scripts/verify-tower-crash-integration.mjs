import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const required = [
  "lib/actions/tower-crash.ts", "lib/games/tower-crash.ts", "lib/games/tower-crash-engine.server.ts",
  "lib/games/tower-crash-public.ts", "lib/supabase/schema/tower-crash.ts", "drizzle/0016_tower_crash.sql",
  "components/games/tower-crash/tower-crash-game.tsx", "components/games/tower-crash/tower-scene.tsx",
  "app/api/games/tower-crash/prepare/route.ts", "app/api/games/tower-crash/start/route.ts",
  "app/api/games/tower-crash/build/route.ts", "app/api/games/tower-crash/collect/route.ts",
  "app/api/games/tower-crash/state/route.ts", "app/api/games/tower-crash/verify/route.ts",
];
required.forEach((path) => assert(existsSync(path), `missing ${path}`));
assert(read("app/api/games/history/route.ts").includes("sanitizeTowerCrashOutcome"));
assert(read("app/api/wallet/records/route.ts").includes("sanitizeTowerCrashOutcome"));
assert(!read("lib/games/tower-crash-public.ts").includes("serverSeed: outcome.serverSeed"), "active public serializer leaks server seed");
assert(read("components/games/tower-crash/tower-crash-game.tsx").includes("Practice · No money"));
assert(read("scripts/set-launch-games.mjs").includes("'nexflight'"), "launch reset would hide NexFlight");
console.log(JSON.stringify({ passed: true, files: required.length, checks: ["routes", "migration", "history redaction", "wallet redaction", "practice label", "NexFlight launch preservation"] }, null, 2));
