/**
 * Check that the maintained leaderboard totals (player_path_xp, migration 0004) match the
 * XP ledger, which is the source of truth (risk R-58; docs/LOCAL_BACKEND_HANDOFF.md §4a).
 *
 *   npx tsx scripts/db/verify-leaderboard-totals.ts      reads DATABASE_URL
 *
 * Read-only. Prints counts per learning path: no handles, player ids or connection details.
 * Exit code 0: all totals match. 1: mismatches found. 2: the check could not be completed.
 */
import { createSql, type Sql } from "../../src/db/client";

export interface PathTotals {
  pathId: string;
  /** Player totals compared, from either side. */
  checked: number;
  /** XP in the ledger but no stored total. */
  missing: number;
  /** A stored total with no XP in the ledger. */
  orphaned: number;
  wrongXp: number;
  /** Right XP, wrong "reached at" time (which breaks ties in the ranking). */
  wrongTime: number;
}

export async function readPathTotals(sql: Sql): Promise<PathTotals[]> {
  return sql.begin("read only", async (tx) => {
    // Both tables have row-level security. A role that is subject to it would see no rows and
    // wrongly report success; with row_security off PostgreSQL raises an error instead.
    await tx`SET LOCAL row_security = off`;
    const rows = await tx<PathTotals[]>`
      SELECT path_id AS "pathId",
             count(*)::integer AS checked,
             count(*) FILTER (WHERE t.player_id IS NULL)::integer AS missing,
             count(*) FILTER (WHERE l.player_id IS NULL)::integer AS orphaned,
             count(*) FILTER (WHERE l.xp <> t.xp)::integer AS "wrongXp",
             count(*) FILTER (WHERE l.xp = t.xp AND l.reached_at <> t.reached_at)::integer AS "wrongTime"
      FROM (SELECT player_id, path_id, sum(amount) AS xp, max(awarded_at) AS reached_at
            FROM public.xp_ledger GROUP BY player_id, path_id) l
      FULL JOIN public.player_path_xp t USING (player_id, path_id)
      GROUP BY path_id
      ORDER BY path_id`;
    return rows.map((r) => ({ ...r }));
  });
}

/** Turn the counts into a verdict and printable lines (pure). */
export function reportTotals(paths: readonly PathTotals[]): { ok: boolean; lines: string[] } {
  const wrong = (p: PathTotals) => p.missing + p.orphaned + p.wrongXp + p.wrongTime;
  const checked = paths.reduce((n, p) => n + p.checked, 0);
  const mismatches = paths.reduce((n, p) => n + wrong(p), 0);
  const lines = paths.map((p) =>
    wrong(p) === 0
      ? `PASS ${p.pathId}: ${p.checked} total(s) match`
      : `FAIL ${p.pathId}: ${wrong(p)} of ${p.checked} total(s) differ ` +
        `(missing ${p.missing}, orphaned ${p.orphaned}, wrong XP ${p.wrongXp}, wrong time ${p.wrongTime})`,
  );
  lines.push(`${checked} total(s) checked, ${mismatches} mismatch(es)`);
  if (mismatches > 0)
    lines.push("To rebuild the totals from the ledger, see docs/LOCAL_BACKEND_HANDOFF.md §4a.");
  return { ok: mismatches === 0, lines };
}

/**
 * Explain a failure without the driver's message, which can include the host or user name
 * from the connection string.
 */
export function describeFailure(err: unknown): string {
  const raw = (err as { code?: unknown } | null)?.code;
  const code = typeof raw === "string" && /^[A-Z0-9_]{1,40}$/.test(raw) ? raw : "unknown error";
  const hint =
    code === "42501"
      ? ": connect as the role that owns the tables; row-level security hides rows from others"
      : code === "42P01"
        ? ": the tables do not exist; apply the migrations first"
        : "";
  return `Could not check the totals (${code})${hint}`;
}

async function main(): Promise<number> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. For local development run: npm run db:local -- start");
    return 2;
  }
  let sql: Sql | undefined;
  try {
    sql = createSql({ url, max: 1 });
    const { ok, lines } = reportTotals(await readPathTotals(sql));
    for (const line of lines) console.log(line);
    return ok ? 0 : 1;
  } catch (err) {
    console.error(describeFailure(err));
    return 2;
  } finally {
    await sql?.end({ timeout: 5 });
  }
}

// Run only as a script, not when a test imports the functions above.
if (/verify-leaderboard-totals(\.ts)?$/.test(process.argv[1] ?? ""))
  process.exitCode = await main();
