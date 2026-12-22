"""Emit a first-install SQL transaction for an empty, private Supabase namespace."""
import io
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config


def bootstrap_sql() -> str:
    output = io.StringIO()
    config = Config("alembic.ini", output_buffer=output)
    # Pin the bootstrap baseline. Future upgrades run online via Alembic.
    command.upgrade(config, "9c1d2e3f4a5b", sql=True)
    sql = output.getvalue().strip()
    if not sql.startswith("BEGIN;") or not sql.endswith("COMMIT;"):
        raise ValueError("Expected transactional PostgreSQL DDL")
    return sql.replace("BEGIN;", """BEGIN;
SET LOCAL search_path = practiceflow, extensions;
DO $guard$
BEGIN
  IF current_schema IS DISTINCT FROM 'practiceflow'
     OR has_schema_privilege('anon', 'practiceflow', 'USAGE')
     OR has_schema_privilege('authenticated', 'practiceflow', 'USAGE')
     OR EXISTS (SELECT FROM pg_class WHERE relnamespace = 'practiceflow'::regnamespace)
  THEN
    RAISE EXCEPTION 'Expected a private empty practiceflow schema';
  END IF;
END
$guard$;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
""", 1)


if __name__ == "__main__":
    if Path.cwd().name != "backend":
        sys.exit("Run from backend/")
    sys.stdout.write(bootstrap_sql())
