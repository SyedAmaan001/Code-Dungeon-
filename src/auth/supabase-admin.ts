/**
 * Privileged Supabase calls (server only). The secret key never leaves the server:
 * this module imports "server-only", so a Client Component importing it fails the build.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { AdminConfig } from "./config";

/** Deletion runs inside a database transaction, so it must not wait long for Supabase. */
const TIMEOUT_MS = 5_000;

/** Supabase did not confirm a deletion. */
export class SupabaseDeleteError extends Error {
  override readonly name = "SupabaseDeleteError";
  constructor(readonly status: number | undefined) {
    super(`Supabase did not confirm the deletion (${status || "no response"})`);
  }
  /** True when Supabase answered no (4xx). After a timeout or 5xx the user may be gone. */
  get refused(): boolean {
    return this.status !== undefined && this.status >= 400 && this.status < 500;
  }
}

/**
 * Delete a Supabase Auth user by id. A user who no longer exists counts as deleted, so a retry
 * after a lost answer succeeds. Throws SupabaseDeleteError if Supabase does not confirm.
 */
export async function deleteSupabaseUser(
  config: NonNullable<AdminConfig>,
  userId: string,
  timeoutMs = TIMEOUT_MS,
): Promise<void> {
  const admin = createClient(config.url, config.secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) }),
    },
  });
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error && error.code !== "user_not_found") throw new SupabaseDeleteError(error.status);
}
