/**
 * End the Supabase session on this device. Supabase is asked to revoke it, but the cookies are
 * removed even when it cannot be reached, so the visitor is never left signed in here.
 */
import "server-only";
import { cookies } from "next/headers";
import type { AuthConfig } from "./config";
import { supabaseServerClient } from "./server";

/** Session cookies written by @supabase/ssr, including chunks (`.0`, `.1`, ...). */
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

export async function endSupabaseSession(config: Extract<AuthConfig, { mode: "supabase" }>) {
  try {
    await (await supabaseServerClient(config)).auth.signOut();
  } catch {
    // Unreachable: the cookies below are what keeps this device signed in.
  }
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (SESSION_COOKIE.test(name)) jar.delete(name);
}
