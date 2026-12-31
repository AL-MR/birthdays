# Security and privacy

## Scope

Aam is a static, offline-capable family birthday app. It was called Kin until
version 2.0.0, and Kul Aam in that version. There are no accounts, server-side family database, authentication
tokens, analytics, or cloud sync. Use the latest deployed release. Older snapshots
of the code are not maintained as separate security branches.

Family links, QR codes, saved copies, calendar files, pictures and printed pages are
**readable, not encrypted**. Anyone receiving a family link or QR can recover
its selected names and full birth dates. A link is a portable snapshot, not a
revocable access grant. Deleting a person does not change previously shared
copies. Share only the people needed, and keep saved copies in a trusted location.

A printed calendar can have such a QR code as well. Everybody who sees the paper can scan
it, also visitors and whoever sees a photo of the wall. It is only there when "QR code" is
ticked, it holds the people of that calendar and nobody else, and the window says who can
read it.

The address of the page is such a link as well: it always holds the family on screen,
as a second copy for whoever has a bookmark of it. To show somebody the app alone, give
them the address without the part from `#` on, or choose Share and tick nobody.

Family links also stay in the browser's history, and on iPhone and iPad an app
icon added from Safari contains the family link it was made with. On a shared
computer, clear the history when you finish.

## Changes in 2.0.0

- Only the two libraries that ship inside the app (pako and PDF-LIB) can block a
  release: `npm audit --omit=dev --audit-level=low`. Reports about Vite and
  Playwright, which never reach the people using the app, are shown in the same
  run without blocking it. Before, one such report stopped every release.
- Names lose characters that nobody can see or that change the direction of the
  text around them. Characters needed by Persian names and by emoji stay.
- The browser remembers up to 300 links used on this device, as short checksums
  without names or dates, so that an old link does not ask the same thing again.
- A saved family that cannot be read is never replaced silently. The person can
  try again, save the unreadable copy as a file, or start a new family, which
  leaves that copy in place.
- The offline worker answers one more message, a request to check that every file
  is saved, or to fetch all of them again. Like the update request, it is accepted
  only from the app's own pages.
- Every release carries a fingerprint of all its files and of each one, and `npm
  test` fails when they do not match. The offline worker asks the server again when
  a file does not have the expected fingerprint. This keeps releases apart when all
  files are published at once, or `sw.js` last. It does not protect against a server
  that is under somebody else's control.

## Review and hardening: 1.14.1

The October 17, 2026 review covers imports, rendering, browser storage, service
worker messages/caching, local serving, shipped dependencies and deployment.

- Family imports retain their 30,000-character input, 21,000-byte expanded,
  150-person and 120-byte UTF-8 name limits. Streaming inflation uses small
  chunks and now accepts only the documented zlib wrapper, rejecting ignored
  trailing bytes. CRC detects accidental corruption; it does not authenticate
  the sender. Review incoming people before keeping or merging them.
- User-controlled names remain literal text through HTML escaping; browser
  tests exercise malicious-looking names through import review and the views.
  Existing calendar-export escaping prevents injected ICS fields.
- Device settings are normalized consistently on initial load and cross-tab
  merge. Invalid groups, duplicate IDs, oversized values, nested unsafe keys
  and prototype-related keys are discarded. Corrupt JSON can be replaced with
  valid settings. This is input hardening, not isolation from malicious
  software that already has access to browser storage.
- Embedded app entry points do not import the application, read saved settings
  or register a service worker. A localized notice asks the person to open the app
  separately. Sandboxed frames are also tested.
- The CSP disallows inline/evaluated scripts, objects, base-URL changes, form
  submission and child frames. The local static server additionally sends
  `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff` and a no-referrer
  policy. Worker update requests must come from an in-scope window client.
- Pako 1.0.11 and PDF-LIB 1.17.1 are explicitly locked, included in dependency
  audits and compared against the shipped files before release. The small
  bundled QR implementation is included in source analysis. jsQR, which reads the
  finished QR codes in the tests, is a development dependency only. Fonts/icons are
  local assets; exporting does not call external rendering services.
