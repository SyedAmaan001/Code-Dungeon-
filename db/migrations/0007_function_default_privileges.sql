-- 0007: functions created later are not executable by everyone (completes 0006).
--
-- PostgreSQL grants EXECUTE on every new function to PUBLIC through a built-in, database-wide
-- default. Migration 0006 revoked it with ALTER DEFAULT PRIVILEGES IN SCHEMA public, but
-- per-schema defaults can only add to the database-wide ones, never take away from them, so
-- that statement had no effect. The form without IN SCHEMA below does take effect.
--
-- It applies to functions created from now on by the role that runs migrations, in any schema
-- of this database. Existing functions are unchanged: earlier migrations revoke PUBLIC on each
-- one. Later migrations must GRANT EXECUTE to code_dungeon_app where the app needs it.

ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
