. "$PSScriptRoot/LocalEnvironment.ps1"
$sdk = Join-Path $projectRoot '.tools/dotnet/dotnet.exe'
if (Test-Path -LiteralPath $sdk) {
    $env:DOTNET_ROOT = Join-Path $projectRoot '.tools/dotnet'
    $env:PATH = $env:DOTNET_ROOT + [System.IO.Path]::PathSeparator + $env:PATH
} else { $sdk = 'dotnet' }
$env:DOTNET_CLI_HOME = Join-Path $projectRoot '.local/dotnet-home'
$env:NUGET_PACKAGES = Join-Path $projectRoot '.cache/nuget'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:AdminGateway__Key = $localSettings.ADMIN_GATEWAY_KEY
$env:ConnectionStrings__DefaultConnection = "Host=127.0.0.1;Port=$($localSettings.POSTGRES_PORT);Database=$($localSettings.POSTGRES_DB);Username=$($localSettings.POSTGRES_USER);Password=$($localSettings.POSTGRES_PASSWORD);Maximum Pool Size=10;Timeout=3;Command Timeout=3"
