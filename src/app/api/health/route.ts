/**
 * Health check for uptime monitors and deployment smoke tests: 200 when the database answers and
 * has this build's migrations, otherwise 503. Public, so the reason goes to the log only.
 */
import { createSql, type Sql } from "@/db/client";
import { databaseReady } from "@/db/health";
import { errorLabel } from "@/deploy/error-label";

export const dynamic = "force-dynamic";

/**
 * One connection of its own, closed when idle, so a busy game pool does not read as "down".
 * Requests that arrive together share one query: this URL is open to anyone.
 */
let sql: Sql | undefined;
let running: Promise<boolean> | undefined;

async function check(): Promise<boolean> {
  try {
    sql ??= createSql({ max: 1 });
    const ready = await databaseReady(sql);
    if (!ready) console.error("[code-dungeon] health check failed: migrations are pending");
    return ready;
  } catch (err) {
    console.error(`[code-dungeon] health check failed: ${errorLabel(err)}`);
    return false;
  }
}

export async function GET() {
  running ??= check().finally(() => (running = undefined));
  const ok = await running;
  return Response.json(
    { status: ok ? "ok" : "unavailable" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
