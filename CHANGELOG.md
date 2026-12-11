# Changelog

## 0.1.0 — 2026-12-11

- Published to npm as `@bizcity/html-to-anything` (the unscoped name belongs to an unrelated package).
- Paste a link, it runs: no questions (R-LINK-1, R-NOASK-1..3 in SKILL.md). Any link to one web page works, not only claude.ai.
- One command runs a Claude artifact (public claude.ai link, `.html`, `.jsx` / `.tsx`) as a web app at its own address.
- `localStorage` and Claude's `window.storage` (personal and shared) are kept in `data.db` (Node's built-in SQLite).
- Every link carries the app's key; `--data personal|shared`; `--lan`; `--share` (cloudflared or localhost.run).
- `export` (all data as JSON) and `promote` (business-doc.md draft for Clone Everything).
