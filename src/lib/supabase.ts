import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { env } from "./env";

/** Session cookies are HttpOnly: scripts in the page can never read them. */
export const cookieOptions: CookieOptions = {
  httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" && process.env.ALLOW_HTTP_COOKIES !== "1",
};

/** Acts as the signed-in member. Row Level Security limits everything it can read or do. */
export const db = cache(async () => {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookieOptions,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // Server Components cannot set cookies; src/proxy.ts refreshes the session for them.
        try { list.forEach(({ name, value, options }) => store.set(name, value, { ...options, ...cookieOptions })); } catch {}
      },
    },
  });
});

const stateless = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Full access. Use only to manage sign-in accounts, after checking the caller's role. */
export const accounts = () => createClient(env.supabaseUrl, env.supabaseSecret, stateless);

/** Checks a password without touching the current session. */
export async function passwordMatches(email: string, password: string) {
  const client = createClient(env.supabaseUrl, env.supabaseKey, stateless);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) return false;
  if (data.session) await client.auth.signOut({ scope: "local" });
  return true;
}
