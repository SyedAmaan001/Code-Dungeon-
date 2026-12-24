import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { APP_ROLE } from "@/services/postgres-player-store";
import {
  describeFailure,
  readPathTotals,
  reportTotals,
  type PathTotals,
} from "../../scripts/db/verify-leaderboard-totals";
import { createTestDatabase, describeDb, type TestDatabase } from "../support/db";

const clean: PathTotals = {
  pathId: "python-fundamentals",
  checked: 3,
  missing: 0,
  orphaned: 0,
  wrongXp: 0,
  wrongTime: 0,
};

describe("leaderboard totals report", () => {
  it("passes when every total matches, and when there are none", () => {
    expect(reportTotals([clean])).toEqual({
      ok: true,
      lines: ["PASS python-fundamentals: 3 total(s) match", "3 total(s) checked, 0 mismatch(es)"],
    });
    expect(reportTotals([])).toEqual({ ok: true, lines: ["0 total(s) checked, 0 mismatch(es)"] });
  });

  it.each(["missing", "orphaned", "wrongXp", "wrongTime"] as const)("fails on %s", (kind) => {
    const report = reportTotals([clean, { ...clean, pathId: "other", [kind]: 1 }]);
    expect(report.ok).toBe(false);
    expect(report.lines[1]).toContain("FAIL other: 1 of 3");
    expect(report.lines).toContain("6 total(s) checked, 1 mismatch(es)");
  });

  it("describes failures without connection details", () => {
    const err = Object.assign(new Error("getaddrinfo ENOTFOUND db.example.org"), {
      code: "ENOTFOUND",
    });
    expect(describeFailure(err)).toBe("Could not check the totals (ENOTFOUND)");
    expect(describeFailure(new Error("db.example.org"))).not.toContain("example");
    expect(describeFailure({ code: "42501" })).toContain("owns the tables");
  });
});

describeDb("leaderboard totals against PostgreSQL", () => {
  const PATH = "python-fundamentals";
  const AT = new Date("2026-10-17T09:00:00.000Z");
  let db: TestDatabase;
  const ids: string[] = [];

  beforeAll(async () => {
    db = await createTestDatabase();
    for (const handle of ["TotalsA", "TotalsB", "TotalsC", "TotalsD", "TotalsE"]) {
      const [p] = await db.sql<{ id: string }[]>`
        INSERT INTO players (handle) VALUES (${handle}) RETURNING id`;
      ids.push(p!.id);
      await db.sql`INSERT INTO player_paths (player_id, path_id) VALUES (${p!.id}, ${PATH})`;
      await db.sql`
        INSERT INTO xp_ledger (player_id, path_id, source_key, amount, reason, level_id, awarded_at, position)
        VALUES (${p!.id}, ${PATH}, 'k0', 10, 'challenge_solved', 'L001', ${AT}, 0)`;
    }
  });
  afterAll(() => db.drop());

  it("finds no mismatch after normal awards", async () => {
    expect(await readPathTotals(db.sql)).toEqual([{ ...clean, checked: 5 }]);
  });

  it("errors, rather than passing, for a role that row-level security applies to", async () => {
    const reserved = await db.sql.reserve();
    try {
      await reserved.unsafe(`SET ROLE ${APP_ROLE}`);
      await reserved`SET row_security = off`;
      await expect(reserved`SELECT count(*) FROM player_path_xp`).rejects.toMatchObject({
        code: "42501",
      });
    } finally {
      await reserved`RESET row_security`;
      await reserved`RESET ROLE`;
      reserved.release();
    }
  });

  it("counts each kind of drift once", async () => {
    await db.sql`DELETE FROM player_path_xp WHERE player_id = ${ids[0]!}`;
    await db.sql`DELETE FROM xp_ledger WHERE player_id = ${ids[1]!}`;
    await db.sql`UPDATE xp_ledger SET amount = 25 WHERE player_id = ${ids[2]!}`;
    await db.sql`
      UPDATE player_path_xp SET reached_at = reached_at + interval '1 second'
      WHERE player_id = ${ids[3]!}`;
    expect(await readPathTotals(db.sql)).toEqual([
      { ...clean, checked: 5, missing: 1, orphaned: 1, wrongXp: 1, wrongTime: 1 },
    ]);
  });
});
