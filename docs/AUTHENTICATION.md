# Authentication design — Phase 4

## Decision before implementation

ASP.NET Core Identity owns private users, roles, password hashes and lockout. A PostgreSQL-backed opaque session is used instead of JWT access/refresh tokens or an ASP.NET cookie shared across domains. JWT rotation would add replay/revocation complexity; framework cookies would require coordinated persistent Data Protection keys across a separate BFF. The selected small session store uses standard cryptographic random bytes and SHA-256, not custom encryption. There is no in-memory session authority, Redis, local key file, paid service or refresh token.

The browser sends same-origin admin requests to Next.js. Next holds a random 256-bit session identifier in a host-only HttpOnly, SameSite=Strict cookie (Secure and `__Host-` prefix for HTTPS). The API stores only its hash, user ID, Identity security stamp and an absolute expiry. Next forwards the credential only in an Authorization header to the configured internal API origin; it never returns it in JSON, props, RSC, query strings or browser storage. API middleware validates expiry, security stamp and current user/role state from PostgreSQL on every authenticated request. Revocation therefore works across instances and restarts without signing/encryption secrets that could disappear. Database access itself remains secret.

Sessions expire after eight hours without silent renewal. Every successful login creates new randomness, preventing fixation. Identity locks accounts after five failed attempts for fifteen minutes; generic errors avoid account enumeration. A separate IP limiter protects login before password hashing. Public registration, password reset and user-lookup endpoints are absent. First-administrator provisioning is an explicit local CLI operation with masked password input or a private redirected test input, never startup seeding/default credentials. Existing accounts are never overwritten or silently promoted.

## Trust and write boundaries

Next validates the configured `ADMIN_APP_ORIGIN`, requires a non-simple custom header and JSON for mutations, rejects cross-site fetch metadata, and does not enable cross-origin BFF CORS. SameSite is additional protection, not the only CSRF defense. Missing/foreign Origin is rejected even for login/logout. API administration uses explicit bearer-session authentication, not ambient browser cookies, and requires the Administrator policy. Browser-provided authorization/forwarded headers cannot change BFF authority. Redirects use fixed localized paths, never arbitrary return URLs.

All admin pages are server-verified and dynamic. Admin responses use private/no-store caching, noindex and no-referrer. Public content remains independently cached and anonymous. Logout revokes the database session and clears the local cookie; if the backend is unavailable, local access is cleared and revocation uncertainty is explicitly reported. A previously stolen credential could remain valid until expiry in that failure case. Re-authentication is required after expiry. Existing tab memory cannot be revoked remotely; UI clears sensitive state on authentication loss and refreshes validation after page restoration.

After a successful committed content mutation, the BFF immediately expires fixed public cache tags and route paths in both languages. User-selected cache paths/tags are never accepted. Message operations do not invalidate public caches. A protected retry operation reports persistence and cache-refresh status separately if invalidation fails. Direct API maintenance writes bypass the Next cache; use the authenticated refresh operation afterward.

## Permanent privacy rule

The public portfolio must never expose the owner's personal phone number or primary personal email address. Public contact methods are restricted to the contact form and LinkedIn. GitHub remains only for technical portfolio showcasing. Private Identity email and contact senders must never enter public DTOs, settings, metadata or cached content. Public text writes reject contact-address/phone/link patterns; approved public asset URLs require owner review before publication.

## Local provisioning and configuration

Run `./scripts/Initialize-LocalEnvironment.ps1` to retain existing local configuration
and generate the private BFF gateway key if missing. `ADMIN_GATEWAY_KEY` is server-only
in Next.js and maps to `AdminGateway:Key` in ASP.NET Core. Login credential exchange
requires this key; browser-direct login cannot retrieve a session grant. Never put
the key in a `NEXT_PUBLIC_` variable. `ADMIN_APP_ORIGIN` is the exact browser origin,
with HTTPS required except for local loopback HTTP. `API_INTERNAL_BASE_URL` is the
server's backend address.

After starting local PostgreSQL and explicitly applying migrations, run
`./scripts/Provision-Administrator.ps1`. Enter the private email and masked password
interactively. The password needs at least 14 characters, six distinct characters,
uppercase, lowercase, digit and nonalphanumeric characters; maximum length is 128.
Provisioning is transactional and refuses existing accounts without changing their
credentials or roles. No administrator is seeded automatically. The owner must
provision their own account; test credentials are not an owner account.

## References and verification

Design references: [ASP.NET Core Identity configuration](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/identity-configuration?view=aspnetcore-10.0), [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [OWASP CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html). Installed Next.js 16.4 documentation confirms async cookies and `revalidateTag(tag, { expire: 0 })` in Route Handlers. This is an implementation design, not a claim that tests have already passed; final verification is recorded separately.
