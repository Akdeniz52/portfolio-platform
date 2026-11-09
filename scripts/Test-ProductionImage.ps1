param([string]$Image = 'portfolio-api:phase6a')
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/LocalEnvironment.ps1"
$dockerCommand = (Get-Command docker -ErrorAction Stop).Source
$network = 'abdullah-portfolio_default'
$container = 'portfolio-phase6a-' + [Guid]::NewGuid().ToString('N')
$keys = @('ConnectionStrings__DefaultConnection', 'AdminGateway__Key', 'AllowedOrigins__0', 'PORT')
$previous = @{}
foreach ($key in $keys) { $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }
$count = 0
function Check([bool]$Condition, [string]$Label) {
    if (-not $Condition) { throw "Failed: $Label (response/configuration values suppressed)." }
    $script:count++
    Write-Host "PASS: $Label"
}
function Request([string]$Path, [hashtable]$Headers = @{}) {
    Invoke-WebRequest -Uri ($script:base + $Path) -Headers $Headers -SkipHttpErrorCheck -TimeoutSec 20
}
function Start-TestContainer {
    $id = & $dockerCommand run -d --name $container --network $network --read-only --tmpfs /tmp -p '127.0.0.1::8097' -p '127.0.0.1::8080' -e ConnectionStrings__DefaultConnection -e AdminGateway__Key -e AllowedOrigins__0 -e PORT $Image
    if ($LASTEXITCODE -ne 0) { throw 'Test container could not start.' }
}
function Remove-TestContainer {
    & $dockerCommand rm -f $container *> $null
}
function Await-Health([int]$ContainerPort) {
    $binding = (& $dockerCommand port $container "$ContainerPort/tcp").Trim()
    if ($LASTEXITCODE -ne 0 -or $binding -notmatch '^127\.0\.0\.1:\d+$') { throw 'Unexpected test port binding.' }
    $script:base = "http://$binding"
    for ($i = 0; $i -lt 30; $i++) {
        try { if ((Request '/health').StatusCode -eq 200) { return } } catch { }
        Start-Sleep -Milliseconds 500
    }
    throw 'Test image did not become live.'
}
function Rejected-Startup([string]$Key, [string]$Value, [string]$Expected) {
    $saved = [Environment]::GetEnvironmentVariable($Key, 'Process')
    try {
        [Environment]::SetEnvironmentVariable($Key, $Value, 'Process')
        Start-TestContainer
        for ($i = 0; $i -lt 30; $i++) {
            $running = & $dockerCommand inspect --format '{{.State.Running}}' $container
            if ($running -eq 'false') { break }
            Start-Sleep -Milliseconds 200
        }
        $exitCode = & $dockerCommand inspect --format '{{.State.ExitCode}}' $container
        $logs = (& $dockerCommand logs $container 2>&1 | Out-String)
        Check ($running -eq 'false' -and $exitCode -ne '0' -and $logs.Contains($Expected)) "reject invalid/missing $Key"
    } finally {
        Remove-TestContainer
        [Environment]::SetEnvironmentVariable($Key, $saved, 'Process')
    }
}
try {
    # Existing database is only read, with PostgreSQL enforcing transaction read-only mode.
    $env:ConnectionStrings__DefaultConnection = "Host=postgres;Port=5432;Database=$($localSettings.POSTGRES_DB);Username=$($localSettings.POSTGRES_USER);Password=$($localSettings.POSTGRES_PASSWORD);Maximum Pool Size=10;Timeout=3;Command Timeout=3;Options=-c default_transaction_read_only=on"
    $env:AdminGateway__Key = 'a' * 64 # Disposable local test value, never a production secret.
    $env:AllowedOrigins__0 = 'https://portfolio.example.invalid'
    $env:PORT = '8097'
    $startup = [Diagnostics.Stopwatch]::StartNew()
    Start-TestContainer
    Await-Health 8097
    $startup.Stop()
    Write-Host "Local container create-to-liveness: $($startup.ElapsedMilliseconds) ms (not a cloud cold-start measurement)."
    Check ((Request '/health').StatusCode -eq 200) 'dynamic PORT and 0.0.0.0 binding'
    Check ((Request '/health/ready').StatusCode -eq 200) 'read-only PostgreSQL readiness'
    foreach ($lang in @('en', 'tr')) { Check ((Request "/api/profile?lang=$lang").StatusCode -eq 200) "public API $lang" }
    $admin = Request '/api/admin/dashboard'
    Check ($admin.StatusCode -eq 401 -and $admin.Headers['Cache-Control'] -match 'no-store') 'unauthenticated administration denied and uncached'
    Check ('nosniff' -in (Request '/health').Headers['X-Content-Type-Options']) 'security header'
    Check ($env:AllowedOrigins__0 -in (Request '/api/profile' @{ Origin = $env:AllowedOrigins__0 }).Headers['Access-Control-Allow-Origin']) 'exact production CORS origin'
    Check (-not (Request '/api/profile' @{ Origin = 'http://localhost:3000' }).Headers.ContainsKey('Access-Control-Allow-Origin')) 'localhost CORS denied'
    Check ((Request '/openapi/v1.json').StatusCode -eq 404) 'development OpenAPI excluded'
    $uid = & $dockerCommand exec $container id -u
    Check ($uid -ne '0') 'runtime is non-root'
    & $dockerCommand exec $container sh -c 'test ! -d /usr/share/dotnet/sdk && test ! -f /app/appsettings.Development.json'
    Check ($LASTEXITCODE -eq 0) 'SDK and development settings excluded'
    & $dockerCommand stats --no-stream --format 'Local memory snapshot: {{.MemUsage}}' $container
    & $dockerCommand stop --time 10 $container *> $null
    $exitCode = & $dockerCommand inspect --format '{{.State.ExitCode}}' $container
    Check ($exitCode -eq '0') 'graceful SIGTERM shutdown'
    Remove-TestContainer
    $env:PORT = $null
    Start-TestContainer
    Await-Health 8080
    Check ((Request '/health').StatusCode -eq 200) 'fallback port 8080'
    Remove-TestContainer
    $env:PORT = '8097'
    Rejected-Startup 'PORT' 'not-a-port' 'PORT must be an integer'
    Rejected-Startup 'ConnectionStrings__DefaultConnection' '' 'Set ConnectionStrings__DefaultConnection'
    Rejected-Startup 'AdminGateway__Key' '' 'Production requires AdminGateway__Key'
    Rejected-Startup 'AllowedOrigins__0' 'http://localhost:3000' 'Production requires explicit'
    $env:ConnectionStrings__DefaultConnection = 'Host=127.0.0.1;Port=1;Database=unavailable;Username=unavailable;Timeout=1;Command Timeout=1'
    Start-TestContainer
    Await-Health 8097
    Check ((Request '/health').StatusCode -eq 200) 'liveness independent of unavailable database'
    $ready = Request '/health/ready'
    Check ($ready.StatusCode -eq 503 -and $ready.Content -match 'unavailable' -and $ready.Content -notmatch 'Host=|Username=') 'unavailable readiness is sanitized 503'
    Remove-TestContainer
    # Wrong confirmation must abort before connecting, even to this unavailable database.
    $output = ('wrong-target' | & $dockerCommand run --rm -i --read-only --tmpfs /tmp -e ConnectionStrings__DefaultConnection -e AdminGateway__Key -e AllowedOrigins__0 $Image --provision-admin 2>&1 | Out-String)
    Check ($LASTEXITCODE -ne 0 -and $output.Contains('Database confirmation did not match')) 'production provisioning rejects wrong target before database access'
    Write-Host "Production image checks: $count passed. No application data written."
} finally {
    Remove-TestContainer
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process') }
}
