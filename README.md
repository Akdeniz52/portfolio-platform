# Abdullah Akdeniz — Developer Portfolio

A bilingual personal software developer portfolio built with **Next.js 16**, **ASP.NET Core 10**, and **PostgreSQL**. The application combines a Premium Dark and Light public showcase with database-backed content management, localized project demo media, and a security-focused Backend-for-Frontend (BFF) administration workspace.

> **Deployment status:** The application is complete and verified locally against PostgreSQL 17, with Docker and cloud deployment configurations prepared for **Vercel**, **Render**, and **Neon**. Public production deployment is pending final hosting rollout.

---

## Key Features

- **Bilingual Localization (EN / TR):** Dedicated `/en` and `/tr` routes serving localized profile, experience, education, skills, project descriptions, gallery alt text, and demo videos.
- **Premium Dark & Light Themes:** Responsive desktop and mobile layouts styled with consistent dark and light theme tokens.
- **Database-Backed Content Model:** Projects, technologies, ordered screenshot galleries, work experience, education, skills, social links, and site settings are stored in PostgreSQL and served dynamically.
- **Interactive Project Detail Pages:** Native HTML5 demo video playback (`preload="none"`, non-autoplay, language-matched MP4s) and responsive 16:9 screenshot galleries with full-size image links.
- **Protected Administration Workspace:** Private `/en/admin` and `/tr/admin` CMS for creating, editing, ordering, publishing, and unpublishing portfolio records and reviewing contact messages.
- **Persistent Contact Form:** Validated visitor inquiries stored privately in PostgreSQL with rate limiting and honeypot filtering.
- **SEO & Fresh Publication State:** Structured JSON-LD metadata, bilingual alternates, dynamic `/sitemap.xml` reflecting live published projects, and `no-store` headers preventing withdrawn draft disclosure.
- **Layered Security Controls:** Server-side hashed admin sessions, BFF gateway authentication, strict Origin/header CSRF validation, account lockout, and request rate limiting.

---

## Featured Projects

Interactive English and Turkish walkthrough videos and complete screenshot galleries for both projects are integrated directly into the portfolio's `/en/projects/[slug]` and `/tr/projects/[slug]` detail views.

### RecoMind

An embedding-based personalized **movie, TV series, and book recommendation platform** operating over a verified catalog of **4,916 real records** (2,077 movies, 984 TV series, and 1,855 books). Built with Django REST Framework, an isolated FastAPI recommendation service, PostgreSQL, and `pgvector`, the ranking engine combines 384-dimensional Sentence Transformers (`all-MiniLM-L6-v2`) embeddings with rating-weighted K-means taste clustering, cosine similarity, cold-start fallbacks, and diversity penalties.

- **Team & Role:** Developed by a three-person Computer Engineering graduation project team. My contribution focused on the **recommendation engine, embedding pipelines, offline ETL scripts, and PostgreSQL/`pgvector` integration**.
- **Portfolio Media:** 10 full-HD screenshots and localized EN/TR demo walkthroughs (`frontend/public/media/projects/recomind/`).

![RecoMind personalized movie recommendations](frontend/public/media/projects/recomind/screenshots/06-personalized-movies.webp)

*Preview uses TMDB poster imagery for catalog demonstration; this product uses the TMDB API but is not endorsed or certified by TMDB.*

### DocuMind

An AI-assisted **document management and cross-lingual semantic search platform** built with **ASP.NET Core**, **Next.js**, **FastAPI**, **PostgreSQL**, and **`pgvector`**. Uploaded PDF and DOCX documents pass through an asynchronous Python AI pipeline supporting PyMuPDF text extraction, parallel **Tesseract OCR fallback** for image-only pages, **Google Gemini** summarization and 10-keyword extraction, and local multilingual embeddings (`paraphrase-multilingual-MiniLM-L12-v2`) for hybrid literal and semantic search across Turkish and English queries.

- **Portfolio Media:** 7 full-HD screenshots and localized EN/TR demo walkthroughs showing live PDF upload, Gemini processing, cross-lingual semantic search, and authenticated inline PDF preview (`frontend/public/media/projects/documind/`).

![DocuMind cross-lingual Turkish semantic search results](frontend/public/media/projects/documind/screenshots/03-turkish-semantic-search.webp)

---

## Technology Stack

| Layer | Verified Implementation |
| --- | --- |
| **Frontend** | Next.js 16.4.6 (App Router), React 19, TypeScript 5.9, Tailwind CSS 4, `next-themes`, `lucide-react`, `react-hook-form`, `zod` |
| **Backend** | ASP.NET Core 10 (.NET 10), C#, layered architecture (`Domain`, `Application`, `Infrastructure`, `Api`) |
| **Database** | PostgreSQL 17, Entity Framework Core 10, Npgsql, explicit SQL migrations |
| **Auth & Security** | ASP.NET Core Identity, server-side SHA-256 hashed sessions, Next.js Admin BFF proxy, `HttpOnly`/`SameSite=Strict` cookies, exact-Origin CSRF checks, login & contact rate limiting |
| **Testing** | xUnit 2.9 + `Microsoft.AspNetCore.Mvc.Testing` (against disposable PostgreSQL databases), Vitest 5, Testing Library, `axe-core`, ESLint, `tsc --noEmit` |
| **Hosting (Planned)** | Vercel (frontend), Render (Docker backend), Neon (managed PostgreSQL) — configured in `deploy/`, not yet publicly deployed |

