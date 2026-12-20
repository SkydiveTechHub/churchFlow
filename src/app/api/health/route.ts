import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Liveness + database check for the host's health probe.
 * Reports timings and the database error code (never the connection string) so a bad deployment can be diagnosed from a browser.
 */
export async function GET() {
  const t0 = Date.now();
  try {
    await db.execute(sql`select 1`);
    const connect = Date.now() - t0;
    const t1 = Date.now();
    await db.execute(sql`select count(*) from memberships`);
    return Response.json({ ok: true, connectMs: connect, queryMs: Date.now() - t1 });
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string; message?: string }; message?: string };
    console.error("[health] database unreachable", e);
    return Response.json(
      { ok: false, ms: Date.now() - t0, code: err.cause?.code ?? err.code ?? null, reason: (err.cause?.message ?? err.message ?? "").slice(0, 160) },
      { status: 503 },
    );
  }
}
