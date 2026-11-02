# Public API contract

Base URL for native development: `http://localhost:5080`. OpenAPI JSON: `/openapi/v1.json` in Development only. All operations are asynchronous and accept request cancellation. No authentication or management endpoints are implemented in this phase.

## Content endpoints

| Method/path | Response |
| --- | --- |
| GET `/api/profile` | Public profile fields only; 404 when absent/unpublished; no owner email/phone fields |
| GET `/api/experiences` | Ordered experience array; ISO dates plus `datePrecision: "month"` |
| GET `/api/education` | Ordered education array; supplied date precision and nullable GPA |
| GET `/api/skills` | Published categories with published child skills; empty categories omitted |
| GET `/api/projects` | `{ items, page, pageSize, totalCount }` |
| GET `/api/projects/{slug}` | `{ overview, description, goal, architecture, challenges, solutions, images }`; 404 for unknown/unpublished projects or hidden category |
| GET `/api/social-links` | Ordered published HTTPS LinkedIn/GitHub profile links; other channels and unsafe URLs excluded |

`?lang=en` is the default; `?lang=tr` selects Turkish text. Other language values return 400. Project filters: `page` (1–10000), `pageSize` (1–50, default 12), optional `featured=true|false`, optional lower-case hyphenated category slug. Unknown but syntactically valid categories return an empty page. Example: `/api/projects?lang=tr&category=full-stack&page=1&pageSize=12`.

Project summaries contain `id`, `slug`, `title`, localized `summary`, nullable `imageUrl/githubUrl/demoUrl`, `isFeatured`, `{slug,name}` category and ordered technology names. Detail images have `url` and localized `alt`. Missing links, images and unverified detail sections are null/empty, never fabricated. Responses contain DTOs, not tracked entities or private fields.

## Contact

Privacy update: the public profile contract contains only `id`, `fullName`, `title`, `bio`, `location`, `avatarUrl`, `resumeUrl`. Personal contact information is not a public field. The legacy database email column is empty and is not selected into the DTO. Future administrator identities must use separate authenticated contracts. Public biography, project text and downloadable files must also be reviewed for personal information before publication.

Social links allow only HTTPS profile paths on exact LinkedIn/GitHub hosts. User information, custom ports, query strings, fragments, direct mail/phone and other communication platforms are excluded. LinkedIn is the only direct social contact channel; GitHub is a technical showcase. The frontend contact section and footer expose LinkedIn only.

POST `/api/contact?lang=en` with `Content-Type: application/json`:

```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "subject": "Project enquiry",
  "message": "I would like to discuss a software project.",
  "website": ""
}
```

- Name: 2–100 trimmed characters; email: valid address, maximum 254; subject: 3–200; message: 10–5000. Control characters are rejected, except newline/tab within messages.
- `website` is a honeypot and must be empty or omitted. A non-empty value returns 400; there is no fake success for rejected submissions.
- HTTP body limit: 32 KiB. Five attempts per direct remote IP per minute, with no queue; rejection returns 429 and Retry-After. The limiter is in-memory, resets on restart and is per API instance. It is basic abuse protection, not a distributed anti-spam service. Proxy/BFF forwarding is deferred until explicit trusted-proxy design.
- 201 means SaveChanges completed and returns `{ "message": "Your message has been saved." }` (localized). It does not mean email was sent. No email service is required and no public message-detail URL is exposed.
- Messages are plain text. Future admin/frontend views must render them as escaped text, never raw HTML. The stored message can contain literal markup without executing it in the API.
- No automatic POST retries or server-side idempotency key exist in this phase. If a client disconnects after a committed write, retrying may create a duplicate. Phase 3 must disable repeated clicks and accurately represent uncertain network results.

## Errors and privacy

400: validation/query/JSON errors; 404: absent/unpublished content; 405: unsupported methods; 413: oversized contact body; 415: unsupported content type; 429: contact rate limit; 503: database unavailable/unmigrated; 500: unexpected failure. Errors use ProblemDetails (validation adds an `errors` dictionary). Exception responses include a trace ID without credentials, SQL or stack traces.

There are no public GET routes for contact messages or site settings and no public content-write routes. Admin CRUD and Identity remain Phase 4. CORS permits only configured origins, GET/POST and Content-Type; credentials and wildcard origins are not allowed. CORS is a browser policy, not authentication or bot prevention.

`/health` is process liveness. `/health/ready` proves database connectivity with SELECT 1; it does not certify that migrations/seeding have run. These Phase 1 contracts remain unchanged.
