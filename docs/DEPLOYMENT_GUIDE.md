# Portfolio Web — manuel deployment ve DevOps rehberi

**Phase 6B · 12 Kasım 2026 · Türkçe.** Bu belge sahibinin ileride kendisinin yapacağı işlemleri anlatır. Buradaki push, hesap/kaynak oluşturma, deployment, migration, seed, admin ve CI etkinleştirme işlemleri **uygulanmadı**. Phase 6C başlamadı. Komutların belgelenmesi, çalıştırıldıkları anlamına gelmez.

22 Kasım 2026 kaynak uzlaştırması: V1 uygulama tabanı `92a350bd3329e6cda181dfcac79c72d776e2cb93`; [mimari kararları](DEPLOYMENT_ARCHITECTURE.md), [6A](PHASE_6A_VERIFICATION.md), [6B](PHASE_6B_VERIFICATION.md), [rate-limit incelemesi](PHASE_6C_06B_3_REVIEW.md) ve [entegre cache kanıtı](PHASE_6C_07B_2C_VERIFICATION.md). Yerel production kanıtları gerçek Vercel/Render ingress, cold start veya dağıtık CDN davranışını doğrulamaz. HMR, eksik manuel browser/a11y, ölçülmemiş CWV ve tarihsel development advisory kayıtları ayrı sınırlardır.

## 0. V1 adayını mevcut çalışmadan ayırma

Owner ilk V1 kapsamından altı bekleyen dosyayı çıkardı: Mersin seed/test,
public layout/global CSS/PointerGlow ve development-generated next-env farkı.
Dosyalar silinmez veya stash/reset edilmez. Untracked 6C-08 readiness raporu da
ana çalışma ağacında korunur; o raporun kapsam önerisi yerine bu seçim geçerlidir.

Hazırlanan detached worktree: repository köküne göre
`.local/releases/v1-92a350b`. İçinde yalnız baseline'ın 257 tracked dosyası var;
private env, node_modules, build çıktısı veya WIP kopyalanmadı. Bu bölümün güncel
rehberini ana depodan okuyun; detached aday kendi tarihsel belgelerini içerir.
Dokümantasyon commit'i uygulama adayının kimliğini değiştirmez.

Owner PowerShell'de **ana repository kökünden**, herhangi bir build öncesi:

```powershell
$v1Baseline = '92a350bd3329e6cda181dfcac79c72d776e2cb93'
$v1Candidate = Join-Path (Get-Location) '.local/releases/v1-92a350b'
git -C $v1Candidate rev-parse HEAD
git -C $v1Candidate status --porcelain=v1 --untracked-files=all
if ((git -C $v1Candidate rev-parse HEAD) -cne $v1Baseline) { throw 'Yanlış aday commit' }
if (git -C $v1Candidate status --porcelain=v1 --untracked-files=all) { throw 'Aday çalışma ağacı temiz değil' }
git -C $v1Candidate symbolic-ref -q HEAD
if ($LASTEXITCODE -ne 1) { throw 'Detached HEAD bekleniyordu' }
# Beklenenler: tam hash yukarıdakiyle aynı; status boş;
# symbolic-ref çıktı yok / exit 1 = detached (bu komutta beklenen sonuç).
```

Hash/status farklıysa durun; owner'ın WIP ağacını taşımayın. Worktree zaten
hazırdır, komutu tekrar oluşturmayın. Yeni konum gerekirse ancak boş ve doğrulanmış
hedefte `git worktree add --detach <yeni-hedef> <tam-baseline-hash>` kullanılır;
`--force`, branch switch, reset veya otomatik cleanup yok. `.local` ignored'dur
ama aday repository dosyaları Git worktree üzerinden baseline'a bağlıdır.

**Build yapılmadı.** Önceki yerel provalar korunmuş WIP'li snapshot içeriyordu;
bu temiz adayın production build'i geçmiş sayılmaz. Owner daha sonra onayladığında
kurulum/build işlemlerini bu adaydan yürütür ve artifact'in commit'ini kaydeder.
GitHub'a yalnız seçili commit'lerin yayınlandığını, Render/Vercel'in de tam bu
commit'i seçtiğini kontrol eder; otomatik main HEAD seçimi farklı dokümantasyon
commit'i seçebilir. Hesap/remote/push/deployment işlemleri burada yapılmadı.

## 1. Nasıl kullanılmalı ve hangi araçlar gerekli?

Adımları sırayla okuyun. Komutlar **PowerShell 7** içindir; SQL/psql ayrıca işaretlenir. `<...>` ve `YOUR-...` placeholder'dır. Her komutu tek tek çalıştırın; hata varsa devam etmeyin. Secret'ı komut metnine yazmayın; terminal transcript, ekran kaydı ve paylaşılmış bilgisayar kullanmayın. Bu proje OneDrive altında olduğundan özel production yedeklerini repo dışında, senkronize edilmeyen ve erişimi kısıtlı klasörde tutun.

Gerekli araçlar: Git, Node.js 22, .NET SDK 10, PostgreSQL 17 istemcileri (`psql`, `pg_dump`, `pg_restore`), Linux container destekli Docker Desktop. Neon'da PostgreSQL 17 seçeneğini doğrulayın; daha yeni sunucu seçerseniz uygun istemci/pg_dump sürümü ve uyumluluk ayrıca kontrol edilir. Kurulumları sahibi yapar. Repo kökünde:

```powershell
git rev-parse --show-toplevel
git status --short
git branch --show-current
git log -3 --oneline
git --version
node --version
dotnet --version
psql --version
pg_dump --version
pg_restore --version
docker version
```

İncelenen branch `main`. `global.json` .NET 10 SDK seçimini belirler. `dotnet` PATH'te yoksa bu çalışma alanındaki `.tools/dotnet/dotnet.exe` kullanılabilir; başka klonda varlığını varsaymayın. Eksik araç/sürümü düzeltin; yerel PostgreSQL volume'ünü değiştirmeyin.

## 2. Mimari ve isteğin yolculuğu

```mermaid
flowchart TD
    B[Ziyaretçinin tarayıcısı] -->|HTTPS sayfa isteği| V[Vercel Next.js]
    B -->|Aynı origin admin isteği ve HttpOnly cookie| F[Vercel Next.js BFF]
    V -->|Server-side public GET ve cache| A[Render ASP.NET Core API]
    F -->|HTTPS bearer token; login gateway secret| A
    B -->|Contact POST ve explicit CORS| A
    A -->|Npgsql ve doğrulanan TLS| N[(Neon PostgreSQL)]
```

Vercel HTML/JS/CSS yanında Server Components ve route handler'ları çalıştırır. Render validation, iş kuralları ve authorization'ı uygular. Neon içerik, özel mesaj, Identity kullanıcıları ve session hash'lerini kalıcı saklar. API restart'ı bu kayıtları silmez.

Vercel ve Render URL'leri public HTTPS adresleridir. `API_INTERNAL_BASE_URL` ismi özel ağ anlamına gelmez: Vercel sunucusunun public Render URL'sidir; `http://api:8080` yalnızca yerel Compose DNS'idir. Neon connection string'i browser'a gitmez. Admin cookie sadece Vercel host'una aittir; BFF token'ı server-to-server API'ye gönderir. Ortak parent domain gerekmez. Yetki her korumalı API isteğinde kontrol edilir; UI gizlemek yetkilendirme değildir. Public contact form doğrudan API'ye gider, dolayısıyla CORS gerekir. Mesaj PostgreSQL'e kaydolur; otomatik bildirim e-postası servisi yoktur.

## 3. İlk URL'ler yokken güvenli kurulum sırası

Production API boş/localhost origin'i; Vercel preflight eksik, HTTP ve placeholder URL'leri reddeder. Bu kontrolleri kapatmayın.

1. GitHub güvenlik incelemesi ve owner push'u (§4).
2. Neon DB/schema/runtime rolü ve incelenmiş başlangıç içerikleri (§5–7).
3. Render servis kaydını oluşturup atanan URL'yi öğrenin (§9). Vercel origin'i yoksa `AllowedOrigins__0` eksik kalır; ilk uygulama başlangıcının configuration error ile durması beklenir. Bu başarı değildir.
4. Vercel projesini import edin (§10). Domain bilinmiyorsa eksik env nedeniyle ilk build'in durmasına izin verin; Settings → Domains'teki **atanmış sabit production origin'i** okuyun. Hash'li deployment/preview URL'sini kullanmayın.
5. İki gerçek URL elde edilince §8 matrisini doldurun. SITE_URL = ADMIN_APP_ORIGIN = Render AllowedOrigins__0; iki API URL'si aynı Render origin. Gateway anahtarları aynı olmalı.
6. Render'ı manuel deploy edip health/readiness'i doğrulayın; Vercel'i final env ile yeniden build/deploy edin; gerçek origin'den CORS/login kontrol edin.

**Owner panelinde doğrulanacak:** başarısız ilk build'den sonra domain gösterimi/ataması hesap ve UI'ye bağlıdır; burada hesaba girilerek denenmedi. Proje kaydında URL yoksa güncel sağlayıcı domain/project akışını kullanın; tahmin etmeyin, gerekirse destek alın. Geçici wildcard CORS, uydurma origin, localhost veya `Development` ile hatayı bypass etmeyin. Son kontrol: production env'de placeholder ve yerel adres kalmamalı.

