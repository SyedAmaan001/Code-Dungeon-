/**
 * The production preflight, run once when a server starts (src/instrumentation.ts), so a
 * misconfigured deployment stops with a clear message instead of failing on a player's request.
 */
import { checkProductionConfig } from "./preflight";

type Env = Record<string, string | undefined>;

/**
 * A production server meant for players. Builds, `next dev`, and a production build tried out on
 * this machine (APP_URL on localhost, as the end-to-end tests do) are not.
 */
export function isRealDeployment(env: Env): boolean {
  if (env.NODE_ENV !== "production" || env.NEXT_PHASE === "phase-production-build") return false;
  if (env.VERCEL) return true;
  return !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(
    (env.APP_URL ?? "").trim(),
  );
}

/** Throws when a real deployment has configuration errors. Names variables, never values. */
export function assertDeployable(env: Env, warn: (message: string) => void = console.warn): void {
  if (!isRealDeployment(env)) return;
  const findings = checkProductionConfig(env);
  for (const f of findings)
    if (f.level === "warning") warn(`[code-dungeon] configuration: ${f.name} ${f.message}`);
  const errors = findings.filter((f) => f.level === "error");
  if (errors.length)
    throw new Error(
      `Code Dungeon is not configured for production:\n${errors.map((f) => `- ${f.name}: ${f.message}`).join("\n")}`,
    );
}
