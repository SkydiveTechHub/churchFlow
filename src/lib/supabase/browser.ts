"use client";

import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

let client: ReturnType<typeof createBrowserClient> | undefined;

/** Browser-side Supabase client (sign-in, sign-up, sign-out, password change). */
export const supabaseBrowser = () => (client ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY));
