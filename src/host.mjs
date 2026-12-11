// html-host: many apps on one server, one per host name (<name>.bizcity.vn). The workshop of OpenVibe
// (open-setup PHASE-005): the factory (open-setup Site Manager) creates and runs apps through the contract
// bizcity_site_provisioning@1, the same one Open Kế Toán speaks.
//
// Two listeners, both on 127.0.0.1 by default:
//   public  the apps. The proxy in front (bizcity-web, sunrise.php) forwards the visitor's request with its Host.
//           Each app is served by exactly the handler of the local version (frame, sandboxed content, storage API).
//   admin   /_sites/v1 with "Authorization: Bearer <key>" (env H2A_PROVISION_KEY). Only the factory calls it.
//
// Layout of --root:
//   host.db                               the register: sites, jobs, idempotency keys, backups
//   apps/<siteId>/app.html|app.jsx        the artifact
//   apps/<siteId>/data.db                 its data (html_app_storage@1)
//   backups/<siteId>/<backupId>/          data.db + the artifact, checked after each copy
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAppHandler, readBody, send } from './server.mjs';
import { loadLink, SourceError, stripClaudeRuntime, titleOf } from './source.mjs';
import { LIMITS, openStore, StoreError } from './store.mjs';

export const CONTRACT = 'bizcity_site_provisioning@1';
/** Optional commands this workshop has (open-setup PHASE-005 §3). No owner password, no licence, no restore yet.
 *  domains: the owner's own domain (tranghana.vn) as an extra door to an app (bizcity-web PHASE-05 W05-4). */
export const CAPABILITIES = ['export', 'domains'];
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

const SLUG_RE = /^[a-z][a-z0-9-]{2,29}$/;
const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const RESERVED = new Set('www mail webmail ftp cpanel whm api admin open erp ketoan kiot app apps static cdn ns1 ns2 smtp pop imap test demo'.split(' '));
/** A name containing one of these could pass for a sign-in or bank page (open-setup PHASE-004 §4 L5). */
const BANNED_PARTS = ['login', 'dang-nhap', 'dangnhap', 'admin', 'bizcity', 'ngan-hang', 'nganhang', 'bank'];
const IDEM_RE = /^[A-Za-z0-9._:-]{8,128}$/;
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const BACKUP_FRESH = DAY;        // delete needs a checked backup at most this old
const BACKUP_STALE = 26 * HOUR;  // attention flag
const BACKUP_KEEP = 14;          // per app
const PURGE_AFTER = 30 * DAY;    // a deleted app can be brought back until then
const DISK_LOW = 0.2;

const MESSAGES = {
  PROVISION_KEY_INVALID: 'Thiếu hoặc sai khoá gọi xưởng.',
  IDEMPOTENCY_KEY_REQUIRED: 'Lệnh ghi cần header Idempotency-Key (8–128 ký tự).',
  IDEMPOTENCY_KEY_REUSED: 'Idempotency-Key này đã dùng cho một lệnh khác.',
  VALIDATION_FAILED: 'Thiếu hoặc sai trường.',
  SITE_SLUG_INVALID: 'Tên chỉ gồm chữ thường không dấu, số và dấu gạch, dài 3–30 ký tự, bắt đầu bằng chữ, và không được giống trang đăng nhập hay ngân hàng.',
  SITE_DOMAIN_INVALID: 'Tên miền không hợp lệ hoặc không thuộc tên miền gốc được phép.',
  SITE_SLUG_TAKEN: 'Tên này đã có người dùng.',
  SITE_DOMAIN_TAKEN: 'Tên miền này đã có người dùng.',
  SITE_NOT_FOUND: 'Không có ứng dụng này.',
  SITE_DOMAIN_UNKNOWN: 'Ứng dụng không có tên miền này.',
  SITE_DOMAIN_PRIMARY: 'Không bỏ được tên miền chính của ứng dụng.',
  JOB_NOT_FOUND: 'Không có việc này.',
  SITE_BUSY: 'Ứng dụng đang có một việc khác chạy. Thử lại sau ít phút.',
  SITE_STATE_INVALID: 'Ứng dụng không ở trạng thái cho phép lệnh này.',
  SITE_NOT_SUSPENDED: 'Phải khoá ứng dụng trước khi xoá.',
  SITE_BACKUP_REQUIRED: 'Cần một bản sao lưu đã kiểm trong 24 giờ trước khi xoá.',
  CURSOR_INVALID: 'Con trỏ phân trang không hợp lệ.',
  NOT_FOUND: 'Không có đường này.',
  TOO_LARGE: 'Yêu cầu quá lớn.',
  BAD_JSON: 'Thân yêu cầu không phải JSON.',
  INTERNAL: 'Có lỗi ở máy chủ.',
};
const HTTP = {
  PROVISION_KEY_INVALID: 401, IDEMPOTENCY_KEY_REQUIRED: 400, VALIDATION_FAILED: 400, SITE_SLUG_INVALID: 400, SITE_DOMAIN_INVALID: 400,
  CURSOR_INVALID: 400, BAD_JSON: 400, SITE_NOT_FOUND: 404, SITE_DOMAIN_UNKNOWN: 404, JOB_NOT_FOUND: 404, NOT_FOUND: 404, SITE_SLUG_TAKEN: 409, SITE_DOMAIN_TAKEN: 409, SITE_DOMAIN_PRIMARY: 409,
  SITE_BUSY: 409, SITE_STATE_INVALID: 409, SITE_NOT_SUSPENDED: 409, SITE_BACKUP_REQUIRED: 409, IDEMPOTENCY_KEY_REUSED: 422, TOO_LARGE: 413,
};

