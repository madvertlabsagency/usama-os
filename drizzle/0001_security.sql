-- Founder OS security layer: application role, Row Level Security, search indexes.
-- Works on vanilla PostgreSQL 15+ and on Supabase (where it also locks out the
-- public `anon` / `authenticated` PostgREST roles, which this app never uses).

-- 1. Application role. Every request runs `SET LOCAL ROLE founder_app` inside a
--    transaction after setting `app.user_id`, so RLS applies to all app queries.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'founder_app') THEN
    CREATE ROLE founder_app NOLOGIN NOBYPASSRLS;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  EXECUTE format('GRANT founder_app TO %I', current_user);
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Could not grant founder_app to %: %', current_user, SQLERRM;
END $$;
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO founder_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO founder_app;
--> statement-breakpoint
-- 2. Idempotent security finaliser. Every future migration that adds tables must
--    end with `SELECT app.finalize_security();`.
CREATE OR REPLACE FUNCTION app.finalize_security() RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  r record;
BEGIN
  -- RLS on every table in public.
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    -- Lock out Supabase's PostgREST roles if they exist.
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon', r.tablename);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', r.tablename);
    END IF;
  END LOOP;

  -- Owner-isolation policy on every table that has owner_id.
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'owner_id' AND t.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO founder_app', r.table_name);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = r.table_name AND policyname = 'owner_isolation'
    ) THEN
      EXECUTE format(
        'CREATE POLICY owner_isolation ON public.%I FOR ALL TO founder_app USING (owner_id = app.current_user_id()) WITH CHECK (owner_id = app.current_user_id())',
        r.table_name
      );
    END IF;
  END LOOP;

  -- users: the app role may read/update only its own row (never the password hash path is used via app role).
  GRANT SELECT, UPDATE ON public.users TO founder_app;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'self_access') THEN
    CREATE POLICY self_access ON public.users FOR ALL TO founder_app
      USING (id = app.current_user_id()) WITH CHECK (id = app.current_user_id());
  END IF;

  -- sessions, auth_attempts, cron_runs: no app-role access at all (auth code uses the base connection).
  REVOKE ALL ON public.sessions, public.auth_attempts, public.cron_runs FROM founder_app;
END $$;
--> statement-breakpoint
SELECT app.finalize_security();
--> statement-breakpoint
-- 3. Full-text search (used by global search and founder-memory retrieval).
CREATE INDEX IF NOT EXISTS memory_records_fts ON memory_records
  USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tasks_fts ON tasks
  USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(notes, '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS notes_fts ON notes
  USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(body, '')));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS learning_concepts_fts ON learning_concepts
  USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(notes, '')));
