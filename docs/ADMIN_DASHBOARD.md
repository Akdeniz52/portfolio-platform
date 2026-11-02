# Administrator workspace — Phase 4

Routes: `/en/admin/login`, `/tr/admin/login`, and authenticated `/{lang}/admin`.
The overview reads seven database counts. The sidebar links to projects, experiences,
education, skills, profile, social links, private messages and settings. Category
management is linked from projects and skills. Lists are paginated; editors include
publication and ordering controls. Project images have bilingual alternative text.
Content is plain text, not executable HTML.

All browser requests use `/api/admin/*` on Next.js. The BFF forwards only allowlisted
resources to ASP.NET Core `/api/admin/*`. Collection GET/POST and item GET/PUT/DELETE
support projects, experiences, education, skills, skill-categories, project-categories
and social-links. Profile has singleton GET/PUT. Settings has GET/PUT with four fixed
localized title/description fields. Contact-messages has paginated GET, item GET,
PATCH read state and confirmed DELETE. Dashboard and session are separate endpoints.

Existing content edits/deletes require the returned `updatedAt` version. Conflicts
return 409 without overwriting another edit. Category foreign keys remain restricted.
Only one social link per supported platform is permitted by the existing schema.
An unpublished category also hides its projects. A GPA requires explicit verification.
Profile file URLs require confirmation that the actual files were reviewed for private
contact information. No upload or arbitrary backend URL-fetching feature is provided.

Successful content writes commit before the BFF expires the fixed `portfolio` tag and
both localized layout paths. Private message changes do not refresh public caches.
If cache invalidation fails, the UI reports saved-but-not-refreshed and offers an
authenticated retry without repeating the write. Direct API maintenance writes need
a subsequent BFF refresh. Settings use last-write-wins; version checks apply to content.

The public portfolio must never expose the owner's personal phone number or primary
personal email address. Public contact methods are restricted to the contact form
and LinkedIn. GitHub is for technical showcasing. Identity emails and message senders
are private and absent from public profile contracts.

See AUTHENTICATION.md for provisioning and session boundaries. Verification remains
in progress until the checks in PHASE_4_VERIFICATION.md have been completed.
