# Local Supabase integration

Use a dedicated terminal and Docker Desktop. Never point this local workflow at a shared database.
The existing Docker Compose project, FastAPI login, JWT and MFA stay independent.

From the repository root in PowerShell with the backend dependencies installed:

```powershell
npm.cmd --prefix frontend ci
$cli = "./frontend/node_modules/.bin/supabase.cmd"
& $cli start
. ./scripts/use-local-supabase.ps1
Set-Location backend
python -m alembic upgrade head
python -m alembic current --check-heads
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Run the same environment script in a second terminal, change to backend, then run
`python -m app.workers.document_check_worker`. Do not run the default stack on the same ports.
In a separate frontend terminal set `VITE_API_BASE_URL=http://localhost:8000/api/v1` and run
`npm run dev` from frontend. Use localhost:5173. Local Supabase services may listen on all
interfaces. Use a trusted network and stop them with `& $cli stop` from the repository root after testing.

## Ownership and access

The Supabase CLI owns the schema namespace and private bucket configuration. Keep application
tables under Alembic in the private practiceflow schema. The connection search path must be
`practiceflow,extensions`. Never expose this schema via the Data API. The browser should only
use the FastAPI API for application records. No Supabase Auth, Realtime or Edge Functions are needed.
Use `& $cli db schema declarative sync -f change_name --apply` after editing supabase/schemas.
Inspect the resulting migration before considering a hosted deployment.

The API and worker use the private practiceflow-private bucket via the Supabase S3 endpoint
ending in /storage/v1/s3 with path-style addressing. They also need SUPABASE_SECRET_KEY for
exclusive creates via the Storage API. Keep all database and storage credentials server-side.
The local helper takes them from CLI status for the current process only. Do not commit CLI output.
The S3 compatibility layer may accept a duplicate conditional PUT. Exclusive creates therefore
use the object API with overwrite disabled. Ordinary uploads, downloads and deletes use S3.

## Hosted setup

Only after approval, use a clean target. Preview the namespace migration with
`supabase db push --remote --dry-run --skip-vault` before `supabase db push --remote --skip-vault --yes`.
The bucket is declared in config.toml. Use `supabase seed buckets --remote` on an empty project.
Review `supabase config diff` separately and keep unrelated Auth and API settings unchanged.

For the first install only, run `python scripts/supabase_bootstrap.py > bootstrap.sql`
from backend in a UTF-8 shell. Review the generated SQL before running it with
`supabase db query --remote --file bootstrap.sql` from the linked project (adjust the path).
It creates the pinned Alembic baseline in a single transaction, requires an empty namespace,
and refuses access from the anon and authenticated roles. Never run the bootstrap over existing records.
Keep the generated file outside Git. Verify the version with Alembic before any further upgrades.

Set DATABASE_URL to a server-only postgresql+psycopg URL using a direct or session connection
with TLS. Set PGOPTIONS to `-c search_path=practiceflow,extensions` for migration, API and worker.
Use S3_ENDPOINT_URL, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION, S3_BUCKET,
S3_ADDRESSING_STYLE=path, STORAGE_BACKEND=s3 and SUPABASE_SECRET_KEY on the server.
The public React site continues to use VITE_API_BASE_URL. It never receives these credentials.
Existing deployments using other S3 providers may leave SUPABASE_SECRET_KEY unset.

Before rollout, verify a consistent PostgreSQL and Storage backup. On failure restore a verified
copy and prior images. Do not drop a schema or bucket to roll back. A static frontend still
requires a reachable FastAPI service, Redis and the document worker.
