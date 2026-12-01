import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./supabase/schema";

// In Next.js dev mode, module re-evaluation on hot reload creates a new
// postgres() pool each time. Storing on globalThis reuses the same pool
// across reloads so connections don't pile up and exhaust Supabase's limit.
declare global {
  // eslint-disable-next-line no-var
  var _pgClient: postgres.Sql | undefined;
}

function createNodeDatabase() {
  const client = globalThis._pgClient ?? postgres(process.env.DB_URL!, {
    prepare: false, // Supabase transaction pooler
    max: 10,
    idle_timeout: 120,
    max_lifetime: 300,
    connect_timeout: 10,
  });

  if (process.env.NODE_ENV !== "production") {
    globalThis._pgClient = client;
  }

  return drizzle(client, { schema });
}

function createWorkerDatabase(): ReturnType<typeof createNodeDatabase> {
  type Database = ReturnType<typeof createNodeDatabase>;
  const databases = new WeakMap<object, Database>();

  // OpenNext provides a distinct context for each invocation. Resolve db when
  // a caller starts a query so each pool is created in its owning request.
  return new Proxy({} as Database, {
    get(_target, property) {
      const context = getCloudflareContext();
      let database = databases.get(context);
      if (!database) {
        const { DB_URL } = context.env as { DB_URL?: string };
        if (!DB_URL) throw new Error("Missing Cloudflare Worker secret DB_URL");

        const client = postgres(DB_URL, {
          prepare: false,
          max: 4, // Leave room for other outbound connections on the same request.
          connect_timeout: 10,
        });
        database = drizzle(client, { schema });
        databases.set(context, database);
      }

      const value = Reflect.get(database, property);
      return typeof value === "function" ? value.bind(database) : value;
    },
  });
}

export const db = globalThis.navigator?.userAgent === "Cloudflare-Workers"
  ? createWorkerDatabase()
  : createNodeDatabase();
