# Benchmarks

What was measured, on one Windows 11 machine, Node 24.15.0, Chrome, 2026-12-11. N is small: read these as a first check, not as a guarantee.

## From a link to a running page

| Input | Runs | Time from the command to the page answering |
| --- | --- | --- |
| A public claude.ai artifact link (a 43 KB scoring sheet, downloaded each time) | 3 | 1.5 s, 1.6 s, 2.0 s |

Includes Node start, downloading the artifact from claude.ai, creating the app folder and `data.db`, and the first request. Does not include `npx` downloading the package the first time.

## Data stays

| Check | Result |
| --- | --- |
| `npm test`: server, storage scopes, all-or-nothing batches, input limits, key required, link import, promote | 14 / 14 pass |
| Chrome: an HTML artifact keeps personal notes across a reload; a shared board reaches a second person; the second person does not see the first person's notes | pass |
| Chrome: a React artifact (`.jsx`) compiles in the browser and its count survives closing the page | pass |
| Chrome: the real claude.ai scoring sheet keeps its `localStorage` key across a reload | pass |
| 0.2.0, Chrome and Edge: all of the above inside the sandboxed frame | pass |
| 0.2.0, Chrome and Edge: a hostile page, framed and opened directly, cannot set or read cookies, send data to another server, or replace the frame | pass (blocked) |

Not measured yet: Safari and Firefox (no such browser on this machine), `--share` through a real tunnel, `--lan` from a second device, many visitors at once.

Reproduce: `npm test`, then `npm i -D playwright-core && node tests/browser/e2e.mjs <your artifact link>`.