## 4. GitHub'a mevcut geçmişi owner yayınlar

### 4.1 Güvenlik kapısı

- [ ] `.gitignore`: özel env, `.local/`, build/test artifact'ları ve DB yedekleri dışlanmış.
- [ ] Daha önce track edilen secret dosyası yok; ignore geçmişi temizlemez.
- [ ] Gerçek parola/token/DB URL'si, session/cookie, admin kimliği, owner'ın özel e-posta/telefonu, private asset/CV yok.
- [ ] HAR, screenshot, fixture, yedek ve kaynak geçmişi incelenmiş.
- [ ] Git yazar/committer metadata'sı noreply; global Git ayarı değişmiyor.

Public görünürlük commit geçmişini de açar. Private repo secret kasası değildir; ilk review için private seçip sonradan public yapmadan tekrar inceleyebilirsiniz. Değerleri yazdırmayan başlangıç kontrolleri:

```powershell
git status --short
git diff --stat
git check-ignore .env frontend/.env.local .local/phase6a-migrations.sql
$tracked = git ls-files
$tracked | Where-Object { ($_ -match '(^|/)(\.local|node_modules|\.next|bin|obj)/|\.(dump|backup|bak)$|(^|/)\.env') -and ($_ -notmatch '(^|/)\.env\.example$') }
git grep -I -l -E 'BEGIN .*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}'
$unexpected = @(git log --all --format='%ae%n%ce' | Sort-Object -Unique | Where-Object { $_ -notmatch '@users\.noreply\.github\.com$' })
"Noreply olmayan metadata sayısı: $($unexpected.Count)"
```

`git grep -l` yalnızca dosya adını gösterir; eşleşme yoksa exit 1 normaldir. Bu desen tüm private verileri yakalamaz. Bilinen özel değerleri gizli input'tan alan, yalnızca dosya/commit kimliği raporlayan yerel tarama ve asset incelemesiyle tamamlayın. `.local/review-staged.mjs` ve `.local/phase6a-review.mjs` bu bilgisayara özel ignore edilmiş araçlardır; yeni klonda var olduklarını varsaymayın, private baseline'ı commit etmeyin. Geçmişte sır bulunursa push'u durdurun ve sırrı iptal edin; history rewrite burada otomatik bir çözüm değildir, ayrı onaylı kurtarma gerekir.

### 4.2 Repo oluşturma ve push

**Nerede:** GitHub web → New repository. Örnek ad `portfolio-web`; görünürlüğü sahibi seçer. README/.gitignore/license ile initialize etmeyin: remote'da ayrı başlangıç commit'i oluşturup çakışabilir. Oluşturulan boş repo'nun HTTPS URL'sini alın; URL'ye PAT/parola eklemeyin, Git Credential Manager veya önceden doğrulanmış SSH kullanın.

Bu depoda Git zaten var. `git init` yeni Git deposunu başlatır; **tekrar init veya gereksiz initial commit yapmayın**. `status` değişiklikleri, `branch` dalı, `remote` uzak bağlantı adlarını gösterir. `origin` geleneksel takma addır; `push` commit'leri o uzak depoya gönderir.

```powershell
git branch --show-current
git remote
# Sadece origin YOKSA aşağıdaki add komutu:
$repositoryUrl = Read-Host 'GitHub üzerinde oluşturduğunuz boş repo HTTPS URL adresi'
git remote add origin $repositoryUrl
if ($LASTEXITCODE -ne 0) { throw 'Remote eklenemedi; mevcut kayıtları inceleyin.' }
git remote get-url origin
# Branch gerçekten main ise; farklıysa doğru mevcut dalı kullanın.
git push --set-upstream origin main
if ($LASTEXITCODE -ne 0) { throw 'Push başarısız; force kullanmayın.' }
```

Origin varsa add satırını atlayın; owner/repo/host'u inceleyin, otomatik değiştirmeyin. `--set-upstream`, main ile origin/main ilişkisini kaydeder. Başarı: GitHub'da eski commit geçmişi ve frontend/backend/docs görünür; env/yedek görünmez. Authentication hatasında credential yöneticisini düzeltin. Non-fast-forward'da remote geçmişini inceleyin; force, hard reset veya kör unrelated-history merge yapmayın. [GitHub resmi akış](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github).

## 5. Neon database ve güvenli hedef seçimi

### 5.1 Owner'ın panel adımları

1. Neon hesabını kendiniz açın; Free plan/limitlerini okuyup proje oluşturun. Trial/paid seçimini ayrıca kontrol edin.
2. Region'ı Render'a yakın seçin; aynı region adlarının mevcut olduğunu varsaymayın. PostgreSQL 17 seçeneğini doğrulayın.
3. Project yönetim grubu; database SQL alanı; branch ayrı veri geçmişi/endpoint olabilir; role DB yetki kimliğidir. Production branch/database/role seçimini özel dağıtım notunuza kaydedin.
4. Connect'te branch + database + role seçin. **Direct endpoint** ve .NET formatını alın. Parolayı parola yöneticisinde saklayın; connection string screenshot'ı paylaşmayın.

Başlangıç: tek API için direct Neon endpoint + mevcut Npgsql havuzu. Pooled endpoint PgBouncer ekler; migration/backup'ta direct kullanın. [Neon .NET](https://neon.com/docs/guides/dotnet-npgsql), [pooler kısıtları](https://neon.com/docs/connect/connection-pooling).

[Gerçek template](../deploy/render/.env.example): `SSL Mode=VerifyFull;Channel Binding=Require`; max pool 10/min 0, idle 60 sn, pruning 10 sn, connect 15 sn/command 30 sn; error detail/parameter loglaması kapalı. Bunlar uygulama tercihidir, provider kotası değil. Npgsql key/value biçimi ister; `postgresql://...` URI'sini doğrudan yapıştırmayın. .NET formatı yoksa URI bileşenlerini ayrı decode ederek `NpgsqlConnectionStringBuilder` özelliklerine atayın; builder parola içindeki `;`/tırnakları kaçırır. Ham password string birleştirmesi veya dönüştürülen değeri loglamak güvenli değildir.

