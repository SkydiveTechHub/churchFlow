/**
 * Start over on the embedded local database. Usage:
 *   npm run db:reset                       -> empty database
 *   npm run db:reset -- you@example.com    -> keeps only that account (and its password)
 * The old database folder is copied aside first. Stop the dev server before running.
 */
import { cpSync, existsSync } from "node:fs";
import { sql } from "drizzle-orm";
import { createConnection } from "../src/db/client";

if (process.env.DATABASE_URL) {
  console.error("db:reset only works on the embedded local database.");
  process.exit(1);
}

const keep = process.argv[2]?.trim().toLowerCase() ?? "";
const dir = process.env.PGLITE_DIR ?? ".data/pglite";
if (existsSync(dir)) {
  const backup = `${dir}-backup-${Date.now()}`;
  cpSync(dir, backup, { recursive: true });
  console.log(`backup written to ${backup}`);
}

const conn = createConnection();
await conn.migrate("./drizzle");
await conn.db.transaction(async (tx) => {
  const found = (await tx.execute(sql`select 1 from users where lower(email) = ${keep}`)) as unknown as { rows?: unknown[] };
  if (keep && !(found.rows ?? (found as unknown as unknown[])).length) throw new Error(`No account for ${keep}; nothing was changed.`);
  // Children before parents where the foreign keys restrict deletion.
  for (const table of ["notifications", "tasks", "workflows", "events", "workflow_templates", "invitations", "memberships"]) {
    await tx.execute(sql`delete from ${sql.identifier(table)}`);
  }
  await tx.execute(sql`update org_units set parent_id = id, organization_id = id where parent_id is not null or organization_id <> id`);
  await tx.execute(sql`delete from org_units`);
  await tx.execute(sql`delete from users where lower(email) <> ${keep}`);
});
console.log(keep ? `done: only ${keep} remains, with no organization` : "done: database is empty");
await conn.close();
