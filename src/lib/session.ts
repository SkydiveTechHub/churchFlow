import "server-only";
import { cache } from "react";
import { supabaseServer } from "@/lib/supabase/server";

export interface Session {
  user: { id: string; name: string; email: string };
}

/**
 * The signed-in user, or null. The token is verified locally against Supabase's signing keys
 * (no network or database call), once per request. The app profile row is created by getViewer.
 * Every data read or mutation must call this itself: layouts don't re-run on client navigation.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub || !claims.email) return null;

  const email = claims.email.toLowerCase();
  const meta = (claims.user_metadata ?? {}) as { name?: string; full_name?: string };
  const name = (meta.name ?? meta.full_name ?? email.split("@")[0]).trim().slice(0, 100) || email;
  return { user: { id: claims.sub, name, email } };
});
