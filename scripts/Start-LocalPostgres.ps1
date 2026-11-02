param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\17\bin')
. "$PSScriptRoot/LocalEnvironment.ps1"
$runtimeMarker = Join-Path $projectRoot '.local/database-runtime'
if ((Test-Path -LiteralPath $runtimeMarker) -and ((Get-Content -LiteralPath $runtimeMarker -Raw).Trim() -eq 'docker')) {
    throw 'Docker PostgreSQL is the active development database. Use docker compose up -d postgres. The native cluster is an offline rollback snapshot; see docs/DATABASE.md before switching.'
}
$pgCtl = Join-Path $PostgresBin 'pg_ctl.exe'
if (-not (Test-Path -LiteralPath $pgCtl)) { throw 'PostgreSQL tools not found. Supply -PostgresBin or use Docker Compose.' }
$localDir = Join-Path $projectRoot '.local'
$dataDir = Join-Path $localDir 'postgres'
New-Item -ItemType Directory -Force -Path $localDir | Out-Null
if (-not (Test-Path -LiteralPath (Join-Path $dataDir 'PG_VERSION'))) {
    $passwordFile = Join-Path $localDir 'postgres-init-password'
    try {
        [System.IO.File]::WriteAllText($passwordFile, $localSettings.POSTGRES_PASSWORD)
        & (Join-Path $PostgresBin 'initdb.exe') -D $dataDir -U $localSettings.POSTGRES_USER --auth=scram-sha-256 --encoding=UTF8 --locale=C --pwfile=$passwordFile
        if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL initialization failed.' }
    } finally {
        if (Test-Path -LiteralPath $passwordFile) { Remove-Item -LiteralPath $passwordFile }
    }
}
& $pgCtl status -D $dataDir *> $null
if ($LASTEXITCODE -ne 0) {
    & $pgCtl start -D $dataDir -l (Join-Path $localDir 'postgres.log') -o "-h 127.0.0.1 -p $($localSettings.POSTGRES_PORT)" -w
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL startup failed; inspect .local/postgres.log.' }
}
$previousPassword = $env:PGPASSWORD
try {
    $env:PGPASSWORD = $localSettings.POSTGRES_PASSWORD
    $pgArgs = @('-h', '127.0.0.1', '-p', $localSettings.POSTGRES_PORT, '-U', $localSettings.POSTGRES_USER)
    $exists = & (Join-Path $PostgresBin 'psql.exe') @pgArgs -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$($localSettings.POSTGRES_DB)'"
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL authentication failed.' }
    if ($exists -ne '1') {
        & (Join-Path $PostgresBin 'createdb.exe') @pgArgs $localSettings.POSTGRES_DB
        if ($LASTEXITCODE -ne 0) { throw 'Database creation failed.' }
    }
} finally { $env:PGPASSWORD = $previousPassword }
Write-Host "Workspace PostgreSQL is ready on 127.0.0.1:$($localSettings.POSTGRES_PORT)."
