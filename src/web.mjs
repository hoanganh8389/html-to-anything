// --web: put the artifact on the web at <name>.bizcity.vn under the user's bizcity.vn account (bizcity-web workspace W05-8).
// First run: device login — print a code, open bizcity.vn/workspace/?ma=<code>, the user clicks "Cho phép", we get a key
// that can only create OpenVibe apps (scope apps:vibe). The key is kept in the user's config folder, never printed.
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { join, resolve } from 'node:path';
import { isLink, kindOf, readMeta, SourceError, stripClaudeRuntime, titleOf } from './source.mjs';

export const DEFAULT_BASE = 'https://bizcity.vn';

export function configDir(env = process.env) {
  if (env.H2A_CONFIG_DIR) return env.H2A_CONFIG_DIR;
  if (process.platform === 'win32' && env.APPDATA) return join(env.APPDATA, 'html-to-anything');
  return join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'html-to-anything');
}

function tokenFile(dir) { return join(dir, 'bizcity.json'); }

export function readToken(dir, base) {
  try { return JSON.parse(readFileSync(tokenFile(dir), 'utf8'))[base] ?? null; } catch { return null; }
}

export function saveToken(dir, base, token) {
  mkdirSync(dir, { recursive: true });
  let all = {};
  try { all = JSON.parse(readFileSync(tokenFile(dir), 'utf8')); } catch { /* first one */ }
  if (token) all[base] = token; else delete all[base];
  writeFileSync(tokenFile(dir), JSON.stringify(all, null, 2) + '\n', { mode: 0o600 });
  try { chmodSync(tokenFile(dir), 0o600); } catch { /* Windows */ }
}

/** What to send: { link } or { html, kind, title }. */
export function webSource(arg, cwd = process.cwd()) {
  if (!arg) throw new SourceError('USAGE', 'Give an artifact: a .html / .jsx file, a public claude.ai link, or an app folder.');
  if (isLink(arg)) {
    if (!/^https:\/\//i.test(arg)) throw new SourceError('LINK_INVALID', 'The link must start with https://');
    return { link: arg };
  }
  const p = resolve(cwd, arg);
  if (!existsSync(p)) throw new SourceError('NOT_FOUND', `File not found: ${arg}`);
  if (statSync(p).isDirectory()) {
    const meta = readMeta(p);
    if (!meta) throw new SourceError('NOT_APP', `${arg} is a folder but not an app folder.`);
    const html = readFileSync(join(p, meta.kind === 'jsx' ? 'app.jsx' : 'app.html'), 'utf8');
    return { html, kind: meta.kind === 'jsx' ? 'jsx' : 'html', title: meta.title };
  }
  const kind = kindOf(p);
  if (!kind) throw new SourceError('UNKNOWN_FILE', 'Supported files: .html, .htm (web page artifacts), .jsx, .tsx (React artifacts).');
  let html = readFileSync(p, 'utf8');
  if (kind === 'html') html = stripClaudeRuntime(html);
  return { html, kind, title: kind === 'html' ? titleOf(html) : '' };
}

class WebError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status; }
}

/**
 * Publish to bizcity.vn. Returns { url, domain }.
 * io: { fetch, open(url), sleep(ms), say(line), base, dir, label, t (messages) }
 */
