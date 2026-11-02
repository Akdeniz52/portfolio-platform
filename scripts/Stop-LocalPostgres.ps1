param([string]$PostgresBin = 'C:\Program Files\PostgreSQL\17\bin')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
& (Join-Path $PostgresBin 'pg_ctl.exe') stop -D (Join-Path $root '.local/postgres') -m fast -w
if ($LASTEXITCODE -ne 0) { throw 'Could not stop the workspace PostgreSQL cluster.' }
