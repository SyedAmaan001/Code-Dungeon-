/** Is the database reachable, and does it have the schema this build needs? */
import type { Sql } from "./client";

/**
 * The newest file in db/migrations (tests/db/health.test.ts keeps it so). Written here because
 * the SQL files are not part of a deployed build. A newer schema is fine: migrations are
 * additive, so an older build keeps working after a rollback.
 */
export const LATEST_MIGRATION = "0007";

/** False when a migration is missing; throws when the database cannot be reached. */
export async function databaseReady(sql: Sql): Promise<boolean> {
  const [row] = await sql.begin(
    (tx) => tx<{ up: number; migrated: boolean }[]>`
      SELECT 1 AS up,
             EXISTS (SELECT 1 FROM schema_migrations WHERE version = ${LATEST_MIGRATION}) AS migrated`,
  );
  return row?.up === 1 && row.migrated;
}
