# Changelog

## Unreleased

- Skill: the pinned AgentLess commit is now v0.1.1 (`94f4d4b`), which adds how to read business rules written as Silk Threads. The normal workflow is unchanged. <!-- [2026-12-15 04:14 PM Johnny Chu - Chu Hoàng Anh] MAT-14 ON-06 -->
- SKILL: the pinned AgentLess commit is now experimental.3, which suggests an existing app before code for common business needs. <!-- [2026-12-12 10:56 PM Johnny Chu - Chu Hoàng Anh] AGENTLESS-PIN -->
- SKILL: when the user asks for more than the page, the route is chosen with the [AgentLess](https://github.com/hoanganh8389/agentless-skill) skill at a pinned commit, with a built-in fallback. Running a pasted page is unchanged: no extra lookup. <!-- [2026-12-12 10:18 PM Johnny Chu - Chu Hoàng Anh] AGENTLESS-PILOT -->
- `--web`: put the artifact on the web at `<name>.bizcity.vn` under your bizcity.vn account (bizcity-web workspace W05-8). The first time, it prints an address and a code; you click "Cho phép" on bizcity.vn and the command gets a key that can only create OpenVibe apps. The key is kept in your config folder (`%APPDATA%html-to-anything` or `~/.config/html-to-anything`, override `H2A_CONFIG_DIR`) and never printed; a revoked key signs in again once. Sends the link, the file or the app folder; the name comes from the page title. Other server: `H2A_BIZCITY_URL`. Until bizcity.vn opens the web version it says so and suggests `--share`.
- SKILL: the connector tool is `apps.publish_html` (+ `apps.publish_status`); `--web` on the terminal path.
- html-host: the owner's own domains (bizcity-web workspace W05-4). `POST /sites/{id}/domains` adds an alias (`sotay.tranghana.vn` opens the app, `www.` too); `DELETE /sites/{id}/domains/{domain}` removes it. Errors `SITE_DOMAIN_INVALID` (our own roots), `SITE_DOMAIN_TAKEN`, `SITE_DOMAIN_UNKNOWN`, `SITE_DOMAIN_PRIMARY`. `capabilities` now `["export", "domains"]`; deleting a site drops its aliases.
- html-host: `update` with no fields no longer writes broken SQL.

## 0.3.0 — 2026-12-11

The web version: `html-to-anything host`, the workshop of OpenVibe in the shared app factory (open-setup PHASE-005 W005-4, PHASE-004 W004-3).

- One process serves many apps, one per host name (`<name>.bizcity.vn`), with exactly the page, sandbox and storage code of the local version. Anyone with the address may open an app; a thin bar says "Ứng dụng do người dùng tạo · Báo vi phạm".
- Admin listener `/_sites/v1`: the contract `bizcity_site_provisioning@1` that Open Kế Toán speaks, so open-setup creates and runs apps the same way. Create from a link or from HTML (background job with steps), suspend / resume, checked backups, delete only when suspended with a fresh backup (soft, removed after 30 days), export, paging, `Idempotency-Key`, `capabilities: ["export"]` in `/health`.
- Every hour: back up live apps, remove long-deleted ones, warn when the disk is below 20 % free.
- Names that could pass for a sign-in or bank page are refused (`login`, `dang-nhap`, `admin`, `bizcity`, `ngan-hang`, `bank`).
- For operators: [docs/HOST.md](docs/HOST.md).
- Tests: 30 server tests (12 new, the contract end to end); browser check of html-host in Chrome and Edge at `<name>.localhost`: notes and React keep data, hostile page blocked, suspended app closed.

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