- Deployment actions are pinned to verified upstream commit IDs, checkout
  credentials are not retained, and dependency lifecycle scripts are disabled
  during CI installation. Production deployment needs both browser/unit
  verification and a clean CodeQL security analysis of application, scripts and
  Actions workflows. SARIF output is retained for review; it is not silently
  suppressed. No repository-administration permission is needed for this gate.

Run `npm test`, `npm run test:browser` and
`npm audit --omit=dev --audit-level=low` for the local checks. CodeQL runs in the
GitHub workflow. Passing checks and a zero dependency-audit count do not prove that
all vulnerabilities have been found. This is a source/dependency/browser review,
not an independent penetration test.

## Targeted XSS and injection review

The additional October 17 review follows [OWASP's XSS prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html):
output encoding is the primary protection; CSP is a separate defensive layer.
Names, search queries and the labels of groups from earlier versions are treated as text, including inside
quoted HTML attributes. Record IDs from shared data have a restricted format.
Imported links are decoded locally, not fetched or opened as supplied URLs.

Retained browser regressions exercise 13 hostile payload forms in English and
Arabic across desktop/mobile Chromium, Firefox and WebKit. They cover HTML/SVG
and MathML tags, quote breaking, closing tags, entity-encoded payloads,
`javascript:` links, nested frames, inline scripts, template expressions and DOM
clobbering. Entry paths include URL fragments, persisted family/device data and
saved copies with conflicting details. Rendering paths include the list, the band
at the top, the birthdays, the window of a person, the comparison, another date,
edit fields, sharing, reminders, print selection and preview, greetings and search.

The dedicated tests bypass CSP **only in isolated test contexts**, with service
workers blocked. A positive control first proves that a real unescaped inline
handler executes there. Attack payloads must then remain literal text, execute
no code, create no injected handlers/frames/scripts/images or JavaScript links,
and leave the real dialog control intact. Production CSP is not relaxed.
No exploitable XSS path was found in the reviewed/tested flows; this does not
constitute a guarantee against every possible payload or future regression.

Traditional server-side SQL injection, authenticated CSRF and server-side request
forgery do not have their usual entry points in this app: it has no database,
authenticated mutation endpoint or server-side URL fetching. That assessment must
be revisited if a backend, accounts or remote integrations are introduced.

## Hosting boundaries and remaining operational decisions

GitHub Pages does not provide configurable security response headers here.
`frame-ancestors` cannot be enforced through a CSP meta tag; the startup guard is
defense in depth, **not equivalent to server-enforced anti-framing**. A host that
supports response headers should serve the policy in `dist/index.html` as an
HTTP header with `frame-ancestors 'none'`, plus the headers above. Use HTTPS.
See [MDN's frame-ancestors documentation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors).

Browser storage is origin-wide, not path-isolated. Other code hosted at
`https://al-mr.github.io/` shares the origin even when its path differs.
Only trusted projects should run on that origin. A dedicated custom domain or
separate hosting origin gives the app a stronger isolation boundary; selecting and
configuring one requires the owner's domain/hosting choice. Path-specific keys
and worker cache cleanup prevent accidental collisions, not a hostile same-origin
app. Browser extensions, device compromise and account compromise also remain
outside the app's protection boundary.

Repository owners should enforce multi-factor authentication, restricted write
access, reviewed changes to main and appropriate deployment protections. These
account/administration settings were not changed by this source-code review.
Pin updates should be reviewed and retested; immutable pins do not remove the
need to trust the upstream action or its dependencies. See [GitHub's secure-use
guidance](https://docs.github.com/en/actions/reference/security/secure-use).

## Reporting a concern

Do not put real family links, dates, backup files, credentials or private
screenshots into public issues or logs. Use GitHub's private vulnerability
reporting option if the repository owner has enabled it. Otherwise contact the
owner through a private channel they provide; do not assume public issues are
private. Use synthetic records when reproducing a problem.
