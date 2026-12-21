import { supabaseServer } from "@/lib/supabase/server";

/** Ends this browser's session and clears its cookies. Used when the app finds the session is no longer valid. */
export async function POST() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" }).catch(() => {});
  return Response.json({ ok: true });
}
