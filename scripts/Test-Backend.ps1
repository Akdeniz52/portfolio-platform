. "$PSScriptRoot/BackendEnvironment.ps1"
# The fixture only accepts loopback PostgreSQL and creates/drops its own random test databases.
$env:PORTFOLIO_TEST_POSTGRES = $env:ConnectionStrings__DefaultConnection
& $sdk restore (Join-Path $projectRoot 'backend/Portfolio.slnx') --locked-mode --configfile (Join-Path $projectRoot 'backend/NuGet.Config')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $sdk test (Join-Path $projectRoot 'backend/Portfolio.slnx') --configuration Release --no-restore --logger 'trx;LogFileName=phase-2.trx' --results-directory (Join-Path $projectRoot '.local/test-results')
exit $LASTEXITCODE
