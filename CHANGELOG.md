# Changelog

## 0.2.0 — 2026-12-11

The page now runs the way the web version at `<name>.bizcity.vn` will (open-setup PHASE-004 W004-13):

- `/` is a frame with no script of its own; the artifact runs in a sandboxed iframe at `/__content/`, served with a CSP `sandbox` header (no `allow-same-origin`), so it runs in an opaque origin even when opened directly: it can neither read nor set cookies, cannot replace the frame, and can only send data to its own server (`connect-src 'self'`).
- Storage calls from the artifact carry a signed visitor token (12 hours, HMAC with the app key) instead of cookies; with a token the API answers any origin and reads no cookie. Contract `html_app_storage@1`, extended without breaking.
- `sessionStorage` and `document.cookie` get harmless in-memory replacements in the opaque origin, so pages that touch them do not crash.
- React artifacts: the source is embedded in the page instead of fetched.
- Tests: 18 server tests (4 new: frame sandbox, content CSP even when opened directly, forged / expired / other-app tokens refused, token API without cookies); browser check in Chrome and Edge, including a hostile page that tries to set a cookie, read cookies, send data out and replace the frame — all blocked.

## 0.1.0 — 2026-12-11

- Published to npm as `@bizcity/html-to-anything` (the unscoped name belongs to an unrelated package).
- Paste a link, it runs: no questions (R-LINK-1, R-NOASK-1..3 in SKILL.md). Any link to one web page works, not only claude.ai.
- One command runs a Claude artifact (public claude.ai link, `.html`, `.jsx` / `.tsx`) as a web app at its own address.
- `localStorage` and Claude's `window.storage` (personal and shared) are kept in `data.db` (Node's built-in SQLite).
- Every link carries the app's key; `--data personal|shared`; `--lan`; `--share` (cloudflared or localhost.run).
- `export` (all data as JSON) and `promote` (business-doc.md draft for Clone Everything).
