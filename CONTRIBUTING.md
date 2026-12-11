# Contributing

Thank you for helping people turn the pages AI makes for them into something they can keep and share.

## The most useful contribution: an artifact that does not work

Open an issue with the link (or the file) of a page that breaks, and what you expected. Remove any personal data first. Most fixes are in the shim (`src/shim.js`) or the React page (`src/jsx.mjs`).

## Code

- No runtime dependencies: Node ≥ 22.13 built-ins only.
- Words the user sees are plain, with no jargon ([SKILL.md](SKILL.md), R-PLAIN-1), in English and Vietnamese (`src/cli.mjs`).
- The storage contract [`html_app_storage@1`](docs/STORAGE-CONTRACT.md) is shared with the web version: change it only with a test and a note in the contract.
- `npm test` must pass; run `npm run test:browser` when the shim or the page changes.
- No AI attribution in commits or pull requests.
