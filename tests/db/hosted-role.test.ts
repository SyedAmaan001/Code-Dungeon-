/**
 * Migration 0008 (risk R-44): on a managed host the migrating role is not a superuser and holds
 * code_dungeon_app with ADMIN but not SET, as measured on Supabase (PostgreSQL 17) on
 * 25 December 2026. The migrations must leave it able to run SET LOCAL ROLE code_dungeon_app.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createSql, type Sql } from "@/db/client";
import { migrate } from "@/db/migrate";
import { createTestDatabase, describeDb, MIGRATIONS_DIR, type TestDatabase } from "../support/db";

describeDb("a managed host's non-superuser owner (migration 0008)", () => {
  const owner = `cd_host_${randomBytes(6).toString("hex")}`;
  const password = randomBytes(16).toString("hex");
  let db: TestDatabase;
  let hosted: Sql;

  const switchRole = () =>
    hosted.begin(async (tx) => {
      await tx`SET LOCAL ROLE code_dungeon_app`;
      const [row] = await tx<{ role: string }[]>`SELECT current_user AS role`;
      return row!.role;
    });

  beforeAll(async () => {
    db = await createTestDatabase({ migrate: false });
    // Another test file may create the shared role at the same moment.
    await db.sql.unsafe(`
      DO $$ BEGIN
        CREATE ROLE code_dungeon_app NOLOGIN;
      EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
      END $$;
      CREATE ROLE ${owner} LOGIN CREATEROLE NOSUPERUSER PASSWORD '${password}';
      GRANT code_dungeon_app TO ${owner} WITH ADMIN TRUE, SET FALSE, INHERIT FALSE;`);
    const url = new URL(db.url);
    await db.sql.unsafe(`ALTER DATABASE ${url.pathname.slice(1)} OWNER TO ${owner}`);
    url.username = owner;
    url.password = password;
    hosted = createSql({ url: url.toString(), max: 1 });
  });

  afterAll(async () => {
    await hosted?.end();
    // The role owns only this database's objects, so both go together.
    await db.sql.unsafe(`REASSIGN OWNED BY ${owner} TO CURRENT_USER; DROP OWNED BY ${owner}`);
    await db.sql.unsafe(`DROP ROLE ${owner}`);
    await db.drop();
  });

  it("cannot switch to the application role before the migrations, and can after", async () => {
    await expect(switchRole()).rejects.toMatchObject({ code: "42501" });
    await migrate(hosted, MIGRATIONS_DIR);
    expect(await switchRole()).toBe("code_dungeon_app");
  });

  it("is granted the switch only, not the application role's rights", async () => {
    const [row] = await hosted<{ can_switch: boolean; inherits: boolean }[]>`
      SELECT pg_has_role(current_user, 'code_dungeon_app', 'SET') AS can_switch,
             pg_has_role(current_user, 'code_dungeon_app', 'USAGE') AS inherits`;
    expect(row).toEqual({ can_switch: true, inherits: false });
  });
});
