# Shared by local PowerShell commands. Only the six documented local keys are accepted.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$localSettings = @{}
foreach ($line in Get-Content -LiteralPath (Join-Path $projectRoot '.env')) {
    if ($line -match '^(POSTGRES_DB|POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_PORT|API_PORT|FRONTEND_PORT)=(.*)$') {
        $localSettings[$matches[1]] = $matches[2].Trim()
    }
}
foreach ($key in @('POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_PORT', 'API_PORT', 'FRONTEND_PORT')) {
    if (-not $localSettings[$key]) { throw "Missing $key in .env. Run Initialize-LocalEnvironment.ps1 first." }
}
foreach ($key in @('POSTGRES_DB', 'POSTGRES_USER')) {
    if ($localSettings[$key] -notmatch '^[a-z][a-z0-9_]{0,62}$') { throw "Invalid local $key identifier." }
}
if ($localSettings.POSTGRES_PASSWORD -notmatch '^[A-Za-z0-9_-]{24,}$') {
    throw 'Use a local password of at least 24 letters, digits, underscores or hyphens (initializer generates one).'
}
foreach ($key in @('POSTGRES_PORT', 'API_PORT', 'FRONTEND_PORT')) {
    $value = 0
    if (-not [int]::TryParse($localSettings[$key], [ref]$value) -or $value -lt 1 -or $value -gt 65535) {
        throw "Invalid port: $key."
    }
}
