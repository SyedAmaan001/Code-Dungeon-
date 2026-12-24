import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSql, privateCa, withStatementTimeout, type Sql } from "@/db/client";
import { createTestDatabase, describeDb, type TestDatabase } from "../support/db";

const REMOTE = "postgresql://u@db.example.org:6543/postgres";

describe("database client settings", () => {
  it("gives up on a dead server quickly and closes idle connections", () => {
    const { options } = createSql({ url: REMOTE }); // connects only when used
    expect(options.connect_timeout).toBe(5);
    expect(options.idle_timeout).toBe(20);
    // Nothing a transaction-mode pooler could refuse in the startup message.
    expect(Object.keys(options.connection)).toEqual(["application_name"]);
  });

  it("passes verify-full to the driver, with a private authority when one is given", () => {
    expect(createSql({ url: `${REMOTE}?sslmode=verify-full` }).options.ssl).toBe("verify-full");
    const env = { DATABASE_CA_CERT: "line1\\nline2" };
    expect(privateCa(`${REMOTE}?sslmode=verify-full`, env)).toEqual({
      ssl: { ca: "line1\nline2" },
    });
    expect(privateCa(`${REMOTE}?sslmode=verify-full`, {})).toBeUndefined();
    expect(privateCa("postgresql://localhost/x", env)).toBeUndefined();
  });

  it("sets the statement timeout first in every transaction, keeping options and results", async () => {
    const log: string[] = [];
    const tx = { unsafe: async (text: string) => void log.push(text) };
    const fake = {
      begin: async (options: string, fn: (t: typeof tx) => unknown) => {
        log.push(`begin ${options}`);
        return fn(tx);
      },
    };
    const sql = withStatementTimeout(fake as unknown as Sql, 1500);
    const body = async () => {
      log.push("body");
      return 7;
    };
    expect(await sql.begin(body)).toBe(7);
    expect(await sql.begin("read only", body)).toBe(7);
    const limit = "SET LOCAL statement_timeout = 1500";
    expect(log).toEqual(["begin ", limit, "body", "begin read only", limit, "body"]);
  });
});

describeDb("statement timeout (PostgreSQL)", () => {
  let db: TestDatabase;
  beforeAll(async () => {
    db = await createTestDatabase({ migrate: false });
  });
  afterAll(() => db.drop());

  it("cancels a slow statement and can be lifted inside a transaction", async () => {
    const sql = createSql({ url: db.url, max: 1, statementTimeoutMs: 100 });
    await expect(sql.begin((tx) => tx`SELECT pg_sleep(1)`)).rejects.toMatchObject({
      code: "57014",
    });
    await sql.begin(async (tx) => {
      await tx`SET LOCAL statement_timeout = 0`; // as src/db/migrate.ts does
      await tx`SELECT pg_sleep(0.3)`;
    });
    await sql.end();
  });
});