class HostError extends Error {
  constructor(code, message) { super(message ?? MESSAGES[code] ?? code); this.code = code; }
}

const now = () => new Date().toISOString();
const newId = () => Date.now().toString(36).padStart(9, '0') + randomBytes(8).toString('hex');
const sha256 = (s) => createHash('sha256').update(s).digest();

/** Check a slug: null when fine, else the error code. */
export function checkSlug(slug) {
  if (typeof slug !== 'string' || !SLUG_RE.test(slug) || slug.endsWith('-') || slug.includes('--') || RESERVED.has(slug)) return 'SITE_SLUG_INVALID';
  if (BANNED_PARTS.some((p) => slug.includes(p))) return 'SITE_SLUG_INVALID';
  return null;
}

function openRegister(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS sites (
      site_id TEXT PRIMARY KEY, slug TEXT NOT NULL, domain TEXT NOT NULL, display_name TEXT NOT NULL,
      status TEXT NOT NULL, kind TEXT, data_mode TEXT NOT NULL, secret TEXT NOT NULL, source TEXT,
      owner_email TEXT, external_ref TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      suspended_at TEXT, suspend_reason TEXT, deleted_at TEXT, purge_after TEXT, purged_at TEXT,
      last_backup_at TEXT, last_used_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS sites_slug ON sites(slug) WHERE status != 'deleted';
    CREATE UNIQUE INDEX IF NOT EXISTS sites_domain ON sites(domain) WHERE status != 'deleted';
    CREATE INDEX IF NOT EXISTS sites_updated ON sites(updated_at, site_id);
    CREATE TABLE IF NOT EXISTS jobs (
      job_id TEXT PRIMARY KEY, site_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL,
      steps TEXT NOT NULL, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS jobs_site ON jobs(site_id, status);
    CREATE TABLE IF NOT EXISTS idem (
      idem_key TEXT PRIMARY KEY, request_hash TEXT NOT NULL, response TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS backups (
      backup_id TEXT PRIMARY KEY, site_id TEXT NOT NULL, created_at TEXT NOT NULL, bytes INTEGER NOT NULL,
      reason TEXT NOT NULL, verified INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS backups_site ON backups(site_id, created_at);
    CREATE TABLE IF NOT EXISTS site_domains (
      domain TEXT PRIMARY KEY, site_id TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS site_domains_site ON site_domains(site_id);
  `);
  return db;
}

function dirSize(dir) {
  if (!existsSync(dir)) return null;
  let n = 0;
  for (const f of readdirSync(dir, { withFileTypes: true })) n += f.isDirectory() ? dirSize(join(dir, f.name)) : statSync(join(dir, f.name)).size;
  return n;
}

function page(heading, text) {
  return `<!DOCTYPE html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading}</title><body style="font:16px system-ui;max-width:32rem;margin:15vh auto;padding:0 16px"><h1 style="font-size:1.3rem">${heading}</h1><p>${text}</p>`;
}

/**
 * Start html-host. Returns { publicPort, adminPort, tick(), close() }.
 * opts: root (folder), key (provisioning key), domains (allowed root domains), reportUrl, bind, port, adminPort,
 *       fetchImpl (tests), schedule (run the hourly backup / purge timer; default true).
 */
export async function startHost(opts) {
  const {
    root, key, domains = ['bizcity.vn'], reportUrl = 'https://bizcity.vn/bao-vi-pham/',
    bind = '127.0.0.1', port = 4400, adminPort = 4401, fetchImpl, schedule = true, log = console,
  } = opts;
  if (typeof key !== 'string' || key.length < 24) throw new Error('The provisioning key (H2A_PROVISION_KEY) must be at least 24 characters.');
  const keyHash = sha256(key);
  const roots = domains.map((d) => d.toLowerCase().replace(/^\*?\./, ''));
  mkdirSync(join(root, 'apps'), { recursive: true });
  mkdirSync(join(root, 'backups'), { recursive: true });
  const db = openRegister(join(root, 'host.db'));
  const appDir = (id) => join(root, 'apps', id);

  const q = {
    site: db.prepare('SELECT * FROM sites WHERE site_id = ?'),
    byDomain: db.prepare("SELECT * FROM sites WHERE domain = ? AND status IN ('active', 'suspended')"),
    byAlias: db.prepare("SELECT s.* FROM site_domains d JOIN sites s ON s.site_id = d.site_id WHERE d.domain = ? AND s.status IN ('active', 'suspended')"),
    aliases: db.prepare('SELECT domain FROM site_domains WHERE site_id = ? ORDER BY created_at, domain'),
    aliasOwner: db.prepare('SELECT site_id FROM site_domains WHERE domain = ?'),
    insertAlias: db.prepare('INSERT INTO site_domains (domain, site_id, created_at) VALUES (?, ?, ?)'),
    dropAlias: db.prepare('DELETE FROM site_domains WHERE domain = ? AND site_id = ?'),
    dropAliases: db.prepare('DELETE FROM site_domains WHERE site_id = ?'),
    slugTaken: db.prepare("SELECT 1 FROM sites WHERE slug = ? AND status != 'deleted'"),
    domainTaken: db.prepare("SELECT 1 FROM sites WHERE domain = ? AND status != 'deleted'"),
    insertSite: db.prepare(`INSERT INTO sites (site_id, slug, domain, display_name, status, kind, data_mode, secret, source, owner_email, external_ref, created_at, updated_at)
                            VALUES (?, ?, ?, ?, 'provisioning', NULL, ?, ?, ?, ?, ?, ?, ?)`),
    job: db.prepare('SELECT * FROM jobs WHERE job_id = ?'),
    insertJob: db.prepare("INSERT INTO jobs (job_id, site_id, kind, status, steps, error, created_at, updated_at) VALUES (?, ?, ?, 'queued', ?, NULL, ?, ?)"),
    saveJob: db.prepare('UPDATE jobs SET status = ?, steps = ?, error = ?, updated_at = ? WHERE job_id = ?'),
    busy: db.prepare("SELECT 1 FROM jobs WHERE site_id = ? AND status IN ('queued', 'running') LIMIT 1"),
    idem: db.prepare('SELECT * FROM idem WHERE idem_key = ?'),
    insertIdem: db.prepare('INSERT INTO idem (idem_key, request_hash, response, created_at) VALUES (?, ?, ?, ?)'),
    backups: db.prepare('SELECT * FROM backups WHERE site_id = ? ORDER BY created_at DESC'),
    lastGoodBackup: db.prepare('SELECT * FROM backups WHERE site_id = ? AND verified = 1 ORDER BY created_at DESC LIMIT 1'),
    insertBackup: db.prepare('INSERT INTO backups (backup_id, site_id, created_at, bytes, reason, verified) VALUES (?, ?, ?, ?, ?, ?)'),
    dropBackup: db.prepare('DELETE FROM backups WHERE backup_id = ?'),
    counts: db.prepare('SELECT status, COUNT(*) AS n FROM sites GROUP BY status'),
    live: db.prepare("SELECT * FROM sites WHERE status IN ('active', 'suspended')"),
    toPurge: db.prepare("SELECT * FROM sites WHERE status = 'deleted' AND purged_at IS NULL AND purge_after IS NOT NULL AND purge_after < ?"),
    touch: db.prepare('UPDATE sites SET last_used_at = ? WHERE site_id = ?'),
  };
  const update = (id, fields) => {
    const cols = Object.keys(fields);
    db.prepare(`UPDATE sites SET ${[...cols.map((c) => `${c} = ?`), 'updated_at = ?'].join(', ')} WHERE site_id = ?`).run(...cols.map((c) => fields[c]), now(), id);
  };

  // A server restarted in the middle of a job: the job is gone (contract: JOB_INTERRUPTED).
  for (const j of db.prepare("SELECT * FROM jobs WHERE status IN ('queued', 'running')").all()) {
    q.saveJob.run('failed', j.steps, JSON.stringify({ code: 'JOB_INTERRUPTED', message: 'Máy chủ khởi động lại giữa chừng.' }), now(), j.job_id);
    if (j.kind === 'provision') update(j.site_id, { status: 'deleted', deleted_at: now() });
  }

  // ---- apps (public listener) -------------------------------------------------------------------------------
  const open = new Map(); // siteId → { handler, store }
  const lastTouch = new Map();
  function closeApp(id) {
    const a = open.get(id);
    if (a) { a.store.close(); open.delete(id); }
  }
  function appOf(site) {
    let a = open.get(site.site_id);
    if (!a) {
      const dir = appDir(site.site_id);
      const store = openStore(join(dir, 'data.db'));
      const meta = { title: site.display_name, kind: site.kind, data: site.data_mode, key: site.secret, id: site.site_id.slice(-12) };
      const banner = { text: 'Ứng dụng do người dùng tạo', linkText: 'Báo vi phạm', href: `${reportUrl}${reportUrl.includes('?') ? '&' : '?'}app=${encodeURIComponent(site.domain)}` };
      a = { store, handler: createAppHandler(dir, meta, store, { lang: 'vi', access: 'public', banner }) };
      open.set(site.site_id, a);
    }
    return a;
  }

  async function handlePublic(req, res) {
    const host = String(req.headers.host ?? '').toLowerCase().replace(/:\d+$/, '');
    const name = host.replace(/^www\./, '');
    const site = DOMAIN_RE.test(host) ? q.byDomain.get(host) ?? q.byAlias.get(name) : undefined;
    const isApi = String(req.url).startsWith('/__h2a/');
    if (!site) {
      return isApi ? send(res, 404, { error: 'SITE_NOT_FOUND', message: MESSAGES.SITE_NOT_FOUND })
        : send(res, 404, page('Không có ứng dụng ở địa chỉ này', 'Kiểm lại đường link, hoặc hỏi người đã gửi link cho bạn.'));
    }
    if (site.status === 'suspended') {
      return isApi ? send(res, 423, { error: 'SITE_SUSPENDED', message: 'Ứng dụng đang tạm khoá.' }, { 'access-control-allow-origin': '*' })
        : send(res, 423, page('Ứng dụng đang tạm khoá', 'Ứng dụng này tạm thời không mở được. Dữ liệu vẫn được giữ.'));
    }
    const t = Date.now();
    if (t - (lastTouch.get(site.site_id) ?? 0) > HOUR) { lastTouch.set(site.site_id, t); q.touch.run(now(), site.site_id); }
    return appOf(site).handler(req, res);
  }

  // ---- jobs ---------------------------------------------------------------------------------------------------
  function createJob(siteId, kind, steps) {
    const id = newId();
    const t = now();
    q.insertJob.run(id, siteId, kind, JSON.stringify(steps.map((k) => ({ key: k, status: 'pending' }))), t, t);
    return id;
  }
  /** Run a job in the background. work(step) gets step(key) to mark progress; a thrown error fails the job. */
  function runJob(jobId, work, onFail) {
    setImmediate(async () => {
      const j = q.job.get(jobId);
      const steps = JSON.parse(j.steps);
      const save = (status, error = null) => q.saveJob.run(status, JSON.stringify(steps), error && JSON.stringify(error), now(), jobId);
      let current = null;
      const step = (k) => {
        if (current) current.status = 'done';
        current = steps.find((s) => s.key === k);
        if (current) current.status = 'running';
        save('running');
      };
      save('running');
      try {
        await work(step);
        for (const s of steps) if (s.status !== 'done') s.status = 'done';
        save('done');
      } catch (e) {
        if (current) current.status = 'failed';
        const code = e instanceof HostError || e instanceof SourceError || e instanceof StoreError ? e.code : (j.kind === 'provision' ? 'SITE_PROVISION_FAILED' : 'SITE_JOB_FAILED');
        if (!(e instanceof HostError || e instanceof SourceError || e instanceof StoreError)) log.error?.(`[html-host] job ${jobId} (${j.kind}) failed:`, e);
        save('failed', { code, message: e instanceof SourceError || e instanceof HostError ? e.message : (MESSAGES[code] ?? 'Việc không chạy xong.') });
        try { onFail?.(); } catch (e2) { log.error?.(e2); }
      }
    });
  }

  function backupNow(site, reason) {
    const backupId = newId();
    const dir = join(root, 'backups', site.site_id, backupId);
    mkdirSync(dir, { recursive: true });
    const src = appDir(site.site_id);
    const a = open.get(site.site_id);
    if (a) a.store.backupTo(join(dir, 'data.db'));
    else { const s = openStore(join(src, 'data.db')); try { s.backupTo(join(dir, 'data.db')); } finally { s.close(); } }
    for (const f of ['app.html', 'app.jsx']) if (existsSync(join(src, f))) copyFileSync(join(src, f), join(dir, f));
    // Check the copy: it opens and SQLite finds nothing wrong.
    const check = new DatabaseSync(join(dir, 'data.db'), { readOnly: true });
    let ok = false;
    try { ok = check.prepare('PRAGMA integrity_check').get()?.integrity_check === 'ok'; } finally { check.close(); }
    const t = now();
    q.insertBackup.run(backupId, site.site_id, t, dirSize(dir) ?? 0, reason, ok ? 1 : 0);
    if (!ok) throw new HostError('SITE_BACKUP_FAILED', 'Bản sao lưu không qua được bước kiểm.');
    update(site.site_id, { last_backup_at: t });
    // Keep the newest BACKUP_KEEP.
    for (const old of q.backups.all(site.site_id).slice(BACKUP_KEEP)) {
      rmSync(join(root, 'backups', site.site_id, old.backup_id), { recursive: true, force: true });
      q.dropBackup.run(old.backup_id);
    }
    return backupId;
  }

  // ---- contract objects -------------------------------------------------------------------------------------
  function siteOut(s) {
    const backupAgeHours = s.last_backup_at ? Math.round((Date.now() - Date.parse(s.last_backup_at)) / HOUR * 10) / 10 : null;
    const attention = [];
    if (s.status === 'suspended') attention.push('suspended');
    if (s.status === 'deleted') attention.push('deleted');
    if (s.status === 'active' && !s.last_backup_at && Date.now() - Date.parse(s.created_at) > BACKUP_STALE) attention.push('backup_missing');
    if (s.status !== 'deleted' && s.last_backup_at && Date.now() - Date.parse(s.last_backup_at) > BACKUP_STALE) attention.push('backup_stale');
    const dataFile = join(appDir(s.site_id), 'data.db');
    return {
      siteId: s.site_id, slug: s.slug, displayName: s.display_name, status: s.status,
      domains: [{ domain: s.domain, primary: true }, ...q.aliases.all(s.site_id).map((d) => ({ domain: d.domain, primary: false }))], url: `https://${s.domain}`,
      appVersion: VERSION, kind: s.kind, data: s.data_mode, source: s.source,
      dbSizeBytes: s.status !== 'deleted' && existsSync(dataFile) ? statSync(dataFile).size : null,
      lastBackupAt: s.last_backup_at, backupAgeHours, lastUsedAt: s.last_used_at,
      createdAt: s.created_at, updatedAt: s.updated_at, externalRef: s.external_ref,
      suspendedAt: s.suspended_at, suspendReason: s.suspend_reason,
      deletedAt: s.deleted_at, purgeAfter: s.purge_after, purgedAt: s.purged_at,
      attention,
    };
  }
  function jobOut(j) {
    return { jobId: j.job_id, siteId: j.site_id, kind: j.kind, status: j.status, steps: JSON.parse(j.steps), error: j.error ? JSON.parse(j.error) : null };
  }
  function disk() {
    try {
      const s = statfsSync(root);
      const free = s.bavail * s.bsize, total = s.blocks * s.bsize;
      return { freeBytes: free, totalBytes: total, freeRatio: total ? Math.round(free / total * 1000) / 1000 : null, low: total ? free / total < DISK_LOW : false };
    } catch { return null; }
  }

  // ---- commands ---------------------------------------------------------------------------------------------
  function needSite(id) {
    const s = q.site.get(id);
    if (!s) throw new HostError('SITE_NOT_FOUND');
    return s;
  }
  function notBusy(id) { if (q.busy.get(id)) throw new HostError('SITE_BUSY'); }

  function createSite(body) {
    const b = body && typeof body === 'object' ? body : {};
    const slug = typeof b.slug === 'string' ? b.slug.trim().toLowerCase() : '';
    const domain = typeof b.domain === 'string' ? b.domain.trim().toLowerCase() : '';
    const bad = checkSlug(slug);
    if (bad) throw new HostError(bad);
    if (!DOMAIN_RE.test(domain) || !roots.some((r) => domain.endsWith(`.${r}`) && domain.length > r.length + 1)) throw new HostError('SITE_DOMAIN_INVALID');
    const input = b.productInput && typeof b.productInput === 'object' ? b.productInput : {};
    const src = input.source && typeof input.source === 'object' ? input.source : {};
    const link = typeof src.link === 'string' && /^https:\/\//i.test(src.link) ? src.link : null;
    const html = typeof src.html === 'string' && src.html.length ? src.html : null;
    if (!link === !html) throw new HostError('VALIDATION_FAILED', 'productInput.source cần đúng một trong hai: link (https) hoặc html.');
    if (html && Buffer.byteLength(html) > LIMITS.valueBytes) throw new HostError('TOO_LARGE', 'Trang dài quá 5 MB.');
    const kind = html ? (src.kind === 'jsx' ? 'jsx' : 'html') : null;
    const dataMode = input.data === 'shared' ? 'shared' : 'personal';
    const displayName = typeof b.displayName === 'string' && b.displayName.trim() ? b.displayName.trim().slice(0, 120) : (html ? titleOf(html) : '') || slug;
    const externalRef = typeof b.externalRef === 'string' ? b.externalRef.slice(0, 120) : null;
    const ownerEmail = typeof b.owner?.email === 'string' ? b.owner.email.trim().toLowerCase().slice(0, 254) : null;
    if (q.slugTaken.get(slug)) throw new HostError('SITE_SLUG_TAKEN');
    if (q.domainTaken.get(domain)) throw new HostError('SITE_DOMAIN_TAKEN');

    const siteId = newId();
    const t = now();
    q.insertSite.run(siteId, slug, domain, displayName, dataMode, randomBytes(24).toString('base64url'), link ?? 'html', ownerEmail, externalRef, t, t);
    const jobId = createJob(siteId, 'provision', ['validate', 'fetch_source', 'write_files', 'activate']);
    runJob(jobId, async (step) => {
      step('validate');
      step('fetch_source');
      let content, k;
      if (link) ({ content, kind: k } = await loadLink(link, fetchImpl));
      else { content = kind === 'html' ? stripClaudeRuntime(html) : html; k = kind; }
      step('write_files');
      const dir = appDir(siteId);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, k === 'jsx' ? 'app.jsx' : 'app.html'), content);
      openStore(join(dir, 'data.db')).close();
      step('activate');
      const title = typeof b.displayName === 'string' && b.displayName.trim() ? displayName : (k === 'html' && titleOf(content)) || displayName;
      update(siteId, { status: 'active', kind: k, display_name: title });
    }, () => {
      // A failed provision frees the name.
      update(siteId, { status: 'deleted', deleted_at: now(), purge_after: now() });
      rmSync(appDir(siteId), { recursive: true, force: true });
    });
    return { status: 202, body: { jobId, siteId } };
  }

  function lifecycle(id, kind, check, steps, work) {
    const s = needSite(id);
    check(s);
    notBusy(id);
    const jobId = createJob(id, kind, steps);
    runJob(jobId, (step) => work(s, step));
    return { status: 202, body: { jobId } };
  }
  /** The owner's own domain as an extra door. Not under our roots (those are names we hand out), not used by any app. */
  function addDomain(id, body) {
    const s = needSite(id);
    if (!['active', 'suspended'].includes(s.status)) throw new HostError('SITE_STATE_INVALID');
    if (body?.primary === true) throw new HostError('VALIDATION_FAILED', 'Chưa đổi được tên miền chính; chỉ thêm tên miền phụ (primary: false).');
    const domain = typeof body?.domain === 'string' ? body.domain.trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '') : '';
    if (!DOMAIN_RE.test(domain) || roots.some((r) => domain === r || domain.endsWith(`.${r}`))) throw new HostError('SITE_DOMAIN_INVALID');
    const owner = q.aliasOwner.get(domain);
    if (owner?.site_id === id) return { status: 200, body: siteOut(s) };
    if (owner || q.domainTaken.get(domain)) throw new HostError('SITE_DOMAIN_TAKEN');
    q.insertAlias.run(domain, id, now());
    update(id, {});
    return { status: 200, body: siteOut(needSite(id)) };
  }
  function removeDomain(id, domain) {
    const s = needSite(id);
    const d = String(domain).toLowerCase().replace(/^www\./, '');
    if (d === s.domain) throw new HostError('SITE_DOMAIN_PRIMARY');
    if (q.aliasOwner.get(d)?.site_id !== id) throw new HostError('SITE_DOMAIN_UNKNOWN');
    q.dropAlias.run(d, id);
    update(id, {});
    return { status: 200, body: siteOut(needSite(id)) };
  }

  const commands = {
    suspend: (id, body) => lifecycle(id, 'suspend', (s) => { if (s.status !== 'active') throw new HostError('SITE_STATE_INVALID'); }, ['suspend'], (s, step) => {
      step('suspend');
      closeApp(id);
      update(id, { status: 'suspended', suspended_at: now(), suspend_reason: typeof body?.reason === 'string' ? body.reason.slice(0, 200) : null });
    }),
    resume: (id) => lifecycle(id, 'resume', (s) => { if (s.status !== 'suspended') throw new HostError('SITE_STATE_INVALID'); }, ['resume'], (s, step) => {
      step('resume');
      update(id, { status: 'active', suspended_at: null, suspend_reason: null });
    }),
    backup: (id) => lifecycle(id, 'backup', (s) => { if (!['active', 'suspended'].includes(s.status)) throw new HostError('SITE_STATE_INVALID'); }, ['backup', 'verify'], (s, step) => {
      step('backup');
      backupNow(s, 'manual');
      step('verify');
    }),
    delete: (id) => lifecycle(id, 'delete', (s) => {
      if (s.status !== 'suspended') throw new HostError('SITE_NOT_SUSPENDED');
      const b = q.lastGoodBackup.get(id);
      if (!b || Date.now() - Date.parse(b.created_at) > BACKUP_FRESH) throw new HostError('SITE_BACKUP_REQUIRED');
    }, ['delete'], (s, step) => {
      step('delete');
      closeApp(id);
      q.dropAliases.run(id); // the owner's domains are free again
      update(id, { status: 'deleted', deleted_at: now(), purge_after: new Date(Date.now() + PURGE_AFTER).toISOString() });
    }),
  };

  function listSites(url) {
    const status = url.searchParams.get('status');
    if (url.searchParams.get('attention') === '1') {
      const items = db.prepare('SELECT * FROM sites ORDER BY updated_at, site_id').all().map(siteOut).filter((s) => s.attention.length && (!status || s.status === status));
      return { items, next: null };
    }
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 100));
    const where = [], args = [];
    if (status) { where.push('status = ?'); args.push(status); }
    const after = url.searchParams.get('updatedAfter');
    if (after) {
      if (Number.isNaN(Date.parse(after))) throw new HostError('VALIDATION_FAILED', 'updatedAfter phải là thời điểm ISO 8601.');
      where.push('updated_at > ?'); args.push(new Date(after).toISOString());
    }
    const cursor = url.searchParams.get('cursor');
    if (cursor) {
      let c;
      try { c = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); } catch { throw new HostError('CURSOR_INVALID'); }
      if (!Array.isArray(c) || typeof c[0] !== 'string' || typeof c[1] !== 'string') throw new HostError('CURSOR_INVALID');
      where.push('(updated_at > ? OR (updated_at = ? AND site_id > ?))'); args.push(c[0], c[0], c[1]);
    }
    const rows = db.prepare(`SELECT * FROM sites ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY updated_at, site_id LIMIT ?`).all(...args, limit + 1);
    const more = rows.length > limit;
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return { items: items.map(siteOut), next: more ? Buffer.from(JSON.stringify([last.updated_at, last.site_id])).toString('base64url') : null };
  }

  function health() {
    const sites = Object.fromEntries(q.counts.all().map((r) => [r.status, r.n]));
    const attention = {};
    for (const s of db.prepare('SELECT * FROM sites').all().map(siteOut)) for (const a of s.attention) attention[a] = (attention[a] ?? 0) + 1;
    const d = disk();
    if (d?.low) attention.disk_low = 1;
    return { contract: CONTRACT, appVersion: VERSION, capabilities: CAPABILITIES, sites, attention, disk: d };
  }

  function exportSite(id) {
    const s = needSite(id);
    if (s.purged_at || !existsSync(join(appDir(id), 'data.db'))) throw new HostError('SITE_NOT_FOUND');
    const a = open.get(id);
    const store = a ? a.store : openStore(join(appDir(id), 'data.db'));
    try {
      return { siteId: s.site_id, slug: s.slug, domain: s.domain, displayName: s.display_name, exportedAt: now(), data: store.dump().map((r) => ({ scope: r.scope, key: r.key, value: r.value, updatedAt: r.updated_at })) };
    } finally { if (!a) store.close(); }
  }

  // ---- admin listener ---------------------------------------------------------------------------------------
  async function handleAdmin(req, res) {
    const requestId = randomBytes(6).toString('hex');
    const fail = (e) => {
      const code = e instanceof HostError || e instanceof StoreError ? e.code : 'INTERNAL';
      if (code === 'INTERNAL') log.error?.(`[html-host] ${requestId}`, e);
      return send(res, HTTP[code] ?? (code === 'INTERNAL' ? 500 : 400), { ok: false, error: { code, message: code === 'INTERNAL' ? MESSAGES.INTERNAL : e.message, requestId } });
    };
    try {
      const url = new URL(req.url, 'http://admin');
      const auth = String(req.headers.authorization ?? '');
      const given = auth.startsWith('Bearer ') ? auth.slice(7) : '';
      if (!timingSafeEqual(sha256(given), keyHash)) throw new HostError('PROVISION_KEY_INVALID');
      if (!url.pathname.startsWith('/_sites/v1/')) throw new HostError('NOT_FOUND');
      const parts = url.pathname.slice('/_sites/v1/'.length).split('/').filter(Boolean).map(decodeURIComponent);
      const m = req.method;

      if (m === 'GET') {
        if (parts[0] === 'health' && parts.length === 1) return send(res, 200, health());
        if (parts[0] === 'sites' && parts.length === 1) return send(res, 200, listSites(url));
        if (parts[0] === 'sites' && parts.length === 2) return send(res, 200, siteOut(needSite(parts[1])));
        if (parts[0] === 'sites' && parts[2] === 'backups' && parts.length === 3) {
          needSite(parts[1]);
          return send(res, 200, { items: q.backups.all(parts[1]).map((b) => ({ backupId: b.backup_id, createdAt: b.created_at, bytes: b.bytes, reason: b.reason, verified: !!b.verified })) });
        }
        if (parts[0] === 'sites' && parts[2] === 'export' && parts.length === 3) return send(res, 200, exportSite(parts[1]));
        if (parts[0] === 'jobs' && parts.length === 2) {
          const j = q.job.get(parts[1]);
          if (!j) throw new HostError('JOB_NOT_FOUND');
          return send(res, 200, jobOut(j));
        }
        throw new HostError('NOT_FOUND');
      }

      if (m !== 'POST' && m !== 'DELETE') throw new HostError('NOT_FOUND');
      const idemKey = String(req.headers['idempotency-key'] ?? '');
      if (!IDEM_RE.test(idemKey)) throw new HostError('IDEMPOTENCY_KEY_REQUIRED');
      const raw = m === 'POST' ? await readBody(req).catch((e) => { throw e instanceof StoreError ? new HostError('TOO_LARGE') : e; }) : '';
      let body = {};
      if (raw.trim()) { try { body = JSON.parse(raw); } catch { throw new HostError('BAD_JSON'); } }
      const requestHash = sha256(`${m} ${url.pathname}\n${raw}`).toString('hex');
      const seen = q.idem.get(idemKey);
      if (seen) {
        if (seen.request_hash !== requestHash) throw new HostError('IDEMPOTENCY_KEY_REUSED');
        const r = JSON.parse(seen.response);
        return send(res, r.status, r.body);
      }

      let out;
      if (m === 'POST' && parts[0] === 'sites' && parts.length === 1) out = createSite(body);
      else if (m === 'POST' && parts[0] === 'sites' && parts.length === 3 && parts[2] === 'suspend') out = commands.suspend(parts[1], body);
      else if (m === 'POST' && parts[0] === 'sites' && parts.length === 3 && parts[2] === 'resume') out = commands.resume(parts[1]);
      else if (m === 'POST' && parts[0] === 'sites' && parts.length === 3 && parts[2] === 'backups') out = commands.backup(parts[1]);
      else if (m === 'DELETE' && parts[0] === 'sites' && parts.length === 2) out = commands.delete(parts[1]);
      else if (m === 'POST' && parts[0] === 'sites' && parts.length === 3 && parts[2] === 'domains') out = addDomain(parts[1], body);
      else if (m === 'DELETE' && parts[0] === 'sites' && parts.length === 4 && parts[2] === 'domains') out = removeDomain(parts[1], parts[3]);
      else throw new HostError('NOT_FOUND');
      q.insertIdem.run(idemKey, requestHash, JSON.stringify(out), now());
      return send(res, out.status, out.body);
    } catch (e) { return fail(e); }
  }

  // ---- housekeeping -----------------------------------------------------------------------------------------
  /** Daily backup of every live app, purge of apps deleted long enough ago. Runs hourly; exported for tests. */
  function tick() {
    for (const s of q.live.all()) {
      if (s.last_backup_at && Date.now() - Date.parse(s.last_backup_at) < DAY) continue;
      if (q.busy.get(s.site_id)) continue;
      const jobId = createJob(s.site_id, 'backup', ['backup', 'verify']);
      runJob(jobId, (step) => { step('backup'); backupNow(s, 'scheduled'); step('verify'); });
    }
    for (const s of q.toPurge.all(now())) {
      rmSync(appDir(s.site_id), { recursive: true, force: true });
      update(s.site_id, { purged_at: now() });
    }
    const d = disk();
    if (d?.low) log.warn?.(`[html-host] disk low: ${Math.round(d.freeRatio * 100)}% free`);
  }

  const wrap = (fn) => (req, res) => { fn(req, res).catch((e) => { log.error?.(e); try { send(res, 500, { error: 'INTERNAL' }); } catch { /* sent */ } }); };
  const publicServer = createServer(wrap(handlePublic));
  const adminServer = createServer(wrap(handleAdmin));
  const listen = (srv, p) => new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(p, bind, () => resolve(srv.address().port)); });
  const publicPort = await listen(publicServer, port);
  const adminPortBound = await listen(adminServer, adminPort);
  const timer = schedule ? setInterval(tick, HOUR) : null;
  timer?.unref?.();
  if (schedule) setImmediate(tick);

  return {
    publicPort, adminPort: adminPortBound, tick,
    close: () => new Promise((r) => {
      if (timer) clearInterval(timer);
      for (const id of [...open.keys()]) closeApp(id);
      publicServer.closeAllConnections?.(); adminServer.closeAllConnections?.();
      let n = 2;
      const done = () => { if (--n === 0) { db.close(); r(); } };
      publicServer.close(done); adminServer.close(done);
    }),
  };
}
