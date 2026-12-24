import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { databaseReady, LATEST_MIGRATION } from "@/db/health";
import { migrate, readMigrations } from "@/db/migrate";
import { createTestDatabase, describeDb, MIGRATIONS_DIR, type TestDatabase } from "../support/db";

describe("migration files", () => {
  const migrations = readMigrations(MIGRATIONS_DIR);

  it("end with the version the health check expects", () => {
    expect(migrations.at(-1)!.version).toBe(LATEST_MIGRATION);
  });

  it("are plain ASCII since 0006", () => {
    for (const m of migrations.filter((x) => x.version >= "0006"))
      expect(/^[\x00-\x7f]*$/.test(m.sql), m.name).toBe(true);
  });
});

describeDb("database health", () => {
  let db: TestDatabase;
  beforeAll(async () => {
    db = await createTestDatabase({ migrate: false });
  });
  afterAll(() => db.drop());

  it("needs every migration", async () => {
    await expect(databaseReady(db.sql)).rejects.toMatchObject({ code: "42P01" });
    await migrate(db.sql, MIGRATIONS_DIR);
    expect(await databaseReady(db.sql)).toBe(true);
    await db.sql`DELETE FROM schema_migrations WHERE version = ${LATEST_MIGRATION}`;
    expect(await databaseReady(db.sql)).toBe(false);
  });
});
