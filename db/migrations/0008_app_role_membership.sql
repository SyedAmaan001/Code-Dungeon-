-- 0008: let the role that runs migrations switch to code_dungeon_app (risk R-44).
--
-- The server connects as the migrating role and runs every transaction after
-- SET LOCAL ROLE code_dungeon_app. A superuser (local, CI) may always do that. On a managed host
-- such as Supabase the migrating role is not a superuser, and since PostgreSQL 16 creating a
-- role gives its creator ADMIN on it but not SET, so the switch is refused.
--
-- Grants SET only: without INHERIT the connecting role gains no rights of code_dungeon_app
-- until it switches. Nothing happens where the switch is already allowed. The two grants are
-- separate because WITH SET and the 'SET' privilege check do not exist before PostgreSQL 16.

DO $$
BEGIN
  IF current_setting('server_version_num')::integer >= 160000 THEN
    IF NOT pg_has_role(current_user, 'code_dungeon_app', 'SET') THEN
      EXECUTE format('GRANT code_dungeon_app TO %I WITH SET TRUE, INHERIT FALSE', current_user);
    END IF;
  ELSIF NOT pg_has_role(current_user, 'code_dungeon_app', 'MEMBER') THEN
    EXECUTE format('GRANT code_dungeon_app TO %I', current_user);
  END IF;
END
$$;
