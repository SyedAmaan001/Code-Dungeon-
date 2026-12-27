"use server";
/**
 * Sign-in and sign-out actions. Supabase mode: GitHub or Google OAuth and email
 * magic link, as AUTH_METHODS lists (DEC-009, DEC-025; no passwords). Dev mode: a signed development cookie, refused in production.
 * Redirect targets are fixed to APP_URL and a sanitised `next` path — never request headers.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authConfig, OAUTH_PROVIDERS } from "@/auth/config";
import {
  DEV_SESSION_COOKIE,
  DEV_SESSION_TTL_SECONDS,
  normaliseDevName,
  signDevSession,
} from "@/auth/dev-session";
import { safeNext } from "@/auth/redirect";
import { supabaseServerClient } from "@/auth/server";
import { endSupabaseSession } from "@/auth/sign-out";
import { emailBucket } from "@/services/postgres-rate-limit";
import { accountLimit, logFailure, orFallback, TOO_MANY } from "./support";

export type AuthFormState =
  { status: "idle" } | { status: "error"; message: string } | { status: "sent" };

const LINK_NOT_SENT: AuthFormState = {
  status: "error",
  message: "We couldn't send a sign-in link just now. Wait a minute and try again.",
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function callbackUrl(appUrl: string, next: string) {
  return `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithProvider(formData: FormData): Promise<void> {
  const config = authConfig();
  // The form field is untrusted: only a provider this server offers may start.
  const provider = OAUTH_PROVIDERS.find((p) => p === formData.get("provider"));
  if (config.mode !== "supabase" || !provider || !config.methods.includes(provider))
    redirect("/sign-in");
  const next = safeNext(String(formData.get("next") ?? ""));
  const supabase = await supabaseServerClient(config);
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl(config.appUrl, next) },
  });
  if (error || !data.url) redirect("/sign-in?error=provider");
  redirect(data.url);
}

export async function sendMagicLink(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const config = authConfig();
  if (config.mode !== "supabase" || !config.methods.includes("email"))
    return { status: "error", message: "Email sign-in is not configured here." };
  const email = String(formData.get("email") ?? "").trim();
  if (email.length > 254 || !EMAIL.test(email))
    return { status: "error", message: "Enter a valid email address." };
  const next = safeNext(String(formData.get("next") ?? ""));
  return orFallback("sending a sign-in link", LINK_NOT_SENT, async () => {
    // Per address, so nobody's mailbox can be flooded. There is no per-IP limit: until a host is
    // chosen, nothing in the request states the visitor's address in a way they cannot forge.
    const limited = await accountLimit(emailBucket(email), "magic_link");
    if (limited === TOO_MANY)
      return {
        status: "error",
        message: "Too many sign-in links were requested for this address. Wait a few minutes.",
      };
    if (limited) return LINK_NOT_SENT;
    const supabase = await supabaseServerClient(config);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callbackUrl(config.appUrl, next), shouldCreateUser: true },
    });
    // Same answer whether or not the address has an account (no account enumeration).
    if (!error) return { status: "sent" };
    logFailure("sending a sign-in link", error);
    return LINK_NOT_SENT;
  });
}

export async function devSignIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const config = authConfig();
  if (config.mode !== "dev")
    return { status: "error", message: "The development sign-in is not enabled." };
  const name = normaliseDevName(String(formData.get("name") ?? ""));
  if (!name)
    return {
      status: "error",
      message: "Use 2–32 lowercase letters, digits or hyphens, starting with a letter.",
    };
  (await cookies()).set(DEV_SESSION_COOKIE, signDevSession(name, config.secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEV_SESSION_TTL_SECONDS,
  });
  redirect(safeNext(String(formData.get("next") ?? "")));
}

export async function signOut(): Promise<void> {
  const config = authConfig();
  if (config.mode === "supabase") await endSupabaseSession(config);
  (await cookies()).delete(DEV_SESSION_COOKIE);
  redirect("/");
}
