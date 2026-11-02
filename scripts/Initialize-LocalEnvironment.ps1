$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $root '.env'
if (-not (Test-Path -LiteralPath $envFile)) {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $password = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
    $template = Get-Content -LiteralPath (Join-Path $root '.env.example') -Raw
    $template.Replace('POSTGRES_PASSWORD=', "POSTGRES_PASSWORD=$password") |
        Set-Content -LiteralPath $envFile -Encoding utf8
    Write-Host 'Created ignored .env with a random local database password.'
} else {
    Write-Host 'Existing .env preserved.'
}
$frontendEnv = Join-Path $root 'frontend/.env.local'
if (-not (Test-Path -LiteralPath $frontendEnv)) {
    Copy-Item -LiteralPath (Join-Path $root 'frontend/.env.example') -Destination $frontendEnv
}
$settings = Get-Content -LiteralPath $envFile -Raw
$gatewayLine = [regex]::Match($settings, '(?m)^ADMIN_GATEWAY_KEY=([^\r\n]*)')
if (-not $gatewayLine.Success -or [string]::IsNullOrWhiteSpace($gatewayLine.Groups[1].Value)) {
    $gatewayBytes = New-Object byte[] 32
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($gatewayBytes) } finally { $generator.Dispose() }
    $gateway = [BitConverter]::ToString($gatewayBytes).Replace('-', '').ToLowerInvariant()
    if ($gatewayLine.Success) { $settings = [regex]::Replace($settings, '(?m)^ADMIN_GATEWAY_KEY=[^\r\n]*', "ADMIN_GATEWAY_KEY=$gateway") }
    else { $settings += "`nADMIN_GATEWAY_KEY=$gateway`n" }
    [IO.File]::WriteAllText($envFile, $settings)
} else { $gateway = $gatewayLine.Groups[1].Value }
$frontendSettings = Get-Content -LiteralPath $frontendEnv -Raw
if ($frontendSettings -notmatch '(?m)^ADMIN_APP_ORIGIN=') { $frontendSettings += "`nADMIN_APP_ORIGIN=http://localhost:3000`n" }
if ($frontendSettings -match '(?m)^ADMIN_GATEWAY_KEY=') { $frontendSettings = [regex]::Replace($frontendSettings, '(?m)^ADMIN_GATEWAY_KEY=[^\r\n]*', "ADMIN_GATEWAY_KEY=$gateway") }
else { $frontendSettings += "`nADMIN_GATEWAY_KEY=$gateway`n" }
[IO.File]::WriteAllText($frontendEnv, $frontendSettings)
Write-Host 'Local server-only gateway configuration ready; secret values not printed.'
