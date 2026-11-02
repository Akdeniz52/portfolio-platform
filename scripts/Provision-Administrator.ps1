$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/BackendEnvironment.ps1"
# Explicit interactive local provisioning; no secrets are passed as command-line arguments.
& $sdk run --project (Join-Path $projectRoot 'backend/src/Portfolio.Api') --configuration Release --no-launch-profile -- --provision-admin
if ($LASTEXITCODE -ne 0) { throw 'Administrator provisioning failed. Existing accounts are never overwritten.' }
