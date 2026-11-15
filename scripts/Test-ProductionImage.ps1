$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot '../deploy/rehearsal/guard.mjs') image-tests
exit $LASTEXITCODE
