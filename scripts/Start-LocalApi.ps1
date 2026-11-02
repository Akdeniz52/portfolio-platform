. "$PSScriptRoot/BackendEnvironment.ps1"
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:ASPNETCORE_URLS = "http://localhost:$($localSettings.API_PORT)"
$env:AllowedOrigins__0 = "http://localhost:$($localSettings.FRONTEND_PORT)"
& $sdk restore (Join-Path $projectRoot 'backend/Portfolio.slnx') --locked-mode --configfile (Join-Path $projectRoot 'backend/NuGet.Config')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $sdk run --project (Join-Path $projectRoot 'backend/src/Portfolio.Api') --no-restore --no-launch-profile
exit $LASTEXITCODE
