import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface Connection {
  db: Db;
  migrate: (folder: string) => Promise<void>;
  close: () => Promise<void>;
}

/**
 * DATABASE_URL set   -> real Postgres (staging/production).
 * DATABASE_URL unset -> embedded PGlite (real Postgres compiled to WASM) persisted in ./.data/pglite,
 *                       so local dev needs no installed database.
 *
 * No `server-only` here so CLI scripts (migrate, seed) can use it; app code imports `@/db` instead.
 */
/** Drops Prisma-style options (e.g. ?pgbouncer=true) that Postgres would reject as startup parameters. */
function cleanUrl(raw: string) {
  const u = new URL(raw);
  for (const key of ["pgbouncer", "connection_limit", "pool_timeout", "schema"]) u.searchParams.delete(key);
  return u.toString();
}

export function createConnection(opts: { migrations?: boolean } = {}): Connection {
  // Migrations prefer the session-mode / direct connection (DIRECT_URL) when one is provided.
  const url = opts.migrations ? (process.env.DIRECT_URL ?? process.env.DATABASE_URL) : process.env.DATABASE_URL;
  if (url) {
    // Supabase's pooler (port 6543, transaction mode) does not support prepared statements.
    const pooled = /:6543\b/.test(url);
    const client = postgres(cleanUrl(url), { max: opts.migrations ? 1 : 4, idle_timeout: 5, max_lifetime: 60, connect_timeout: 15, prepare: !pooled, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require" });
    const db = drizzlePg(client, { schema });
    return {
      db,
      migrate: (folder) => migratePg(db, { migrationsFolder: folder }),
      close: () => client.end(),
    };
  }
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  mkdirSync(dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzleLite(client, { schema });
  return {
    db,
    migrate: (folder) => migrateLite(db, { migrationsFolder: folder }),
    close: () => client.close(),
  };
}
