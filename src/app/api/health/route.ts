import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/** Liveness + database check for the host's health probe. Reveals nothing beyond up/down. */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[health] database unreachable", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
