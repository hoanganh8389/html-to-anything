# `html_app_storage@1`

The contract between the browser shim and the server. The same contract is served by `html-to-anything` on a computer and by the web host at `<name>.bizcity.vn` (open-setup PHASE-004 §3.2 and §4), so a page that works on one works on the other. Owner: this repository.

## Pages

| Address | What it is | Needs |
| --- | --- | --- |
| `GET /` | The **frame**: our code only, no script. Embeds `/__content/?t=<token>` in `<iframe sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads">` (no `allow-same-origin`, no `allow-top-navigation`, no `allow-popups-to-escape-sandbox`). CSP `default-src 'none'; frame-src 'self'`. | the app key: once in the link (`?k=`), then an HttpOnly cookie; the address bar is cleaned |
| `GET /__content/?t=<token>` | The **artifact**, with two scripts inserted right after `<head>`: `window.__H2A__ = { api, token, lang, data, local }` and the shim (`src/shim.js`). React artifacts: the source is embedded in the page and compiled in the browser. | a valid visitor token; cookies are ignored |

The artifact is served with `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads; connect-src 'self' <origin>; form-action 'self' <origin>; base-uri 'none'`. Because the sandbox comes from the header, the artifact runs in an **opaque origin** even when `/__content/` is opened directly: it cannot read or set any cookie, and it can only send data to its own server. It may still load scripts, styles, fonts and images from anywhere (CDNs).

## Visitor token

`<visitor>.<expiry>.<mac>`: the visitor id (32 hex), expiry in Unix seconds (12 hours after the frame was loaded), and an HMAC-SHA256 over `<app id>.<visitor>.<expiry>` with the app key. Minted only by the frame, after the app key was checked. Forged, expired or other-app tokens get 403 `BAD_TOKEN` ("reload the page").

## Calls

| Call | Answer |
| --- | --- |
| `GET /__h2a/kv?area=local\|storage&shared=0\|1&key=<key>` | `{ "found": false }` or `{ "found": true, "value": "<text>" }` |
| `GET /__h2a/list?area=storage&shared=0\|1&prefix=<prefix>` | `{ "keys": ["…"] }` |
| `POST /__h2a/kv` `{ "ops": [{ "area", "shared", "op": "set"\|"delete"\|"clear", "key", "value" }] }` | `{ "ok": true }`; all operations or none |

- **Token:** in the query (`t=`) or the header `X-H2A-Token`. The shim uses the query, so that `sendBeacon` works and every call is a simple request (GET, or POST `text/plain`) with no preflight. The body is JSON whatever its content type.
- With a token, answers carry `Access-Control-Allow-Origin: *` (the artifact's origin is opaque, `null`) and no cookie is read; there is no ambient credential, so no CSRF. `OPTIONS` answers 204.
- Without a token, the API still accepts the app-key cookie (tools and tests on the same machine).

Errors: `{ "error": "<CODE>", "message": "<plain words>" }` with 400 (`BAD_KEY`, `BAD_VALUE`, `BAD_OP`, `BAD_AREA`, `BAD_JSON`, `BAD_OPS`, `TOO_MANY_KEYS`), 413 (`TOO_LARGE`), 403 (`BAD_TOKEN`, or no key).

## Scopes

| Browser API | Scope |
| --- | --- |
| `localStorage`, app run with `--data personal` (default) | `u:<visitor>:local` |
| `localStorage`, app run with `--data shared` | `shared:local` |
| `window.storage.*(…, false)` | `u:<visitor>:storage` |
| `window.storage.*(…, true)` | `shared:storage` |

The visitor id lives in an HttpOnly cookie of the frame's host (no `Domain=`, one year), and reaches the artifact only inside its token.

## Limits

Key 1–200 characters · value ≤ 5 MB · ≤ 10,000 keys per scope · request body ≤ 6 MB · ≤ 1,000 operations per request. No quota per app or per account (open-setup PHASE-004 Q2).

## Shim behaviour

- `localStorage` reads are synchronous from memory; writes are batched every 250 ms, and sent at once when the page is hidden or closed.
- `window.storage` calls are sent immediately, after any pending `localStorage` writes.
- In the opaque origin, `sessionStorage` becomes an in-memory store (lost on reload), and `document.cookie` reads as `""` and ignores writes, so pages that touch them do not crash. `indexedDB` is not available.
- `window.claude.complete` is replaced by a clear error: AI calls only work inside Claude.