---

## Architecture

The public site and administration workspace are served by Next.js, which communicates with the ASP.NET Core REST API over internal server-to-server requests. Browser contact submissions post directly to the API under explicit CORS rules. Administrative actions never expose raw bearer tokens to the browser: Next.js acts as a BFF that stores the session token in an `HttpOnly` cookie, validates same-origin CSRF headers, and forwards authenticated requests with a server-only gateway key.

```mermaid
flowchart LR
    Browser[Browser] -->|Public SSR / Media| Next[Next.js 16 Frontend]
    Browser -->|Admin UI + HttpOnly Cookie + CSRF| BFF[Next.js Admin BFF]
    Browser -->|POST /api/contact via explicit CORS| API[ASP.NET Core 10 API]
    Next -->|Public GET, no-store on projects| API
    BFF -->|Bearer Session + Gateway Key| API
    API -->|EF Core / Npgsql| DB[(PostgreSQL 17)]
```

### Repository Layout

```text
frontend/                              Next.js 16 App Router, TypeScript, public & admin UI, static demo media
backend/Portfolio.slnx                 .NET 10 layered solution (Domain, Application, Infrastructure, Api)
backend/tests/Portfolio.Tests/         xUnit unit and disposable-PostgreSQL integration tests
deploy/                                Production environment templates (Render, Vercel) and rehearsal guards
scripts/                               Local environment, database, provisioning, and verification helpers
docs/                                  Architecture, API, database, security, and deployment documentation
docker-compose.yml                     Local PostgreSQL, API, and frontend orchestration
```

---

## Local Development

Prerequisites: **Docker Desktop** (Linux containers, Compose v2+), or **Node.js 22+**, **.NET 10 SDK**, and **PostgreSQL 17** for native execution.

### Restarting an Existing Local Environment

If this workspace already has an initialized Docker PostgreSQL volume:

```powershell
docker compose up -d
```

> Never run `docker compose down -v` during normal development — the `-v` flag deletes the PostgreSQL data volume.

### Fresh Checkout Setup (Empty Database)

1. Generate local ignored environment settings (never commit `.env`):

```powershell
./scripts/Initialize-LocalEnvironment.ps1
```

2. Start PostgreSQL, build services, apply EF Core migrations explicitly, seed baseline content once, and bring up the stack:

```powershell
docker compose up -d postgres
docker compose build
docker compose run --rm api dotnet ef database update --no-build --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api
docker compose run --rm api dotnet run --project src/Portfolio.Api --no-build --no-launch-profile -- --seed
docker compose up -d
```

3. Provision a local administrator account interactively (no default credentials exist):

```powershell
./scripts/Provision-Administrator.ps1
```

Once running, the public application is available at `http://localhost:3000/en` and `http://localhost:3000/tr`, the admin workspace at `http://localhost:3000/en/admin`, and API health checks at `http://localhost:5080/health` and `http://localhost:5080/health/ready`.

For native Windows execution, build/test commands, and troubleshooting, see [docs/DATABASE.md](docs/DATABASE.md) and [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

---

## Security and Privacy

- **Private Contact Handling:** Visitor contact submissions are validated and persisted privately in PostgreSQL; no owner email address or phone number is exposed through public APIs.
- **Publication Boundary:** Draft projects and items inside unpublished categories return `404` publicly and are excluded from `/sitemap.xml`. Project pages and API fetches enforce `no-store` caching so withdrawn content does not reappear.
- **Administrative Protection:** Admin endpoints require an explicitly provisioned Identity account, server-side hashed session validation, a server-only gateway key, strict Origin + `X-Admin-Request` CSRF checks, account lockout, and rate limiting.
- **Media Validation:** Project demo video fields are restricted by server-side validation to same-origin `/media/projects/*.mp4` paths, preventing arbitrary external or tracking embeds.
- **Secret Management:** Local `.env` files, database dumps, and private credentials are excluded by `.gitignore`. All production database connection strings and gateway secrets are supplied exclusively through hosting environment variables.

---

## Documentation

| Topic | Document |
| --- | --- |
| System Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Frontend Architecture | [docs/FRONTEND.md](docs/FRONTEND.md) |
| REST API Contracts | [docs/API.md](docs/API.md) |
| Database & Migrations | [docs/DATABASE.md](docs/DATABASE.md) |
| Authentication & Admin CMS | [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) · [docs/ADMIN_DASHBOARD.md](docs/ADMIN_DASHBOARD.md) |
| Security & Privacy | [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md) · [docs/PRIVACY_UPDATE.md](docs/PRIVACY_UPDATE.md) |
| Deployment Architecture & Guide | [docs/DEPLOYMENT_ARCHITECTURE.md](docs/DEPLOYMENT_ARCHITECTURE.md) · [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) |
| Project Media Content Sheet | [docs/PROJECT_MEDIA_CONTENT.md](docs/PROJECT_MEDIA_CONTENT.md) |
| Troubleshooting | [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |

---

## Author

**Abdullah Akdeniz — Software Developer**

GitHub: https://github.com/Akdeniz52
