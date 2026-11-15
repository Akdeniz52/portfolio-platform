$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot '../deploy/rehearsal/guard.mjs') backend-tests
exit $LASTEXITCODE
