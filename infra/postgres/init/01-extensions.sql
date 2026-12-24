-- Dental Appointment System — Holiday MVP
-- Owner: DevOps (extension provisioning); DDL ownership: Database Engineer.
-- Runs once, on first initialization of the Postgres data volume
-- (docker-entrypoint-initdb.d), connected to POSTGRES_DB.
-- The Prisma raw-SQL migration must ALSO contain
-- "CREATE EXTENSION IF NOT EXISTS btree_gist;" so CI, staging and production
-- databases created without this init script get the extension too.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Storage is UTC; clinic-local (Asia/Manila) conversion is done in the app.
-- Applied to whichever database this script is connected to (POSTGRES_DB).
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'UTC');
END
$$;
