$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot '../deploy/rehearsal/guard.mjs') cleanup-admin
exit $LASTEXITCODE
