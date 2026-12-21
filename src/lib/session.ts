import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { HttpError } from "@/server/errors";

export interface Session {
  user: { id: string; name: string; email: string };
}

/** Retries a read when the network blips (slow DNS, a dropped connection, a cancelled first query). */
async function retryTransient<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const err = e as { code?: string; cause?: { code?: string } };
      const code = err.cause?.code ?? err.code;
      const transient = ["ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "ECONNRESET", "CONNECT_TIMEOUT", "CONNECTION_CLOSED", "57014"].includes(code ?? "");
      if (!transient || i >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 300 * i));
    }
  }
}

/**
 * The signed-in user, or null. The token is verified once per request, then the person's app profile
 * (public.users, keyed by the Supabase user id) is created or kept in step with their account.
 * Every data read or mutation must call this itself: layouts don't re-run on client navigation.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await supabaseServer();
  // A network hiccup while verifying or refreshing the token is not the same as being signed out: retry,
  // and if it keeps failing say so instead of pretending the session is gone.
  let claims: Awaited<ReturnType<typeof supabase.auth.getClaims>>["data"] extends infer D ? (D extends { claims: infer C } ? C : undefined) : undefined;
  for (let i = 1; ; i++) {
    const { data, error } = await supabase.auth.getClaims();
    if (!error || !isAuthRetryableFetchError(error)) {
      claims = data?.claims;
      break;
    }
    if (i >= 3) throw new HttpError(503, "Couldn't reach the sign-in service. Check your connection and try again.");
    await new Promise((r) => setTimeout(r, 300 * i));
  }
  if (!claims?.sub || !claims.email) return null;

  const id = claims.sub;
  const email = claims.email.toLowerCase();
  const meta = (claims.user_metadata ?? {}) as { name?: string; full_name?: string };
  const name = (meta.name ?? meta.full_name ?? email.split("@")[0]).trim().slice(0, 100) || email;

  const [row] = await retryTransient(() => db.select({ name: schema.users.name, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, id)));
  if (!row) {
    await db.insert(schema.users).values({ id, name, email, status: "active" }).onConflictDoNothing({ target: schema.users.id });
  } else if (row.email.toLowerCase() !== email) {
    await db.update(schema.users).set({ email, updatedAt: new Date() }).where(eq(schema.users.id, id));
  }
  return { user: { id, name: row?.name ?? name, email } };
});
