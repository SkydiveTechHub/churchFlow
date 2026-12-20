import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

/**
 * Keeps the Supabase session fresh: refreshes an expiring token and writes the new cookies to both the
 * request (so this render sees them) and the response (so the browser keeps them).
 * It never decides who may see what; pages and APIs check the session themselves.
 */
const PREVIEW = process.env.UI_PREVIEW === "1" && process.env.NODE_ENV !== "production";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  // Visitors without a session see the public landing page instead of a sign-in wall.
  if (!data?.claims && request.nextUrl.pathname === "/" && !PREVIEW) return NextResponse.redirect(new URL("/welcome", request.url));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icon-.*\\.png|apple-icon.png|api/health).*)"],
};
