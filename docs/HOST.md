# html-host: the web version (OpenVibe)

For people who run the server. Users never see this: they paste a link on bizcity.vn and get `https://<name>.bizcity.vn`.

`html-to-anything host` serves many apps from one process, one per host name, with exactly the page, sandbox and storage code of the local version. It is the workshop of **OpenVibe** in the shared app factory (open-setup [PHASE-005](https://github.com/hoanganh8389/bizcity-open-setup/blob/main/docs/phases/PHASE-005-OPENVIBE-NHA-MAY-CHUNG/README.md)):

```
browser ─▶ <name>.bizcity.vn ─▶ bizcity-web (sunrise.php passes the request through, Host kept) ─▶ html-host  :4400  apps
bizcity.vn (signed in) ─▶ bizcity-web REST ─▶ open-setup Site Manager ─▶ html-host  :4401  /_sites/v1
```

## Run

```bash
export H2A_PROVISION_KEY="$(openssl rand -base64 36)"   # the factory's key; also goes into the Bizcity Product row "vibe"
npx @bizcity/html-to-anything host --root /opt/html-apps --domains bizcity.vn
```

| Option | Default | Does |
| --- | --- | --- |
| `--root <folder>` | `./html-apps` | register (`host.db`), apps (`apps/<siteId>/`), backups (`backups/<siteId>/<backupId>/`) |
| `--domains <a,b>` | `bizcity.vn` | root domains an app may live under |
| `--port <n>` | 4400 | apps, chosen by the `Host` header |
| `--admin-port <n>` | 4401 | `/_sites/v1` for the factory |
| `--bind <ip>` | 127.0.0.1 | both listeners; keep it local, the proxy and the factory are on the same machine or network |
| `--report-url <url>` | `https://bizcity.vn/bao-vi-pham/` | the "Báo vi phạm" link above every app (`?app=<domain>` added) |

Node ≥ 22.13, nothing to install. In a container: mount `--root` as a volume, limit RAM and CPU (PHASE-004 Q5).

## Contract: `bizcity_site_provisioning@1`

The same contract as Open Kế Toán (master copy in bizcity-platform `docs/standard/BIZCITY-SITE-PROVISIONING-v1.md`), with the additions of PHASE-005 §3. `Authorization: Bearer <H2A_PROVISION_KEY>`; every write needs `Idempotency-Key` (same key + same request → the same answer; same key + another request → `422 IDEMPOTENCY_KEY_REUSED`). Success bodies are the objects themselves; errors are `{ ok: false, error: { code, message, requestId } }`.

| Call | Here |
| --- | --- |
| `GET /health` | `{ contract, appVersion, capabilities: ["export"], sites, attention, disk }`; `attention.disk_low` below 20 % free |
| `POST /sites` | `{ slug, domain, displayName?, owner?: { email }, externalRef?, productInput: { source: { link } \| { html, kind?: "html"\|"jsx" }, data?: "personal"\|"shared" } }` → `202 { jobId, siteId }`. Steps: `validate`, `fetch_source`, `write_files`, `activate`. A failed job frees the name. |
| `GET /sites`, `GET /sites/{id}` | paging with `limit`, `cursor`, `updatedAfter`, `status`, `attention=1`; a site also has `url`, `kind`, `data`, `source`, `lastUsedAt` |
| `POST /sites/{id}/suspend` (`{ reason? }`), `/resume` | visitors get `423` while suspended; data is kept |
| `POST /sites/{id}/backups`, `GET /sites/{id}/backups` | `VACUUM INTO` copy + the artifact, checked with `PRAGMA integrity_check`; newest 14 kept |
| `DELETE /sites/{id}` | needs suspended + a checked backup from the last 24 hours (R-DATA-1); soft delete, folder removed 30 days later |
| `GET /sites/{id}/export` | capability `export`: every stored value as JSON |
| `GET /jobs/{id}` | `{ jobId, siteId, kind, status, steps, error }`; a restart in the middle of a job fails it with `JOB_INTERRUPTED` |

Not here: `owner/reset-password` (the owner is the bizcity.vn account, there is no password in the app), `license`, `domains`, `restore` (restore by hand from `backups/` for now).

Names: `^[a-z][a-z0-9-]{2,29}$`, the reserved list of the contract, and nothing containing `login`, `dang-nhap`, `admin`, `bizcity`, `ngan-hang`, `bank` (PHASE-004 §4 L5).

## Every hour

- Back up every live app whose last backup is older than 24 hours.
- Remove the folders of apps deleted more than 30 days ago (backups stay).
- Warn in the log when the disk has less than 20 % free.

## Safety

Each app is served by the same handler as the local version, with `access: public` (no `?k=` key: anyone with the address may open it) and the banner "Ứng dụng do người dùng tạo · Báo vi phạm". The artifact runs at `/__content/` in an opaque origin (CSP `sandbox` without `allow-same-origin`), so it can neither read nor set the network's `.bizcity.vn` cookies, cannot replace the frame and can only send data to its own server (PHASE-004 §4 L1–L4). The visitor cookie set by the frame has no `Domain=`. Cookies sent to the content and the API are never read or logged.

## Check

```bash
npm test                                   # includes tests/host.test.mjs: the contract end to end
node tests/browser/host-e2e.mjs            # Chrome / Edge at <name>.localhost: data, React, hostile page, suspended app
```