Bu iki TLS seçeneği production template tercihidir; uygulama local PostgreSQL
için TLS'siz bağlantıya da izin verdiğinden startup guard'ın sertifikayı doğruladığı
varsayılmaz. Owner gerçek Neon hostname/CA doğrulamasını korur; hata halinde
sertifika kontrolünü kapatmaz. libpq `sslmode=verify-full` / `channel_binding`,
Npgsql ise `SSL Mode=VerifyFull` / `Channel Binding=Require` adlarını kullanır;
araç biçimleri karıştırılmaz. [Güncel Neon güvenli bağlantı belgesi](https://neon.com/docs/connect/connect-securely).

### 5.2 Yeni özel PowerShell terminali: dış bağlantı, sadece owner

Yerel `.env` yükleyen `BackendEnvironment.ps1`, `Invoke-LocalDatabase.ps1`, `Provision-Administrator.ps1` production için kullanılmaz. psql/libpq `PG*`, ASP.NET `ConnectionStrings__DefaultConnection` kullanır; birbirlerinin formatı değildir.

```powershell
$env:PGHOST = Read-Host 'Neon production DIRECT hostname'
$env:PGPORT = '5432'
$env:PGDATABASE = Read-Host 'Doğrulanmış production database'
$env:PGUSER = Read-Host 'Schema sahibi migration role'
$env:PGSSLMODE = 'verify-full'
$env:PGCHANNELBINDING = 'require'
$env:PGCONNECT_TIMEOUT = '15'
$env:PGSSLROOTCERT = Read-Host 'Güvenilir CA bundle PEM dosyasının tam yolu'
if (-not (Test-Path -LiteralPath $env:PGSSLROOTCERT -PathType Leaf)) { throw 'CA dosyası bulunamadı.' }
if ($env:PGHOST -match '^(localhost|127\.|::1)' -or $env:PGHOST -match '-pooler\.') { throw 'Doğrulanmış production direct endpoint gerekli.' }
psql -X -W -v ON_ERROR_STOP=1 -c 'SELECT current_database(), current_user, version();'
if ($LASTEXITCODE -ne 0) { throw 'Bağlantı doğrulanamadı; migration yapmayın.' }
```

`-X` yerel psqlrc'yi yüklemez; `-W` parolayı gizli sorar; `ON_ERROR_STOP` hata durumunda durur. PGPASSWORD/parola argument'i yok. Windows libpq her zaman Windows trust store'u kullanmaz. CA bundle için sahibi [curl'ün resmi Mozilla CA sayfasından](https://curl.se/docs/caextract.html) PEM ve SHA256 alıp `Get-FileHash` ile karşılaştırabilir; rastgele sertifika kullanmayın. Neon zincirinin gerçek doğrulaması burada **yapılmadı**. [PostgreSQL TLS](https://www.postgresql.org/docs/17/libpq-ssl.html).

Başarı: beklenen DB/role/sürüm; hostname ve branch panelle eşleşir. Database adı tek başına branch kanıtı değildir. Auth/TLS/timeout hatasında durun; target/role/saat/CA'yı düzeltin. `SSL Mode=Disable` veya `Trust Server Certificate=true` ile bypass etmeyin.

## 6. Migration ve backup: SQL üretmek uygulamak değildir

EF migration schema tarifidir; SQL üretmek yalnızca dosya oluşturur; uygulamak schema/history değiştirir. Seed başlangıç içeriklerini ekler; içerik aktarımı seçtiğiniz verileri taşır; admin provisioning özel Identity hesabı oluşturur. Bunlar farklı işlemlerdir. Mevcut [migration kaynakları](../backend/src/Portfolio.Infrastructure/Persistence/Migrations): `20261013162248_InitialPortfolio` ve `20261101183223_AddAdministratorIdentity`. API startup hiçbirini otomatik uygulamaz.

### 6.1 Değişiklikten önce backup

§5 migration role/direct bağlantısı doğrulanmış olmalı. Değerli veride bakım aralığı ve tek migration yürütücüsü belirleyin. Yedek private mesaj/kullanıcı içerir; repo ve OneDrive dışında, erişimi kısıtlı/tercihen şifreli dizinde saklayın.

```powershell
$backupDirectory = Join-Path $env:LOCALAPPDATA 'PortfolioPrivateBackups'
New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
$backupFile = Join-Path $backupDirectory ('pre-migration-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
if (Test-Path -LiteralPath $backupFile) { throw 'Eski yedeğin üzerine yazmayın.' }
pg_dump -W --format=custom --file=$backupFile
if ($LASTEXITCODE -ne 0) { throw 'Backup başarısız; migration durdu.' }
pg_restore --list $backupFile | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Backup kataloğu okunamadı.' }
Get-FileHash -Algorithm SHA256 -LiteralPath $backupFile
```

Bağlantı PG değişkenlerinden gelir; custom format seçmeli restore edilebilir. Katalog okunması tam restore kanıtı değildir; değerli veride ayrı hedefe §15 provasını tamamlayın. İlk boş database'de de doğru hedefi kaydedin. Başarısız backup'la eski iyi yedeği değiştirmeyin.

### 6.2 Bağlantısız SQL üretimi: owner bilgisayarı, ayrı terminal

Repo kökünde; production credential gerekmez:

```powershell
dotnet restore backend/Portfolio.slnx --locked-mode --configfile backend/NuGet.Config
if ($LASTEXITCODE -ne 0) { throw 'Restore başarısız.' }
dotnet build backend/Portfolio.slnx --configuration Release --no-restore
if ($LASTEXITCODE -ne 0) { throw 'Build başarısız.' }
New-Item -ItemType Directory -Force -Path .local | Out-Null
Push-Location backend
try {
    dotnet tool restore --configfile NuGet.Config
    if ($LASTEXITCODE -ne 0) { throw 'EF tool restore başarısız.' }
    $env:ConnectionStrings__DefaultConnection = 'Host=127.0.0.1;Port=1;Database=offline;Username=offline;Timeout=1'
    dotnet ef migrations script --idempotent --no-transactions --configuration Release --no-build --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api --output ../.local/production-migrations.sql
    if ($LASTEXITCODE -ne 0) { throw 'SQL üretilemedi.' }
} finally {
    Remove-Item Env:ConnectionStrings__DefaultConnection -ErrorAction SilentlyContinue
    Pop-Location
}
Get-FileHash -Algorithm SHA256 -LiteralPath .local/production-migrations.sql
```

`--locked-mode` lock'ları korur; `--idempotent` history'ye göre eksik migration'ı seçer, yanlış target'ı engellemez. `--no-transactions` dış SQL transaction komutlarını çıkarır: aşağıdaki psql transaction'ı yönetecektir. `--no-build` az önceki Release çıktısını; `--project` DbContext/migration projesini; `--startup-project` API bağımlılıklarını seçer. EF 10.0.12 yardımında seçenekler doğrulandı.

Editörde SQL'i inceleyin: beklenen iki migration, tablolar/FK/index'ler; beklenmeyen DROP/TRUNCATE/private veri yok. Gelecekte transaction dışında çalışması gereken işlem varsa bu akışı otomatik kullanmayın. Phase 6A'nın eski SQL dosyasını kullanmayın: o üretim `--no-transactions` içermiyordu. [EF deployment açıklaması](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying).

### 6.3 Owner'ın production uygulaması

§5 PG terminalinde, repo kökünde; backup ve SQL/hash review'u sonrası:

```powershell
psql -X -W -v ON_ERROR_STOP=1 -c 'SELECT current_database(), current_user;'
if ($LASTEXITCODE -ne 0) { throw 'Hedef doğrulanamadı.' }
$expectedTarget = "$($env:PGHOST)/$($env:PGDATABASE)"
if ((Read-Host "Hedefi aynen yazın: $expectedTarget") -cne $expectedTarget) { throw 'Hedef onayı uyuşmadı.' }
psql -X -W -v ON_ERROR_STOP=1 --single-transaction --file=.local/production-migrations.sql
if ($LASTEXITCODE -ne 0) { throw 'Migration başarısız; rollout durdu.' }
psql -X -W -v ON_ERROR_STOP=1 -c 'SELECT "MigrationId" FROM public."__EFMigrationsHistory" ORDER BY "MigrationId";'
if ($LASTEXITCODE -ne 0) { throw 'History doğrulanamadı.' }
```

`--single-transaction` tüm dosyayı birlikte commit/rollback yapar; üstte transaction komutları olmadan üretilmiş SQL içindir. [psql seçenekleri](https://www.postgresql.org/docs/17/app-psql.html). Başarıda iki ID görünür. Hata olursa rollout'u durdurun, history/schema ve SQL'i inceleyin; DB reset, `database update 0` veya history silme yok. Commit anında bağlantı koptuysa başarı/başarısızlık varsaymayın; history okuyup reviewed idempotent dosyayı yeniden değerlendirin.

## 7. Runtime rolü ve içerik taşıma kararı

### 7.1 Runtime'a schema-owner credential vermeyin

Migration sonrasında **bu projeye ayrılmış DB** üzerinde schema-owner olarak `psql -X -W -v ON_ERROR_STOP=1` açın. `\du portfolio_app` ile aynı isimli rol olup olmadığını kontrol edin; varsa CREATE'i tekrarlamayın veya rolü silmeyin. Aşağıdaki **psql** bloğu PowerShell değildir; `portfolio_app` önerilen role adıdır, uygulamada hardcoded değil:

```psql
CREATE ROLE portfolio_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
\password portfolio_app
GRANT CONNECT ON DATABASE :"DBNAME" TO portfolio_app;
GRANT USAGE ON SCHEMA public TO portfolio_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO portfolio_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO portfolio_app;
REVOKE ALL ON TABLE public."__EFMigrationsHistory" FROM portfolio_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO portfolio_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO portfolio_app;
\q
```

`\password` gizli parola sorar; gerçek parolayı SQL literal'ine yazmayın. `DBNAME` psql'in bağlı database değişkenidir. Güçlü DB parolasını sahibi parola yöneticisinde üretir. Default privileges yalnızca komutu çalıştıran schema-owner'ın gelecekte yaratacağı nesnelere uygulanır; migration owner değişirse yeniden değerlendirilir. Runtime CRUD yapabilir, schema/history yönetmez. Neon panelinden yaratılan roller geniş yetkili olabildiği için sınırlı rolü SQL ile tanımlıyoruz; [Neon roller](https://neon.com/docs/manage/roles).

Gerçek Neon yetkileri burada denenmedi. Permission hatasında owner/grant'leri inceleyin; runtime'ı superuser yapmayın. Render connection string'inde bu role ve parolası kullanılır. PostgreSQL role, portfolyo admin hesabından farklıdır. Başarı: runtime bağlantısı read/write yapar, migration history/DDL yönetimi migration role'ünde kalır.

### 7.2 Boş DB'de profile gereksinimi ve seed

Migration veri eklemez. Mevcut admin Profile ekranı tek var olan profile'ı düzenler; boş DB'de profile create akışı yoktur. Sıfırdan kurulumda **incelenmiş seed veya ayrı incelenmiş profile import'u gerekir**. Önerilen akış: kaynak seed'i sahibi inceler, bir kez çalıştırır, sonra admin'den içerikleri doğrular/düzenler. Bu, development DB restore'u değildir.

[PortfolioSeeder](../backend/src/Portfolio.Infrastructure/Persistence/PortfolioSeeder.cs): 1 profile (Email boş), 3 experience, 1 education, 5 skill category, 28 skill, 2 project category, 3 project (2 published/1 draft), 17 technology ve 2 social link (LinkedIn/GitHub). ContactMessage, Identity/admin/session, ProjectImage ve SiteSetting oluşturmaz. CV/avatar/demo/repo URL'si uydurmaz. İş/eğitim iddialarını sahibi doğrular; draft portfolio projesinin eski açıklaması güncellenmeden yayınlanmaz.

Seed sabit ID ile eksik satırları ekler; mevcut metinleri güncellemez. Silinmiş başlangıç kayıtlarını geri ekleyebileceğinden her deploy'da çalıştırılmaz. Transaction/advisory lock vardır. **Seed, admin CLI'nin production hedef-onay istemine sahip değildir.** Owner hedef denetimi zorunludur.

Önce §11.1 image build ve özel process-env hazırlığını yapın; henüz admin komutuna geçmeyin. Npgsql host/database/role'ünü §5'te doğruladığınız Neon Connect kaydıyla karşılaştırın. Sonra yalnızca incelenmiş yeni hedef için:

```powershell
# ConnectionStrings__DefaultConnection, AdminGateway__Key, AllowedOrigins__0 §11.1 ile hazırlanmış olmalı.
if ((Read-Host 'Doğrulanmış hedefe incelenen başlangıç verisi için SEED yazın') -cne 'SEED') { throw 'Seed onaylanmadı.' }
docker run --rm --read-only --tmpfs /tmp -e ConnectionStrings__DefaultConnection -e AdminGateway__Key -e AllowedOrigins__0 portfolio-api:manual --seed
if ($LASTEXITCODE -ne 0) { throw 'Seed başarısız; içerik oluştuğunu varsaymayın.' }
```

Başarı: profile ve incelenen başlangıç içerikleri public API/admin'de görünür. Hata: schema/izin/FK çakışmasını özel logdan inceleyin; mevcut veriyi silmeyin. Seed sonrası §11.1 secret temizliğini yapın veya özel terminali kapatın. Seed istemiyorsanız boş profile için ayrıca onaylı minimal import çalışması gerekir; var olmayan import script'i önermiyoruz.

### 7.3 Yerel portfolyo içeriği: sahibi seçer

Güvenli manuel yöntem: yeni schema + incelenmiş profile + yeni production admin; sonra yerel admin'deki **seçilen public içerikleri** production formlarına aktarın. Sıra: kategoriler → skills/projects → experience/education → profile/social/settings. Slug, iki dil, tarihin hassasiyeti, sıra, teknoloji ve published durumu karşılaştırılır. Yeni kayıt draft başlar; seed ile aynı kaydı çoğaltmak yerine düzenleyin. Mevcut published slug'ları koruyun; assets/CV için private email/telefon ve hak sahipliği kontrolü yapın.

Tam development dump'ı production'a restore etmeyin. `ContactMessages`, `AspNet*`, `AdminSessions`, eski private profile sütunları, test hesapları ve credential'lar içerik aktarımı değildir. Public API JSON'u not alınabilir; DTO → kategori/ID/locale mapping otomatik değil. Hazır privacy-safe bulk import aracı yoktur; büyük aktarım için ayrı allowlist, FK sırası, dry-run ve hedef onaylı çalışma gerekir. Yerel veri korunur; production'a geçiş development verisini silmek değildir.

## 8. Tam environment matrisi

Template'ler kendiliğinden yüklenmez; değerleri sahibi provider Environment Variables ekranına girer. Origin sonunda slash/path/query olmaz. `PG*` araçlara, `PORTFOLIO_TEST_POSTGRES` testlere aittir; Vercel'e girilmez.

| Değişken | Servis | Amaç | Secret? | Zaman | Nereden? | Güvenli placeholder/örnek | Doğrulama |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ASPNETCORE_ENVIRONMENT` | Render | Production guard/OpenAPI | Hayır | Runtime | Sabit seçim | `Production` | Ortam logu; OpenAPI 404 |
| `ConnectionStrings__DefaultConnection` | Render/owner CLI | Npgsql DB/TLS/pool | **Evet** | Runtime | Neon direct + runtime role | `<özel Npgsql string>` | Readiness; değeri yazdırma |
| `AdminGateway__Key` | Render | BFF login gateway | **Evet** | Runtime | Owner parola yöneticisi | `<64+ rastgele karakter>` | BFF login |
| `AllowedOrigins__0` | Render | Contact CORS | Hayır | Runtime | Sabit Vercel origin | `https://YOUR-PROJECT.vercel.app` | Exact-origin preflight |
| `PORT` | Render | Dinamik port | Hayır | Runtime | Render yönetir | `<platform tarafından>` | Listening/health |
| `ASPNETCORE_HTTP_PORTS` | API image | PORT yoksa fallback | Hayır | Runtime | Dockerfile | `8080` | Yerel image; panel override gerekmez |
| `SITE_URL` | Vercel | SEO/canonical/sitemap | Hayır; server env | Build + runtime | Sabit production domain | `https://YOUR-PROJECT.vercel.app` | Metadata/sitemap |
| `ADMIN_APP_ORIGIN` | Vercel | CSRF/cookie | Hayır; server env | Build preflight + runtime | SITE_URL ile aynı | `https://YOUR-PROJECT.vercel.app` | Login/CSRF |
| `API_INTERNAL_BASE_URL` | Vercel | Server fetch/BFF | Hayır; server env | Build preflight + runtime | Render HTTPS URL | `https://YOUR-API.onrender.com` | SSR/BFF |
| `NEXT_PUBLIC_API_BASE_URL` | Vercel/browser | Contact hedefi | **Public** | Build'de JS'e gömülü | Aynı Render URL | `https://YOUR-API.onrender.com` | Network contact URL |
| `ADMIN_GATEWAY_KEY` | Vercel | API gateway eşleşmesi | **Evet, server-only** | Build preflight + runtime | Aynı gateway kaydı | `<aynı secret>` | Login; browser'da yok |
| `ADMIN_CLIENT_INGRESS` | Vercel BFF | Güvenilir client attribution seçimi | Hayır | Build preflight + runtime | Önce `unknown`; doğrulanmış gerçek Vercel Production için `vercel` | `unknown` | §11.3; header spoofing/gerçek ingress kontrolü |
| `VERCEL`, `VERCEL_ENV` | Vercel | Platform tarafından sağlanan bağlam | Hayır | Build/runtime | Vercel sağlar; owner Vercel taklidi yapmaz | `<platform>` | `vercel` modu `1` / `production` bekler; tek başına güven kanıtı değildir |
| `ForwardedProxy__KnownProxies__0`, `ForwardedProxy__AllowedHosts__0` | Render API | İsteğe bağlı dar forwarding güveni | Hayır | Runtime | Yalnız doğrulanmış exact peer IP ve DNS host; ek kayıtlar numaralı | `<doğrulanmış IP/host>` | İkisi birlikte; varsayılan kapalı; §11.3 |
| `NEXT_TELEMETRY_DISABLED` | Vercel/yerel | Opsiyonel telemetry | Hayır | Build/runtime | Owner tercihi | `1` | Build ayarı |

`AdminGateway__Key` ve `ADMIN_GATEWAY_KEY` aynı secret'ın framework'e göre iki ismidir. Owner parola yöneticisinin kriptografik generator'ıyla en az **64 rastgele alfanumerik karakter** üretip tek özel kayıttan iki panele girer. Burada gerçek secret üretilmedi. DB, admin parolası ve gateway ayrı değerlerdir; boşluk/yeni satır eklemeyin. Secret'ları kaynak, screenshot, chat veya komut literal'ine yazmayın.

Vercel kapsamı **Production**. Preview/Development'a production secret taşımayın; preview ayrı DB/API/origin ve anahtar ister. Eksik env ile preview build'in durması, preflight'ı kaldırma gerekçesi değildir. `NEXT_PUBLIC_` gizleme değil **browser'a açma** işaretidir. Değiştiğinde yeniden build/deploy gerekir; browser cache temizliği yeterli değil. Vercel server env değişiklikleri de yeni deployment ister; Render runtime env sonrası redeploy/restart+health kontrolü gerekir. [Vercel env](https://vercel.com/docs/environment-variables).

JWT signing, cookie encryption veya ayrı revalidation secret yoktur; uydurmayın. [Frontend template](../deploy/vercel/.env.example) ve [backend template](../deploy/render/.env.example) kaynak kontratıyla okunur; local `.env.example` production ayarı değildir. Frontend template'indeki `ADMIN_CLIENT_INGRESS=vercel` koşullu örnektir: gerçek ingress doğrulanana kadar owner `unknown` seçer veya değişkeni atlar. `rehearsal` modu/public key proof header'ı production'a taşınmaz; build guard buna izin vermez. `ASPNETCORE_FORWARDEDHEADERS_ENABLED=true` ile otomatik güven açılmaz; uygulama bunu reddeder.

## 9. Render backend: owner'ın Docker deployment'ı

**Amaç/önkoşul:** GitHub kodundan ASP.NET runtime çalıştırmak; schema/role, gateway ve §3 URL planı hazır. Render'a giriş → New → Web Service → doğru GitHub repo/branch `main` → Language/Runtime **Docker** → **Free** instance. Yalnızca gerekli repo erişimini verin; Render Postgres oluşturmayın, DB Neon'dadır.

| Render alanı | Gerçek değer |
| --- | --- |
| Root Directory | `backend` |
| Dockerfile Path | `Dockerfile.production` |
| Docker Build Context Directory | `.` (root directory'ye göre) |
| Docker Command | Boş, image ENTRYPOINT kullanılır |
| Health Check Path | `/health` |
| Auto-Deploy | `Off` |
| Environment | §8 backend satırları; PORT Render'a ait |

Root backend iken Dockerfile'a tekrar backend prefix'i koymayın. Repo kökünden yerel eşdeğer: `docker build -f backend/Dockerfile.production -t portfolio-api:manual backend`. `-f` dosya, sondaki backend **build context**; COPY onun dışını göremez. [Monorepo](https://render.com/docs/monorepo-support), [Docker ayarları](https://render.com/docs/docker).

Owner env'yi girer; origin yoksa §3'teki kontrollü başarısızlık uygulanır. DB secret build argument olmaz. Create/Deploy **dış işlem başlatır**; sadece sahibi tıklar. Sonraki değişiklikler Manual Deploy ile doğru commit seçilerek yapılır. Build logunda locked restore/Release publish; runtime'da Production/doğru listening port beklenir. Commit ve atanan onrender URL kaydedilir.

```powershell
$apiOrigin = (Read-Host 'Gerçek Render HTTPS origin, slash olmadan').Trim()
if (([uri]$apiOrigin).Scheme -ne 'https') { throw 'HTTPS gerekli.' }
Invoke-RestMethod "$apiOrigin/health"
Invoke-RestMethod "$apiOrigin/health/ready"
(Invoke-WebRequest "$apiOrigin/api/profile?lang=en" -SkipHttpErrorCheck).StatusCode
(Invoke-WebRequest "$apiOrigin/openapi/v1.json" -SkipHttpErrorCheck).StatusCode
```

Başarı: healthy/ready, seed sonrası profile 200, OpenAPI 404. Liveness DB'ye dokunmaz; readiness küçük DB sorgusudur ama schema/seed kanıtı değildir. Routine health için `/health`, deployment denetiminde readiness/history kullanılır. Hata varsa §16'ya bakın; cold start sonrası manuel tek tekrar yapılabilir, polling servisi eklemeyin.

Dockerfile SDK stage'inde restore/publish, ASP.NET runtime stage'inde yalnızca yayın çıktısı çalışır. Runtime non-root; SDK/curl yok. PORT kodda `0.0.0.0`'a bağlanır; PORT yokken image 8080 fallback'i vardır. EXPOSE sabit Render portu talebi değildir. Exec entrypoint SIGTERM'i dotnet'e iletir. Container diski geçicidir; session/message/upload kalıcılığı için kullanılmaz; DB Neon'dadır.

Free uyku/cold start, geçici disk, kullanım sınırları ve shell/one-off job eksikliğini hesaba katın. Migration/admin owner bilgisayarından çalışır. Render resmi olarak Free'yi production uygulamalarına önermiyor; uptime veya kalıcı $0 garantisi yok. [Render Free](https://render.com/docs/free).

## 10. Vercel frontend: owner'ın Next.js deployment'ı

Önce [Hobby koşullarını](https://vercel.com/docs/plans/hobby) inceleyin: kişisel/non-commercial kullanım sınırı vardır. İş arama portfolyosu ile ücretli danışmanlık/müşteri kazanımı amaçlarını kendi kullanımınıza göre değerlendirin; belirsizse sağlayıcıya doğrulatın. Bu belge uygunluk veya $0 garantisi vermez.

1. Vercel → Add New/Project → doğru GitHub reposunu Import. Root Directory **frontend**, Framework **Next.js**, Node **22.x**.
2. [vercel.json](../frontend/vercel.json): install `npm ci`; build `node scripts/validate-deployment-env.mjs && npm run build`. Output Directory framework varsayılanı; `out`, static export veya `npm run dev` değil.
3. Environment Variables → Production kapsamına §8 değerleri. Local env yüklemeyin. Sabit Domain henüz yoksa §3 akışı; atanmış domain'i kullanın.
4. Owner Deploy'a basar. Build loglarında preflight ve Next route çıktıları beklenir. Preflight network çağrısı yapmaz; build başarısı runtime bağlantısı kanıtı değildir. Düzeltme sonrası güncel env ile Redeploy yapın.
5. Sabit domain'de `/en`, `/tr`, `/en/projects` ve var olan published slug detail'i açın. `/` EN'e yönlenir. Contact Network hedefi Render, admin hedefi aynı Vercel origin olmalı.

Next.js 16.4.3 için Server Components/BFF/ISR korunur; gerçek Vercel uyumu henüz denenmedi. Sürümü rastgele değiştirerek hatayı geçmeyin. [Native Next.js modeli](https://vercel.com/docs/frameworks/full-stack/nextjs).

**Otomatik deploy kontrolü:** mevcut JSON Git deploy'u kapatmıyor; Git entegrasyonu varsayılanlarını bilmeden yeni push yapmayın. Tam manuel politika isteyen owner, importtan **önce** mevcut JSON alanlarını koruyup aşağıdaki parçayı eklemeyi ayrıca inceleyerek commit/push edebilir. Bu 6B çalışmasında uygulanmadı:

```json
{"git":{"deploymentEnabled":false}}
```

Parça tüm JSON'un yerine geçmez. Git push tetiklerini kapatır; owner'ın manuel deployment eylemi farklıdır. Sonraki sürüm için Deployments ekranındaki Git ref'ten deployment oluşturma akışını kullanın; eski deployment'a Redeploy, yeni commit seçmek değildir. Panel/plan bu seçeneği sunmuyorsa güncel resmi akışı doğrulayın; komut veya UI yeteneği tahmin etmeyin. [Git ayarı](https://vercel.com/docs/project-configuration/git-configuration), [deployment yönetimi](https://vercel.com/docs/deployments/managing-deployments). Bu UI yolu owner hesabında **doğrulanacak**.

## 11. Production admin: mevcut güvenli CLI

### 11.1 Owner bilgisayarında image ve private environment

`scripts/Provision-Administrator.ps1` local `.env` okur: production için kullanmayın. Render Free shell'e bağımlı olmayın; aynı production image'ı owner bilgisayarında CLI olarak çalıştırın. Repo kökünde:

```powershell
docker build -f backend/Dockerfile.production -t portfolio-api:manual backend
if ($LASTEXITCODE -ne 0) { throw 'Image build başarısız.' }
```

Yeni özel terminalde secret'ı geçmişe yazmadan okuyun. Process env vault değildir; yetkili yerel kullanıcı/Docker daemon erişebilir. Güvenilir bilgisayar kullanın, kayıt/screenshot almayın, sonunda temizleyin.

```powershell
function Set-PrivateProcessVariable([string]$Name, [string]$Prompt) {
    $secureValue = Read-Host $Prompt -AsSecureString
    try {
        [Environment]::SetEnvironmentVariable($Name, [Net.NetworkCredential]::new('', $secureValue).Password, 'Process')
    } finally { $secureValue.Dispose() }
}
Set-PrivateProcessVariable 'ConnectionStrings__DefaultConnection' 'Doğrulanmış production Npgsql string: runtime role/direct/TLS'
Set-PrivateProcessVariable 'AdminGateway__Key' 'Parola yöneticisindeki mevcut gateway anahtarı'
$env:AllowedOrigins__0 = Read-Host 'Gerçek Vercel HTTPS production origin'
```

Seed gerekiyorsa bu terminalde §7.2'ye dönün; hedefi Neon Connect ile karşılaştırın. Admin için:

```powershell
try {
    docker run --rm -it --read-only --tmpfs /tmp -e ConnectionStrings__DefaultConnection -e AdminGateway__Key -e AllowedOrigins__0 portfolio-api:manual --provision-admin
    if ($LASTEXITCODE -ne 0) { throw 'Provisioning başarısız; başarı varsaymayın.' }
} finally {
    foreach ($name in @('ConnectionStrings__DefaultConnection','AdminGateway__Key','AllowedOrigins__0')) {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
}
```

`--rm` yalnızca CLI container'ını kaldırır, DB'yi değil; `-it` gizli parola girişini sağlar; `-e İSİM` değeri command line'a yazmadan aktarır; filesystem read-only, `/tmp` geçicidir. Port/volume açılmaz. Image Production varsayılanını kullanır.

### 11.2 İstemler, başarı ve kurtarma

1. CLI'nin gösterdiği server/database'i Neon Connect ile karşılaştırıp **aynısını yazın**. Yanlış target ise onaylamayın. Onay uyuşmazlığı DB erişiminden önce durdurur.
2. Özel admin e-postanızı etkileşimli istemde girin; public profile değildir. E-posta terminalde görünebilir: screenshot/stream paylaşmayın.
3. Gizli parola: 14–128 karakter, en az 6 farklı karakter; Identity büyük/küçük harf, sayı ve özel karakter kuralları. Parola yöneticisi kullanın; pipe/argument ile vermeyin.
4. Exit 0 ve başarı mesajını bekleyin. Mevcut email reddedilir, credentials/rol üzerine yazılmaz. User/role işlemi transaction'dır. Commit sonrası bağlantı koptuysa yeniden create etmeden mevcut hesapla login'i kontrol edin.
5. Sabit production host'ta `/en/admin/login`, sonra `/tr/admin`. Yeni gerçek owner hesabıyla giriş/çıkış yapın; dev test hesabını taşımayın.

Hata: hedef yanlışsa dur/env temizle; validation'da kuralı düzelt; table missing'de migration history; permission'da runtime grant. Existing account'ta mevcut hesabı kullanın; PasswordHash elle düzenlenmez. Public reset-password akışı yok; kayıp credential ayrı kontrollü Identity bakım işi gerektirir. Beş yanlış giriş 15 dakika kilitleyebilir; gerçek hesabı brute force testine sokmayın. Geçici production credential/account kullanıldıysa ilgili hesaba sınırlı revoke/temizlik ayrı owner bakım işi olmalı; toplu DELETE yok.

### 11.3 Session ve reverse proxy modeli

Identity parola hash'leri ve rastgele 256-bit token'ın SHA-256 hash'i PostgreSQL'de; session sekiz saat, security-stamp/rol/kilit doğrulaması API'de. Logout session'ı iptal eder. Token JavaScript/localStorage'a verilmez; container restart'ında kaybolacak signing key yoktur.

Cookie: `__Host-portfolio-admin`, Secure, HttpOnly, SameSite=Strict, Path=/, Domain yok. HTTPS provider'da sonlanır; BFF cookie/CSRF kararını açık `ADMIN_APP_ORIGIN` üzerinden verir. Mutation exact Origin, JSON, `X-Admin-Request: 1` ve uygun fetch-site gerektirir. Private/no-store, noindex ve iframe denial korunur. Cookie/token değerini kopyalayıp rapora koymayın.

**Gateway ve attribution:** BFF login'de server-only `X-Admin-Gateway` gönderir.
API bunu sabit-zaman karşılaştırmayla doğrulamadan `X-Admin-Client` attribution'ını
partition anahtarı olarak kabul etmez. Gateway kullanıcı yetkisi değildir; admin
API çağrıları geçerli bearer session ve Administrator rolü ister. Gateway-only
istek admin içerik erişimi sağlamaz.

BFF yalnız seçilmiş güvenilir ingress'ten tek, geçerli `x-forwarded-for` IP'sini
normalize eder; gateway anahtarıyla purpose-separated HMAC-SHA256 üretir.
Attribution formatı `v1:` + 64 küçük hex karakterdir; browser'ın attribution veya
gateway header'ı kopyalanmaz. API gateway doğruladıktan sonra formatı denetler;
HMAC'i tekrar hesaplayacak ham IP'ye sahip değildir. Güven sınırı BFF + ingress'tir.
Eksik/belirsiz IP, bounded unknown kotasına gider; uydurma ayrı client üretilmez.

Login fixed-window: client başına 15/dakika, tek unknown partition 15/dakika;
missing/invalid gateway tek rejection partition, malformed attribution ayrı sabit
partition ile 15/dakika. Gateway hatası 403, bozuk attribution 400; kota aşımı
429/no-store. Geçerli client/unknown istekler ayrıca toplam 60/dakika kotasından
geçer. Client reddi aggregate kotayı tüketmez; limiter pahalı session/model/parola
işinden önce çalışır. BFF yalnız geçerli backend Retry-After aralığını iletir;
hesap kilidi 5 yanlış parola / 15 dakika ayrıca korunur. Kotalar bellekte ve API
instance'ına özeldir; restart'ta sıfırlanır, çoklu instance arasında paylaşılmaz.

**Provider güven kapısı:** Vercel belgesi normal ingress'te forwarding overwrite
davranışını ve Enterprise Trusted Proxy istisnasını ayırır. Gerçek platform/custom
host, varsa upstream proxy/rewrites ve forged/duplicate header davranışı owner
tarafından doğrulanmadan `vercel` attribution açılmaz. Env flag'leri tek başına
güven kanıtı değildir. [Vercel request headers](https://vercel.com/docs/headers/request-headers).

API forwarding varsayılan kapalıdır. `ForwardedProxy__KnownProxies__*` exact IP
ve `ForwardedProxy__AllowedHosts__*` exact DNS birlikte verilirse bir simetrik hop
kabul edilir; default ağ güveni temizlenir. Render peer IP'si burada bilinmiyor;
CIDR/wildcard/trust-all uydurmayın. Direct contact endpoint 5/dakika remote-IP
kotası kullanır; provider proxy'si ziyaretçileri ortak peer kotasında toplayabilir.
Login HMAC attribution bunu contact için otomatik çözmez. Gerçek ortamda küçük,
kontrollü iki istemci değerlendirmesi gerekir; doğrulanamayan trust kapalı kalır.

### 11.4 Proje cache'i ve sitemap'in güncel sözleşmesi

Public proje list/detail/metadata `connection()` + kalıcı wrapper dışındaki
`fetch(cache: no-store)` ile güncel backend yayın durumunu okur. Home/list/detail
HTML/RSC response'ları shared TTL/SWR kullanmaz; CDN/Vercel-CDN no-store yönergeleri
vardır. Backend `/api/projects` yanıtları da private/no-store'dur. Profile gibi
güvenli proje dışı içerik yaklaşık 300 saniyelik cache'ini korur. Admin refresh
tag/layout invalidation'ı yapar; publication güvenliği invalidation'a bağlı değildir.

Dinamik `/sitemap.xml` Route Handler tüm EN/TR sayfaları doğruladıktan sonra XML
200 verir; gerçek boş koleksiyonda static public URL'ler kalır. Backend/network/
invalid veya eksik pagination verisi genel mesajlı 503/no-store; yapılandırma
hatası genel 500/no-store olur. Kısmi/eski sitemap veya uydurma Retry-After yok.
API dönünce sonraki istek rebuild/restart olmadan tekrar güncel XML üretir.
Page streaming unavailable/not-found yanıtı 200 olabilir; eski proje içeriği
dönmez. Browser'a önceden indirilmiş içerik veya commit öncesi başlayan istekler
geri alınamaz. [Yerel kanıt](PHASE_6C_07B_2C_VERIFICATION.md) dağıtık Vercel/CDN
kanıtı değildir; owner eski deployment/edge cache ve 304 davranışını da kontrol eder.
[Vercel cache başlıkları](https://vercel.com/docs/caching/cache-control-headers).
Vercel, kendi CDN başlığını son browser yanıtından tüketebilir; browser'da
`Vercel-CDN-Cache-Control` görünmemesi tek başına yokluğunu kanıtlamaz. Provider
belgesindeki header önceliği ve gerçek deployed cache davranışı birlikte incelenir.

## 12. Yayın öncesi ve gerçek ortam kabul listeleri

### 12.0 Minimum manuel browser kapısı — desktop ve mobil

Owner her iki görünümde aynı kısa listeyi uygular; otomatik suite değildir:

- [ ] EN/TR navigasyon ve dil değişimi; ana sayfa/liste/detay linkleri doğru.
- [ ] Yalnız public projeler; kaldırılmış slug veri göstermiyor, sitemap güncel.
- [ ] Dar mobil ve desktop'ta taşma/örtüşme yok; menü ve form kullanılabilir.
- [ ] Contact label/validation/hata/başarı durumu anlaşılır; izinli QA mesajı yalnız bir kez inbox'a ulaşır, özel iletişim bilgisi public değil.
- [ ] Klavye Tab/Enter/Escape, görünür focus, zoom ve reduced-motion temel kontrolü; okunabilir metin/alan sınırları.
- [ ] Sabit HTTPS host'unda admin login/protected navigation/logout; cookie özellikleri doğru, secret/token ekran kaydına alınmıyor.

Sorun varsa kabulü durdurup kaydedin. Bu V1 baseline'ında ertelenmiş PointerGlow,
CSS/layout yenilemesi ve Mersin içerik değişiklikleri beklenmez. Önceki otomatik
sonuçlar bu temiz aday için yapılmamış build veya manuel kabul yerine geçmez.

Her denemede tarih, commit, locale, beklenen/gerçek sonuç ve secret içermeyen not tutun. Production QA kayıtları `QA-<tarih>-<benzersiz>` başlıklı ve hassas veri içermeyen, **sizin oluşturduğunuz** kayıtlar olmalı. Draft başlayın, kısa yayın testi sonrası yalnızca kendi kayıtlarınızı temizleyin. Profile değişikliğinde eski değerleri özel notta tutup geri yükleyin; UpdatedAt ilerlemesi normaldir.

**Yerelde yapılabilir:** dosya/secret/path incelemesi, SQL review, env preflight, build/unit test, içerik/asset kontrolü. **Gerçek provider gerektirir:** HTTPS/cookie, proxy limiter, cold start/reconnection, dağıtık cache. Yerel test provider kanıtı değildir; bu rehber Phase 6C provası yapmaz.

### 12.1 Public site

| Kontrol | Beklenen sonuç | Sorunda ilk adım |
| --- | --- | --- |
| `/`, `/en`, `/tr` | Root EN'e yönlenir, iki dil doğru | Route/log/locale API |
| Project list/detail | Published içerik; draft ve gizli kategori dışarıda | API publish ve §13 cache |
| Language/theme | Doğru URL, tercih ve klavye davranışı | Console; farklı tarayıcı/cihaz |
| Contact | Owner'ın erişebildiği test sender adresiyle tek mesaj; DB kaydı sonrası başarı | Tekrar göndermeden inbox kontrolü; CORS/validation/429/503 |
| Privacy | Owner email/telefon yok: HTML, RSC, JS, JSON-LD, JSON, assets/CV | Sızıntıda yayını durdur; cache/asset incele |
| SEO | Canonical, hreflang/x-default, JSON-LD, sharing metadata gerçek stable domain | SITE_URL ve yeni deployment |
| Sitemap | EN/TR public index/detail; draft/admin yok | API/DB/publish; §13 |
| Robots | Admin, API, diagnostics disallow; doğru sitemap | Config; robots erişim denetimi değildir |
| Cihaz/erişilebilirlik | Mobil/tablet/desktop, 320–1440 px, zoom, klavye/screen reader; Firefox/WebKit | Eksik kontrolleri açık kaydet; ölçülmeyen skor verme |

### 12.2 Admin

- [ ] Login, protected navigation, EN/TR sekmeler, tarih alanları; cookie özellikleri doğru, değer kayda alınmıyor.
- [ ] Project, Experience, Education ve Skills create/read/update/delete; ilgili category/technology/image ilişkileri ve validation. Silme yalnızca QA kaydında.
- [ ] Profile, social links, settings güncelleme; iki dil; private iletişim bilgisinin public'e sızmaması; güvenli URL/asset review.
- [ ] Inbox sadece admin'de; read/unread akışı. Gerçek mesajlara dokunulmaz.
- [ ] Logout sonrası protected sayfa login ister; Back ile private içerik cache'den açılmaz. Replay ayrıntıları token kopyalamadan izole provada sınanır.
- [ ] Sekiz saat sonunda yeniden login gerekir; production saatini değiştirmeyin. Bekleme yapılmadıysa “expiry gözlenmedi” kaydedin.
- [ ] Eksik/yanlış Origin veya admin header mutation'ı 403; yetkisiz veri erişimi 401/403.

Owner'ın sır taşımayan tanı komutları; `$apiOrigin` §9'dan gelir:

```powershell
$siteOrigin = (Read-Host 'Sabit Vercel HTTPS origin').Trim()
(Invoke-WebRequest "$apiOrigin/api/admin/dashboard" -SkipHttpErrorCheck).StatusCode
(Invoke-WebRequest "$siteOrigin/api/admin/dashboard" -SkipHttpErrorCheck).StatusCode
(Invoke-WebRequest "$siteOrigin/api/admin/refresh" -Method Post -ContentType 'application/json' -Body '{}' -Headers @{ Origin='https://untrusted.invalid' } -SkipHttpErrorCheck).StatusCode
$cors = Invoke-WebRequest "$apiOrigin/api/contact" -Method Options -Headers @{ Origin=$siteOrigin; 'Access-Control-Request-Method'='POST'; 'Access-Control-Request-Headers'='content-type' } -SkipHttpErrorCheck
$cors.Headers['Access-Control-Allow-Origin']
```

İlk iki çağrı 401, CSRF çağrısı 403 bekler; token yok, veri değişmemeli. CORS allow-origin gerçek site ile aynı olmalı; credentials=true gerekmez. Unknown origin ile preflight'ta allow-origin bulunmamalı; status tek başına kanıt değildir.

### 12.3 Altyapı

- [ ] HTTPS/mixed-content/certificate kontrolü; hatada doğrulamayı kapatmayın.
- [ ] Health ve readiness ayrı; doğru DB/role/history, gerçek içerik var.
- [ ] Admin `private, no-store`, X-Robots-Tag, iframe denial; nosniff. Public response'a cookie/inbox verisi karışmıyor.
- [ ] Render doğal idle sonrası ilk isteği zamanlayın; Neon reconnect logunu inceleyin. İlk hata ve recovery ayrı kaydedilir; sürekli keep-alive yok.
- [ ] Rate-limit önce izole ortamda, provider'da bakım aralığında sınırlı sentetik isteklerle; gerçek admin bilerek kilitlenmez. İki ağın aynı proxy limitini paylaşması launch riski. 429'da bekleyin, limiti artırarak test geçirmeyin.
- [ ] Hata response/log'unda credential, body, connection string, cookie veya stacktrace sızıntısı yok.
- [ ] Development HMR sorunu production stabilitesiyle çözülmüş sayılmıyor.

## 13. Cache, yayın durumu ve kesintiden dönüş

[Public cache](../frontend/src/lib/api.ts) iç fetch'i no-store yapar, başarılı parse edilmiş veriyi `unstable_cache` ile yaklaşık 300 saniye saklar; React `cache` render içi tekilleştirir. Hata başarılı veri olarak saklanmaz, başarısız revalidation eski başarılı içeriği koruyabilir. Gerçek 404 tombstone'dur; gizlenmiş proje sonsuza kadar stale tutulmaz.

[Invalidation](../frontend/src/lib/admin-revalidation.ts): `revalidateTag('portfolio', {expire: 0})`, EN/TR layout yolları. [Sitemap](../frontend/src/app/sitemap.ts) force-dynamic/no-store'dur; API kesintisinde yanlış eski listeyi başarılı cevap gibi üretmeyebilir. BFF `refresh` route'u var ama authenticated/CSRF korumalı; public webhook değil. UI cache yenileme eylemini kullanın. Private admin okumaları no-store kalır.

Owner doğrulama sırası:

1. QA project draft → EN/TR list/detail ve sitemap'te yok.
2. Publish → stable domain'de ayrı gizli pencereden iki dil/list/detail/sitemap doğru.
3. Başlığı değiştir → DB save ve cache refresh sonuçlarını ayrı kontrol et. Save başarılı/refresh başarısızsa tekrar create etme; UI refresh kullan.
4. Unpublish → API detail 404, list/sitemap dışı, EN/TR'de eski içerik yok. API doğru ama sayfa eskiyse release kontrolü başarısız; private içerikle deneme yapma.
5. Birkaç tekrar GET ve Render loglarıyla her sayfa ziyaretinin bütün endpoint'leri yeniden çağırmadığını incele. 300 sn sonrası ilk istek revalidation başlatabilir; kesin zamanlı job garantisi yok. HIT/MISS header'ı tek başına inner Data Cache kanıtı değildir.
6. Önce ayrı prova ortamında cache ısıt/kesinti/recovery testi. Gerçek servis kesintisi yalnızca owner'ın bakım aralığında ve geçici API erişimi kesme/suspend işlemiyle; exact suspend UI burada doğrulanmadı. DB silme/şifre bozma yok. Isınmış public sayfa, soğuk sayfa, sitemap ve admin hata davranışını ayrı izle; servis dönünce yeniden doğrula.
7. Kendi QA kaydını kaldır, API/EN/TR/sitemap'te kalmadığını doğrula.

Public fetch 12 sn, BFF 45 sn timeout; cold start aşabilir. İlk hiç cache'lenmemiş içerikte stale fallback yoktur. Contact POST'u otomatik tekrarlayarak çift kayıt yaratmayın. Vercel çok instance/cache yayılımı yerel testle kanıtlanmaz; locale/slug/commit/zaman kaydedin. Polling veya hardcoded sahte içerik eklemeyin.

## 14. CI/CD'yi daha sonra bilinçli etkinleştirmek

CI değişiklikleri build/test eder; CD onları deployment'a taşır. GitHub Actions event'e göre workflow çalıştırır; Vercel/Render'ın Git entegrasyonları Actions'tan bağımsız deployment yapabilir.

[CI template](../deploy/templates/ci.yml) workflow dizininin dışında, **pasif**. `pull_request` ve `workflow_dispatch` var: açık PR branch'ine push PR kontrolünü tetikler; PR'sız her push otomatik CI çalıştırmaz. `push: branches: [main]` eklemek owner'ın ayrı tercihidir. Template'deki parola disposable CI PostgreSQL içindir; production secret değildir. .NET restore/build/tests/image build; frontend npm ci/types/lint/tests/build ve env testleri bulunur.

Etkinleştirmeden önce Render Auto-Deploy Off ve Vercel Git deployment politikasını doğrulayın. Owner repo kökünde:

```powershell
if (Test-Path .github/workflows/ci.yml) { throw 'Mevcut workflow üzerine yazmayın.' }
New-Item -ItemType Directory -Force -Path .github/workflows | Out-Null
Copy-Item -LiteralPath deploy/templates/ci.yml -Destination .github/workflows/ci.yml
# Önce editörde permission/action/secret review; sonra yalnızca bu dosyayı stage edin.
git add .github/workflows/ci.yml
git diff --cached -- .github/workflows/ci.yml
git diff --cached --check
# Owner'ın inceleme ve test kararından sonra:
git commit -m 'ci: enable portfolio validation'
# Push yalnızca owner'ın açık dış işlem kararıyla mevcut upstream'e yapılır.
```

`contents: read`, `persist-credentials: false`, timeout/PR güvenliği korunur. Resmi [checkout](https://github.com/actions/checkout), [setup-node](https://github.com/actions/setup-node), [setup-dotnet](https://github.com/actions/setup-dotnet) sürüm/runner gereksinimlerini aktivasyonda tekrar inceleyin; isterseniz doğrulanmış immutable SHA'ya pinleyin. Production secrets, SSH ve deploy adımı gerekmez. [Actions tetikleyicileri](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).

Başarı: owner push/PR sonrası Actions job'ları geçer; hosting kendi kendine deploy olmaz. Hata için production DB parolasını CI'ye eklemeyin. Actions quota'larını hesap/repo görünürlüğüne göre sahibi inceler. Burada workflow veya CD etkinleştirilmedi.

## 15. İzleme, maliyet, backup, rollback ve incident

### 15.1 Düzenli işletim

Render Build/Runtime logs ve Deploys, Vercel build/function logs, Neon Monitoring/usage: status/latency, bağlantı, storage ve transfer takip edilir. Retention ve panel yetkileri planınıza göre doğrulanır. Özel log paylaşmayın; tarih/endpoint/status/commit çoğu ilk tanı için yeterlidir.

Free hedef koşulludur: [Vercel Hobby](https://vercel.com/docs/plans/hobby) uygunluğu/limitler; [Render Free](https://render.com/docs/free) uyku/kullanım/transfer ve kesinti; [Neon planları](https://neon.com/docs/introduction/plans) compute/storage/transfer ve sınırlı restore penceresi. Sabit kota/ücret veya sınırsız backup iddiası yok. Güncel hesap limitini, ücretli ek hizmet ve suspension davranışını owner kontrol eder. Domain/paid upgrade isteğe bağlıdır; otomatik satın alma yok.

### 15.2 Ayrı hedefe restore

§6 backup/hash/catalog akışını tekrar kullanın; değerli veride restore provası yapın. Otomatik backup/cron bu projede yok; owner düzenli özel yedek planlar. Neon restore history, kalıcı owner yedeğinin yerine geçmez.

Owner ayrı, **yeni ve boş** hedef oluşturup §5 bağlantı/TLS ayarını yeni terminalde yapar; production env'yi kopyalayıp yanlış hedefe bağlanmaz. Aşağıdaki örnek henüz uygulanmadı:

```powershell
# PGHOST/PGDATABASE/PGUSER artık ayrı restore hedefini gösteriyor olmalı.
$restoreArchive = Read-Host 'Özel backup dosyasının tam yolu'
$restoreTarget = "$($env:PGHOST)/$($env:PGDATABASE)"
psql -X -W -v ON_ERROR_STOP=1 -c 'SELECT current_database(), current_user;'
if ($LASTEXITCODE -ne 0) { throw 'Hedef doğrulanamadı.' }
$tableCount = psql -X -W -v ON_ERROR_STOP=1 -At -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
if ($LASTEXITCODE -ne 0 -or ($tableCount | Out-String).Trim() -ne '0') { throw 'Hedef boş değil veya doğrulanamadı.' }
if ((Read-Host "Boş restore hedefini aynen yazın: $restoreTarget") -cne $restoreTarget) { throw 'Restore onaylanmadı.' }
pg_restore -W --dbname=$env:PGDATABASE --no-owner --no-privileges --exit-on-error --single-transaction $restoreArchive
if ($LASTEXITCODE -ne 0) { throw 'Restore başarısız; canlı hedefi değiştirmeyin.' }
```

`--no-owner/--no-privileges` eski owner/grant'leri taşımaz; hedefte runtime izinleri ayrıca incelenir. `--clean`/DROP yok. Restore gerçek Identity/message/session içerebilir: public uygulamaya hemen bağlamayın. History, satır sayıları, privacy ve işlev kontrolünden sonra owner bilinçli switch yapar. Eski backup session'larının yeniden geçerli olması ve privacy öncesi içerik riski ayrı revocation/sanitization gerektirir. Development yedeği production kurtarma yedeği değildir. [Neon backup/restore temelleri](https://neon.com/docs/import/migrate-from-postgres).

### 15.3 Rollback ve secret rotation

Render Deploys'te doğru eski başarılı commit → Rollback; Vercel Deployments'ta uygun önceki deployment'ın rollback/promote akışı plan/UI'de owner tarafından doğrulanır. [Render rollback](https://render.com/docs/rollbacks), [Vercel yönetimi](https://vercel.com/docs/deployments/managing-deployments). Env'nin de eskiye döndüğünü varsaymayın. Uygulama rollback'i schema'yı geri almaz; uyumsuz schema'da reviewed forward fix gerekir. Down migration/DB reset yok. Auto-deploy politikasını tekrar kontrol edin.

Gateway rotasyonu: owner yeni private key üretir, iki servis env'sini bakım aralığında eşleştirip deploy eder. Arada yeni login başarısız olabilir; mevcut DB session'ları **gateway değişince iptal olmaz**. DB parolası rotasyonu doğru branch/role'de → Render/owner private kayıtlarını güncelle → yeni bağlantı/readiness. Admin/session ihlalinde ilgili Identity security stamp/session revoke için incelenmiş bakım gerekir; gateway tek başına yeterli değil.

Incident'te önce erişimi sınırla/deployment'ı durdur, ifşa credential'ı iptal et, özel kanıtı koru ve kapsamı belirle. Repo/cache'te eski sır bulunuyorsa son dosyadan silmek yeterli değildir. Kullanıcı etkisi ve bildirim gereksinimleri ayrı değerlendirilir; toplu veri silme önerilmez.

### 15.4 Opsiyonel custom domain

Platform subdomain'leri yeterlidir. Owner domain isterse Vercel'in o domain için verdiği DNS kayıtlarını kendisi uygular; IP/CNAME uydurulmaz. TLS doğrulanınca SITE_URL, ADMIN_APP_ORIGIN ve Render origin güncellenir; frontend yeni build/deploy. Eski host-only cookie taşınmaz, yeniden login gerekir. Canonical/hreflang/sitemap, eski URL yönlendirmeleri ve geçici eski origin izni kontrol edilir. Bu fazda DNS/satın alma yoktur.

## 16. Pratik sorun giderme

§9 health/readiness/public API ve §12 token gerektirmeyen CORS/auth kontrolleri ilk tanı araçlarıdır. Body/log paylaşmadan status/zaman kaydedin.

| Belirti | Olası neden / güvenli tanı | Kurtarma ve doğrulama |
| --- | --- | --- |
| Frontend açık, içerik yok | API_INTERNAL yanlış, Render asleep; health/profile | Gerçek HTTPS URL, manuel retry; SSR gerçek veri |
| API healthy, DB unavailable | Neon auth/TLS/branch/timeout; özel log | Role/host/CA/pool düzelt; ready 200, TLS bypass yok |
| Ready 200, profile 404 | Profile eksik/unpublished | Migration/seed ayrı kontrol; §7; profile 200 |
| Contact hata | Build'deki URL, CORS, validation, 429/503 | Network ve exact preflight; rebuild; inbox'ta tek kayıt |
| Login 401 | Credential/rol/kilit | Doğru hesap ve kilit süresi; PasswordHash elle değiştirilmez |
| Login 403/503 | CSRF, gateway mismatch, API down | Origin ve private secret eşleşmesi; redeploy/login |
| Cookie saklanmıyor | HTTP, yanlış host, preview | Sabit HTTPS; Secure/HttpOnly/Path=/, Domain yok |
| CSRF 403 | Origin/JSON/header/fetch-site | Doğru UI ve ADMIN_APP_ORIGIN; kontrol kapatılmaz |
| CORS reddi | Origin/slash/preview/HTTP | Exact origin; preflight header; wildcard yok |
| Render 502/503/sleep | Cold start/crash | Runtime log, bekle ve tek retry; health+ready |
| Neon timeout | Wake-up/region/pool/host | Monitoring/direct endpoint; bağlantı fırtınası veya kör pool artırma yok |
| Published görünmüyor | Category draft, locale/cache, seed eskiyi güncellemez | API/kategori; UI refresh; EN/TR |
| Unpublished fresh yanıtta hâlâ görünüyor | Eski/yanlış deploy, response/CDN cache | Kabulü durdur; commit, API 404/list dışı durumu, HTML/RSC/CDN başlıkları ve iki dil/sitemap'i incele. Publication güvenliğini yalnız tag refresh'e bağlama. |
| Sitemap eski/hatalı | SITE_URL/API outage/publish | Dynamic sitemap ve API status; env redeploy; static draft listesi yok |
| NEXT_PUBLIC eski URL | Build'e gömülü değer | Yeni build/deploy; Network URL; browser temizliği yeterli değil |
| Docker proje bulamıyor | Root/context iki kez backend | Root backend, Dockerfile adı, context .; yerel eşdeğer build |
| Missing env/startup crash | Guard/case/underscore/key uzunluğu | §8 exact adlar; secret göstermeden düzelt; health |
| PORT hatası | Bozuk/sabit override, loopback bind | Render PORT; 0.0.0.0 logu; EXPOSE tek başına çözmez |
| Build geçti health failed | Runtime env/entrypoint/port | Build/runtime ayır; Docker Command boş; sanitized log |
| Migration hata | Role/schema/branch/SQL/concurrency | Dur, backup/history/SQL; transaction/forward fix, reset yok |
| Save kısmi başarı | DB yazıldı cache yenilenmedi | Tekrar create etme; UI refresh ve public kontrol |
| Herkes 429 | Login unknown/client/aggregate kotası veya contact shared peer | Endpoint/kota ve Retry-After'ı ayır; §11.3 ingress doğrulaması, trust-all yok |

Düzeltmeden sonra aynı minimal kontrol tekrarlanır; tekrarlanamayan hata çözülmüş sayılmaz. Development HMR için [troubleshooting](TROUBLESHOOTING.md) ve [Phase 5 raporu](PHASE_5_VERIFICATION.md) geçerlidir.

## 17. Owner'ın son kabul kaydı

- [ ] Repo/history/asset/privacy incelemesi temiz; owner özel iletişim bilgisi public değil.
- [ ] Plan uygunluğu/maliyet/suspension kararı bilinçli; ücretli kaynak otomatik açılmadı.
- [ ] Host/branch/database/role/commit doğrulandı; backup/restore planı var.
- [ ] İçerik seçimi owner'a ait; dev inbox/user/session taşınmadı.
- [ ] HTTPS/auth/CORS/proxy limiter ve hata gizliliği gerçek ortamda doğrulandı.
- [ ] Public/admin CRUD, EN/TR, sitemap, publish/unpublish/cache ve cold-start recovery kaydedildi.
- [ ] Preview secret izolasyonu ve CI/CD/auto-deploy politikası seçildi.
- [ ] Açık tarayıcı/erişilebilirlik/performance/dependency maddeleri kapatıldı veya ayrı risk kabulü yazıldı.

Gerçek işlem yapılmadan kutular işaretlenmez. Rehberin tamamlanması deployment kabulü değildir. Phase 6C ve dış işlemler için ayrı açık yetki sınırları korunur.