export async function publishWeb(arg, { name, data } = {}, io = {}) {
  const base = (io.base ?? process.env.H2A_BIZCITY_URL ?? DEFAULT_BASE).replace(/\/+$/, '');
  const dir = io.dir ?? configDir();
  const say = io.say ?? ((l) => console.log(l));
  const sleep = io.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const f = io.fetch ?? fetch;
  const t = io.t ?? MESSAGES.en;
  const src = webSource(arg);
  const api = `${base}/wp-json/bizcity-web/v1/`;

  async function call(method, path, body, token) {
    const headers = { Accept: 'application/json' };
    if (body) headers['Content-Type'] = 'application/json';
    if (token) { headers.Authorization = `Bearer ${token}`; headers['X-Bizcity-Key'] = token; }
    let res;
    try {
      res = await f(api + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw new WebError('NETWORK', t.network(base), 0);
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new WebError(j.code || `HTTP_${res.status}`, j.message || `HTTP ${res.status}`, res.status);
    return j;
  }

  async function login() {
    const d = await call('POST', 'device/start', { label: io.label ?? `html-to-anything · ${hostname()}` }).catch((e) => {
      // bizcity.vn without the web version yet (no route): say so, the caller falls back to --share.
      throw e.status === 404 ? new WebError('NOT_OPEN', t.notOpen, 404) : e;
    });
    say(t.login(d.user_code, d.verify_url));
    io.open?.(d.verify_url);
    const until = Date.now() + d.expires_in * 1000;
    while (Date.now() < until) {
      await sleep(d.interval * 1000);
      try {
        const r = await call('POST', 'device/token', { device_code: d.device_code });
        saveToken(dir, base, r.token);
        say(t.loggedIn(r.user?.name ?? ''));
        return r.token;
      } catch (e) {
        if (e.code === 'authorization_pending') continue;
        if (e.code === 'access_denied') throw new WebError('DENIED', t.denied, 403);
        throw e;
      }
    }
    throw new WebError('EXPIRED', t.expired, 400);
  }

  let token = readToken(dir, base) || await login();
  const body = { ...src, ...(name ? { name } : {}), ...(data ? { data } : {}) };
  let started;
  try {
    started = await call('POST', 'apps/vibe/start', body, token);
  } catch (e) {
    if (e.status !== 401) throw e;
    saveToken(dir, base, null); // revoked or wrong: sign in again, once
    token = await login();
    started = await call('POST', 'apps/vibe/start', body, token);
  }
  let job = started.job;
  say(t.creating(job.domain));
  let seen = 0;
  for (let i = 0; job.status === 'running' && i < 120; i++) {
    await sleep(2000);
    const r = await call('GET', `apps/vibe/job?job=${encodeURIComponent(job.job)}`, null, token);
    job = r.job;
    for (const line of (job.log ?? []).slice(seen)) say(`  · ${line.m}`);
    seen = (job.log ?? []).length;
  }
  if (job.status === 'done') return { url: job.url, domain: job.domain, workspace: `${base}/workspace/` };
  if (job.status === 'failed') throw new WebError(job.error || 'FAILED', t.failed(job.error), 0);
  throw new WebError('SLOW', t.slow(`${base}/workspace/`), 0);
}

export const MESSAGES = {
  en: {
    login: (code, url) => `\nSign in to bizcity.vn once: open ${url}\nand click "Cho phép". The code there must be ${code}.\n`,
    loggedIn: (n) => `✔ Signed in${n ? ` as ${n}` : ''}.`,
    denied: 'You did not allow this computer on bizcity.vn.',
    expired: 'The sign-in code expired. Run the command again.',
    network: (b) => `Could not reach ${b}. Check the network and try again.`,
    notOpen: 'The web version is not open on bizcity.vn yet. For now, run again with --share for a temporary link.',
    creating: (d) => `Putting it on the web at ${d}…`,
    failed: (c) => `Could not put it on the web (${c}).`,
    slow: (w) => `Still working. It will show up in ${w}`,
    done: (u) => `\n✔ On the web: ${u}\n`,
    manage: (w) => `  Manage it, add your own domain: ${w}\n`,
  },
  vi: {
    login: (code, url) => `\nĐăng nhập bizcity.vn một lần: mở ${url}\nrồi bấm "Cho phép". Mã ở đó phải là ${code}.\n`,
    loggedIn: (n) => `✔ Đã đăng nhập${n ? ` (${n})` : ''}.`,
    denied: 'Bạn đã không cho phép máy này trên bizcity.vn.',
    expired: 'Mã đăng nhập đã hết hạn. Chạy lại lệnh.',
    network: (b) => `Không tới được ${b}. Kiểm tra mạng rồi thử lại.`,
    notOpen: 'Bản web trên bizcity.vn chưa mở. Tạm thời chạy lại với --share để có link tạm.',
    creating: (d) => `Đang đưa lên web ở ${d}…`,
    failed: (c) => `Chưa đưa lên web được (${c}).`,
    slow: (w) => `Vẫn đang tạo. App sẽ hiện ở ${w}`,
    done: (u) => `\n✔ Đã lên web: ${u}\n`,
    manage: (w) => `  Quản lý, gắn tên miền riêng: ${w}\n`,
  },
};
