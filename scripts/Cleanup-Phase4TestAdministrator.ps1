$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$fixture = Get-Content -LiteralPath (Join-Path $root '.local/phase4-test-admin.json') -Raw | ConvertFrom-Json
# This utility is limited to the unique disposable account created by Phase 4 verification.
if ($fixture.email -notmatch '^phase4-[a-f0-9]{32}@example\.invalid$') { throw 'Not an identified disposable Phase 4 account.' }
$sql = @'
BEGIN;
SELECT count(*) AS legitimate_accounts_preserved FROM "AspNetUsers" WHERE "Email" <> '__FIXTURE__';
DO $$ BEGIN
 IF (SELECT count(*) FROM "AspNetUsers" WHERE "Email" = '__FIXTURE__') <> 1 THEN
  RAISE EXCEPTION 'Expected exactly one identified disposable account';
 END IF;
END $$;
DELETE FROM "AdminSessions" WHERE "UserId" IN (SELECT "Id" FROM "AspNetUsers" WHERE "Email" = '__FIXTURE__');
DELETE FROM "AspNetUsers" WHERE "Email" = '__FIXTURE__';
SELECT count(*) AS remaining_accounts FROM "AspNetUsers";
COMMIT;
'@
$sql.Replace('__FIXTURE__', $fixture.email) | docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1'
if ($LASTEXITCODE -ne 0) { throw 'Cleanup failed; do not assume the account was removed.' }
$response = Invoke-WebRequest -Uri 'http://localhost:3000/api/admin/session' -Method Post -Headers @{ Origin='http://localhost:3000'; 'X-Admin-Request'='1' } -ContentType 'application/json' -Body ($fixture | ConvertTo-Json -Compress) -SkipHttpErrorCheck
if ($response.StatusCode -ne 401) { throw 'Expected removed credentials to be rejected.' }
'Removed disposable account and sessions; old credentials return 401. No portfolio/message records changed.'
