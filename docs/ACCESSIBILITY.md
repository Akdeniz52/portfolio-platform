# Phase 5C accessibility review

Scope: public EN/TR portfolio and existing administration, 6 November 2026. This is a targeted WCAG 2.2 AA alignment review, **not certification or a complete assistive-technology audit**.

## Verified fixes

1. Public/contact and admin/login/input boundaries used decorative `--line` colors with insufficient contrast. CSS-token contrast tests failed in both themes before the fix. Dedicated `--control-border` colors now exceed 3:1 against background, soft, surface and card colors. Decorative borders, typography and navy/blue identity are unchanged. Primary/secondary/error text meet 4.5:1 and cyan focus tokens meet 3:1 in these tested pairs. Gradients, opacity, every interactive state and browser-rendered pixels are not covered by these token tests.
2. Project listing cards skipped from the page h1 to h3. Listings now request h2; homepage cards retain h3 below their section h2. Existing styles apply identically to both levels. A semantic heading regression covers the listing case.

Non-text contrast interpretation: [W3C SC 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). Control boundaries and focus cues are evaluated separately from decorative lines.

## Automated checks

- `tests/accessibility.test.tsx`: axe-core 4.14.0 on English/Turkish contact + login forms, and delete-confirmation dialog. No reported violations in tested DOMs; color-contrast is explicitly disabled in JSDOM because it has no layout/paint engine. Escape and trigger focus restoration are tested separately with Testing Library user-event; no deletion occurs.
- `tests/contrast.test.ts`: actual CSS variable values, relative luminance and unrounded contrast ratios for both themes.
- Existing navigation/admin/contact tests retain labels, validation/error relationships, date persistence, submission feedback, modal dismissal, and mobile admin menu closure coverage.
- Source review: contact inputs have visible labels, required semantics, autocomplete/type, aria-invalid and error descriptions; status feedback follows the completed request. Native form fields/selects and Radix dialogs are retained. CSS reduced-motion disables transitions/animations and smooth scrolling; Motion Reveal uses `useReducedMotion` and never initially hides content. This source review is not a screen-reader test.

## Actual browser observations

Only the supported ChatGPT in-app browser was exposed alongside MCP Apps. Firefox/WebKit engines were not exposed by the browser connector; no unsafe alternate automation was installed. No independent Firefox/WebKit pass is claimed.

Production home, project listing, project detail and admin login were measured at requested widths **320, 375, 390, 768, 1024, 1440**. Document scroll width equalled client width in every sampled case (public content widths were 15px smaller where a scrollbar was present). One main h1 was observed on the homepage. These are reflow measurements, not screenshots of every page/theme combination or 200%/400% zoom certification.

Observed working: light theme switch; EN→TR navigation; Turkish project listing→detail; mobile menu Enter opening; Shift+Tab wrapping within the public modal; Escape closure; login with Enter; authenticated dashboard; mobile admin menu Enter opening and destination selection closing its overlay; experience-create form labels and Tab advancing from company to position. No real portfolio field was saved during UI checks.

Limits: native date `.fill()` produced an empty value in browser automation. A subsequent real ArrowUp/ArrowRight segment test entered `1900-01-01` and retained it after changing the company field; no record was saved. CDP `Input.dispatchMouseEvent` and `Input.dispatchKeyEvent` timed out on Back to list, and an earlier `Runtime.evaluate` timed out after project navigation (the subsequent snapshot confirmed navigation succeeded). These tool failures are not counted as application failures or passing manual checks. Full select interaction, every CRUD dialog, all focus-return cases, inbox screen-reader operation, text zoom and screen-reader output remain unverified. Automated dialog/focus tests do not substitute for those checks.

## Acceptance

Code fixes and measured checks can be accepted separately. Broad cross-browser/accessibility acceptance remains **conditional** on the unverified manual/engine matrix above. No complete WCAG claim is made. Phase 5D requires owner approval and should retain this checklist.
