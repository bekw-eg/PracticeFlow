# Dot-source in a dedicated shell before running Alembic, the API or the worker.
$cli = Join-Path $PSScriptRoot '../frontend/node_modules/.bin/supabase.cmd'
if (!$IsWindows -and $PSVersionTable.PSEdition -eq 'Core') {
    $cli = Join-Path $PSScriptRoot '../frontend/node_modules/.bin/supabase'
}
$localSettings = @{}
Push-Location (Join-Path $PSScriptRoot '..')
try {
    & $cli status -o env | ForEach-Object {
        if ($_ -match '^([A-Z_0-9]+)="(.*)"$') { $localSettings[$matches[1]] = $matches[2] }
    }
    if ($LASTEXITCODE -ne 0) { throw "Start the local Supabase stack first." }
} finally {
    Pop-Location
}
if ($localSettings.API_URL -ne 'http://127.0.0.1:56321' -or
    $localSettings.STORAGE_S3_URL -ne 'http://127.0.0.1:56321/storage/v1/s3' -or
    $localSettings.DB_URL -notmatch '^postgresql://[^@]+@127\.0\.0\.1:56322/postgres$') {
    throw "Expected local PracticeFlow Supabase endpoints."
}
foreach ($key in 'SECRET_KEY','S3_PROTOCOL_REGION','S3_PROTOCOL_ACCESS_KEY_ID','S3_PROTOCOL_ACCESS_KEY_SECRET') {
    if (!$localSettings[$key]) { throw "Missing local Supabase setting $key" }
}
$env:ENV = 'development'
$env:SEED_ON_START = 'false'
$env:DATABASE_URL = $localSettings.DB_URL.Replace('postgresql://','postgresql+psycopg://')
$env:PGOPTIONS = '-c search_path=practiceflow,extensions'
$env:STORAGE_BACKEND = 's3'
$env:S3_ENDPOINT_URL = $localSettings.STORAGE_S3_URL
$env:S3_BUCKET = 'practiceflow-private'
$env:S3_ADDRESSING_STYLE = 'path'
$env:S3_REGION = $localSettings.S3_PROTOCOL_REGION
$env:S3_ACCESS_KEY_ID = $localSettings.S3_PROTOCOL_ACCESS_KEY_ID
$env:S3_SECRET_ACCESS_KEY = $localSettings.S3_PROTOCOL_ACCESS_KEY_SECRET
$env:SUPABASE_SECRET_KEY = $localSettings.SECRET_KEY
