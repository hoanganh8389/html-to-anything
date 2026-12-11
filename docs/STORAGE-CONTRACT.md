# `html_app_storage@1`

The contract between the browser shim and the server. The same contract is served by `html-to-anything` on a computer and by the web host at `<name>.bizcity.vn` (open-setup PHASE-004 §3.2), so a page that works on one works on the other. Owner: this repository.

## Page

`GET /` returns the artifact's HTML with two scripts inserted right after `<head>`: `window.__H2A__ = { api, lang, data, local }` (the visitor's `localStorage`, loaded before the page runs) and the shim (`src/shim.js`).

## Calls

| Call | Answer |
| --- | --- |
| `GET /__h2a/kv?area=local\|storage&shared=0\|1&key=<key>` | `{ "found": false }` or `{ "found": true, "value": "<text>" }` |
| `GET /__h2a/list?area=storage&shared=0\|1&prefix=<prefix>` | `{ "keys": ["…"] }` |
| `POST /__h2a/kv` `{ "ops": [{ "area", "shared", "op": "set"\|"delete"\|"clear", "key", "value" }] }` | `{ "ok": true }`; all operations or none |

Errors: `{ "error": "<CODE>", "message": "<plain words>" }` with 400 (`BAD_KEY`, `BAD_VALUE`, `BAD_OP`, `BAD_AREA`, `BAD_JSON`, `BAD_OPS`, `TOO_MANY_KEYS`), 413 (`TOO_LARGE`), 403 without the key.

## Scopes

| Browser API | Scope |
| --- | --- |
| `localStorage`, app run with `--data personal` (default) | `u:<visitor>:local` |
| `localStorage`, app run with `--data shared` | `shared:local` |
| `window.storage.*(…, false)` | `u:<visitor>:storage` |
| `window.storage.*(…, true)` | `shared:storage` |

The visitor is a random id in an HttpOnly cookie (one year). The app key arrives once in the link (`?k=`), then lives in an HttpOnly cookie; the address bar is cleaned.

## Limits

Key 1–200 characters · value ≤ 5 MB · ≤ 10,000 keys per scope · request body ≤ 6 MB · ≤ 1,000 operations per request.

## Shim behaviour

- `localStorage` reads are synchronous from memory; writes are batched every 250 ms, and sent at once when the page is hidden or closed.
- `window.storage` calls are sent immediately, after any pending `localStorage` writes.
- `window.claude.complete` is replaced by a clear error: AI calls only work inside Claude.
