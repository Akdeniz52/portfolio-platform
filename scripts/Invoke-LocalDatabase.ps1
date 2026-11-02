param([Parameter(Mandatory)][ValidateSet('Migrate', 'Seed', 'Status', 'Script')][string]$Action)
. "$PSScriptRoot/BackendEnvironment.ps1"
Push-Location (Join-Path $projectRoot 'backend')
try {
    & $sdk restore Portfolio.slnx --locked-mode --configfile NuGet.Config
    if ($LASTEXITCODE -ne 0) { throw 'Restore failed.' }
    & $sdk tool restore --configfile NuGet.Config
    if ($LASTEXITCODE -ne 0) { throw 'EF tool restore failed.' }
    switch ($Action) {
        'Migrate' { & $sdk ef database update --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api }
        'Seed' { & $sdk run --project src/Portfolio.Api --no-restore --no-launch-profile -- --seed }
        'Status' { & $sdk ef migrations list --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api }
        'Script' {
            New-Item -ItemType Directory -Force (Join-Path $projectRoot '.local') | Out-Null
            & $sdk ef migrations script --idempotent --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api --output (Join-Path $projectRoot '.local/migrations.sql')
        }
    }
    if ($LASTEXITCODE -ne 0) { throw "Database action $Action failed." }
} finally { Pop-Location }
