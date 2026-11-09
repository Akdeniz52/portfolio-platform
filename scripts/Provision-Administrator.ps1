$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/BackendEnvironment.ps1"
# This helper always loads the LOCAL .env database. Production uses the published CLI directly.
Write-Host "LOCAL administrator target: 127.0.0.1:$($localSettings.POSTGRES_PORT)/$($localSettings.POSTGRES_DB)"
$previousEnvironment = $env:ASPNETCORE_ENVIRONMENT
try {
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    & $sdk run --project (Join-Path $projectRoot 'backend/src/Portfolio.Api') --configuration Release --no-launch-profile -- --provision-admin
    if ($LASTEXITCODE -ne 0) { throw 'Administrator provisioning failed. Existing accounts are never overwritten.' }
} finally { $env:ASPNETCORE_ENVIRONMENT = $previousEnvironment }
