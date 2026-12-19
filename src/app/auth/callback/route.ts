import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Only same-site paths: never an arbitrary URL. */
const safePath = (next: string | null) => (next && /^\/(?!\/)[\w\-./?=&%]*$/.test(next) ? next : "/");

/** Landing point of the links in Supabase emails (confirm email, reset password). */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const origin = `${request.headers.get("x-forwarded-proto")?.split(",")[0] ?? new URL(request.url).protocol.replace(":", "")}://${host}`;
  const next = safePath(searchParams.get("next"));
  const code = searchParams.get("code");
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/sign-in?error=link`);
}
