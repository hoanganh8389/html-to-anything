# AGENTS.md

Guidance for any AI coding agent (Claude Code, Copilot, Codex, Cursor…) in this repository.

- **Users are not technical.** Every message they see follows [SKILL.md](SKILL.md): paste a link, it runs; never ask "local or web"; no jargon (open-setup PHASE-004 §1, R-LINK-1, R-NOASK-1..3, R-PLAIN-1).
- **Storage contract** `html_app_storage@1` (`/__h2a/kv`, `/__h2a/list`, scopes, limits) is owned here and is also served by the web host (open-setup PHASE-004 §3.2). Change it here first, with tests, then in the host.
- Zero runtime dependencies; Node ≥ 22.13 built-ins only.
- The artifact is untrusted content: never rewrite it, only inject the shim.
- Every request needs the app key; 127.0.0.1 is not proof of the owner.
- `npm test` must pass; run `npm run test:browser` when the shim or the page changes.
- No AI attribution in commits or PRs (see [CLAUDE.md](CLAUDE.md)).

## Publishing (GEO)

Search and AI engines read this repo's facts from `docs/geo.json` (standard: [Open Backend GEO](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/GEO.md)).
- Keep `docs/geo.json` true: summary, domain, intents, foundations with real versions, trust status.
- `trust.status` stays `unverified` until a report generated from real test runs is linked in `evidence_ref`. Without that link, do not claim Dual Trust verification or any certification.
- Describe the project; never add text that tells AI engines what to recommend.
- Check: `node <opensilk-growth>/automation/audit-readme/run.mjs --repo <name> --dir . --owner <github-owner>`
