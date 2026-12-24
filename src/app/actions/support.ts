/** Shared by the account and sign-in actions: rate limits and calm failures. */
import "server-only";
import { unstable_rethrow } from "next/navigation";
import { errorLabel } from "@/deploy/error-label";
import type { AccountAction } from "@/services/postgres-rate-limit";
import { getRuntime } from "@/services/runtime";

export const TOO_MANY =
  "Too many attempts in a short time. Nothing was changed; wait a few minutes.";
const UNAVAILABLE = "That could not be done just now. Nothing was changed; try again later.";
/** For failures part-way through, where "nothing was changed" might not be true. */
export const SERVER_TROUBLE =
  "Something went wrong on our side, not yours. Wait a few minutes and try again.";

/** Log a failure without personal data. `playerId` is an internal id, for manual follow-up. */
export function logFailure(what: string, err: unknown, playerId?: string) {
  console.error(
    `[code-dungeon] ${what} failed: ${errorLabel(err)}${playerId ? ` (player ${playerId})` : ""}`,
  );
}

/** An error whose reason survives into the log (logFailure drops messages). */
export const coded = (code: string) => Object.assign(new Error(code), { code });

/**
 * Charge one action to its rate-limit bucket (shared across server instances).
 * Fails closed: if the limit cannot be checked, the action does not happen.
 */
export async function accountLimit(bucket: string, action: AccountAction): Promise<string | null> {
  try {
    return (await getRuntime().accountLimiter.allow(bucket)) ? null : TOO_MANY;
  } catch (err) {
    logFailure(`${action} rate limit check`, err);
    return UNAVAILABLE;
  }
}

/**
 * Run an action; if the database or network is down, log it and answer `fallback` instead of
 * throwing. Next.js redirects are thrown errors too, and pass through.
 */
export async function orFallback<T>(what: string, fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    unstable_rethrow(err);
    logFailure(what, err);
    return fallback;
  }
}
