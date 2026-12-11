// One small HTTP server per app. Two pages and a data API, nothing else:
//   /            the frame (our code only): remembers the visitor, embeds /__content/ in a sandboxed iframe
//   /__content/  the artifact, with the shim injected, served with a CSP sandbox: it runs in an opaque origin,
//                so it can neither read nor set cookies (open-setup PHASE-004 \u00a74 L1\u2013L4), even when opened directly
//   /__h2a/*     the storage contract html_app_storage@1
// The frame needs the app's share key (from the link, then a cookie). The content and the API need a signed
// visitor token minted by the frame; they ignore cookies. A tunnel reaches the server from 127.0.0.1 too,
// so "local" is never taken as proof of the owner.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inlineJson } from './inline.mjs';
import { jsxPage } from './jsx.mjs';
import { openStore, StoreError } from './store.mjs';

const SHIM = readFileSync(fileURLToPath(new URL('./shim.js', import.meta.url)), 'utf8');
const MAX_BODY = 6 * 1024 * 1024;
const VISITOR = /^[a-f0-9]{32}$/;
const TOKEN_TTL_S = 12 * 3600;
export const SANDBOX = 'allow-scripts allow-forms allow-popups allow-modals allow-downloads';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type, x-h2a-token',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '600',
};

export function injectShim(html, state) {
  const tag = `<script>window.__H2A__=${inlineJson(state)};</script><script>${SHIM}</script>`;
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  if (doctype) return doctype[0] + tag + html.slice(doctype[0].length);
  return tag + html;
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string';
  res.writeHead(status, {
    'content-type': isJson ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new StoreError('TOO_LARGE', 'Request too large.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function escHtml(s) {
  return String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
}

/**
 * The page at "/": our code only. The artifact runs in the sandboxed iframe, never here.
 * banner (web host only): { text, linkText, href } — a thin bar above the app ("made by a user · report").
 */
export function framePage(title, src, lang = 'en', banner = null) {
  const t = escHtml(title);
  const bar = banner
    ? `<div class="h2a-bar">${escHtml(banner.text)} · <a href="${escHtml(banner.href)}" target="_blank" rel="noopener noreferrer">${escHtml(banner.linkText)}</a></div>`
    : '';
  return `<!DOCTYPE html>
<html lang="${lang === 'vi' ? 'vi' : 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title>
<style>html,body{margin:0;height:100%;background:#fff}body{display:flex;flex-direction:column}iframe{display:block;border:0;width:100%;flex:1}.h2a-bar{font:12px/24px system-ui,sans-serif;color:#555;background:#f4f4f5;border-bottom:1px solid #e4e4e7;padding:0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.h2a-bar a{color:#555}</style>
</head>
<body>${bar}<iframe src="${escHtml(src)}" title="${t}" sandbox="${SANDBOX}" allow="clipboard-write; fullscreen"></iframe></body>
</html>
`;
}

/**
 * CSP of the artifact: sandboxed (opaque origin: no cookies, no way out of the frame, even opened directly),
 * may load scripts, styles, fonts and images from anywhere, but may only talk to its own server
 * (open-setup PHASE-004 §4 L3: a fake page cannot send what people type to someone else's server).
 */
export function contentPolicy(req) {
  const host = /^[a-z0-9.\-]+(:\d{1,5})?$/i.test(req.headers.host ?? '') ? req.headers.host : null;
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : (req.socket?.encrypted ? 'https' : 'http');
  const self = host ? `'self' ${proto}://${host}` : "'self'";
  return `sandbox ${SANDBOX}; connect-src ${self}; form-action ${self}; base-uri 'none'`;
}

const DENIED = {
  en: ['Ask for the link', 'This app is private. Ask the person who shared it for the full link (it ends with ?k=…).'],
  vi: ['Cần đường link đầy đủ', 'Ứng dụng này là riêng tư. Hãy xin người chia sẻ đường link đầy đủ (có đuôi ?k=…).'],
};

/**
 * The request handler of one app: frame, content, storage API.
 * access: "key" (the link carries ?k=…, the default on a computer) or "public" (web host: anyone with the address).
 * banner: shown above the app on the web host (see framePage).
 */
export function createAppHandler(dir, meta, store, { lang = 'en', access = 'key', banner = null } = {}) {
  const ck = `h2a_${meta.id}_k`;
  const cv = `h2a_${meta.id}_v`;

  function scopeOf(area, shared, visitor) {
    if (area === 'local') return meta.data === 'shared' ? 'shared:local' : `u:${visitor}:local`;
    if (area === 'storage') return shared ? 'shared:storage' : `u:${visitor}:storage`;
    throw new StoreError('BAD_AREA', `Unknown area ${area}.`);
  }

  function mintToken(visitor) {
    const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_S;
    const mac = createHmac('sha256', meta.key).update(`${meta.id}.${visitor}.${exp}`).digest('base64url');
    return `${visitor}.${exp}.${mac}`;
  }
  /** The visitor a token was minted for, or null when it is forged, for another app, or expired. */
  function visitorOf(token) {
    const [visitor, exp, mac] = String(token).split('.');
    if (!VISITOR.test(visitor ?? '') || !/^\d{1,12}$/.test(exp ?? '') || Number(exp) < Date.now() / 1000) return null;
    const good = createHmac('sha256', meta.key).update(`${meta.id}.${visitor}.${exp}`).digest('base64url');
    return sameSecret(mac, good) ? visitor : null;
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://app');
    const isApi = url.pathname.startsWith('/__h2a/');
    const isContent = url.pathname === '/__content/' || url.pathname === '/__content';

    // Content and API: the signed visitor token only. Cookies (including the network's login cookies,
    // which browsers send to every *.bizcity.vn) are ignored here, never read, never logged.
    if (isApi && req.method === 'OPTIONS') return send(res, 204, '', CORS);
    const token = url.searchParams.get('t') ?? req.headers['x-h2a-token'];
    if (isContent || (isApi && token != null)) {
      const visitor = token == null ? null : visitorOf(token);
      if (!visitor) {
        const msg = lang === 'vi' ? 'Trang đã mở quá lâu. Hãy tải lại trang.' : 'This page has been open too long. Reload it.';
        return isApi ? send(res, 403, { error: 'BAD_TOKEN', message: msg }, CORS) : send(res, 403, `<!DOCTYPE html><meta charset="utf-8"><p style="font:16px system-ui;margin:2rem">${msg}</p>`);
      }
      return route(req, res, url, visitor, token, isApi ? CORS : {});
    }

    const cookies = parseCookies(req.headers.cookie);
    const setCookies = [];
    const cookieAttrs = 'Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000';

    // Access: the key in the link, remembered in a cookie. A public app (web host) needs no key.
    const fromLink = access === 'public' ? null : url.searchParams.get('k');
    if (access !== 'public' && !sameSecret(cookies[ck], meta.key)) {
      if (!sameSecret(fromLink, meta.key)) {
        const [h, p] = DENIED[lang] ?? DENIED.en;
        return send(res, 403, `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h}</title><body style="font:16px system-ui;max-width:32rem;margin:15vh auto;padding:0 16px"><h1 style="font-size:1.3rem">${h}</h1><p>${p}</p>`);
      }
      setCookies.push(`${ck}=${meta.key}; ${cookieAttrs}`);
    }
    // Visitor: who "personal" data belongs to. A browser keeps its id for a year.
    let visitor = cookies[cv];
    if (!VISITOR.test(visitor ?? '')) {
      visitor = randomBytes(16).toString('hex');
      setCookies.push(`${cv}=${visitor}; ${cookieAttrs}`);
    }
    const extra = setCookies.length ? { 'set-cookie': setCookies } : {};

    // The cookie now holds the key: drop it from the address bar (the CLI prints the link to share).
    if (fromLink !== null && req.method === 'GET' && !url.pathname.startsWith('/__h2a/')) {
      url.searchParams.delete('k');
      return send(res, 302, '', { ...extra, location: url.pathname + url.search });
    }

    return route(req, res, url, visitor, null, extra);
  }

  async function route(req, res, url, visitor, token, extra) {
    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        return send(res, 200, framePage(meta.title, `/__content/?t=${mintToken(visitor)}`, lang, banner), {
          ...extra,
          'content-security-policy': "default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
        });
      }
      if (req.method === 'GET' && token && (url.pathname === '/__content/' || url.pathname === '/__content')) {
        const appFile = join(dir, meta.kind === 'jsx' ? 'app.jsx' : 'app.html');
        if (!existsSync(appFile)) return send(res, 500, 'app file missing', extra);
        const source = readFileSync(appFile, 'utf8');
        const page = meta.kind === 'jsx' ? jsxPage(meta.title, source) : source;
        const state = { api: '/__h2a', token, lang, data: meta.data, local: store.all(scopeOf('local', false, visitor)) };
        return send(res, 200, injectShim(page, state), { ...extra, 'content-security-policy': contentPolicy(req) });
      }
      if (url.pathname === '/__h2a/kv' && req.method === 'GET') {
        const scope = scopeOf(url.searchParams.get('area'), url.searchParams.get('shared') === '1', visitor);
        const value = store.get(scope, url.searchParams.get('key') ?? '');
        return send(res, 200, value === null ? { found: false } : { found: true, value }, extra);
      }
      if (url.pathname === '/__h2a/list' && req.method === 'GET') {
        const scope = scopeOf(url.searchParams.get('area'), url.searchParams.get('shared') === '1', visitor);
        return send(res, 200, { keys: store.keys(scope, url.searchParams.get('prefix') ?? '') }, extra);
      }
      if (url.pathname === '/__h2a/kv' && req.method === 'POST') {
        let body;
        try { body = JSON.parse(await readBody(req)); } catch (e) { throw e instanceof StoreError ? e : new StoreError('BAD_JSON', 'The request is not JSON.'); }
        if (!Array.isArray(body?.ops) || body.ops.length > 1000) throw new StoreError('BAD_OPS', 'Send { ops: [...] } with at most 1000 operations.');
        store.apply(body.ops.map((o) => ({ scope: scopeOf(o.area, !!o.shared, visitor), op: o.op, key: o.key, value: o.value })));
        return send(res, 200, { ok: true }, extra);
      }
      if (url.pathname === '/__h2a/health') return send(res, 200, { ok: true, title: meta.title }, extra);
      return send(res, 404, { error: 'NOT_FOUND', message: 'Not found.' }, extra);
    } catch (e) {
      if (e instanceof StoreError) return send(res, e.code === 'TOO_LARGE' ? 413 : 400, { error: e.code, message: e.message }, extra);
      console.error(e);
      return send(res, 500, { error: 'INTERNAL', message: 'Something went wrong on the server.' }, extra);
    }
  }

  return handle;
}

/**
 * Start serving the app folder. Returns { server, port, store, close() }.
 * meta: artifact.json — { title, kind, data: 'personal'|'shared', key, id }.
 */
export async function startServer(dir, meta, { port = 4321, host = '127.0.0.1', lang = 'en', tries = 20 } = {}) {
  const store = openStore(join(dir, 'data.db'));
  const handle = createAppHandler(dir, meta, store, { lang });
  const server = createServer((req, res) => { handle(req, res).catch((e) => { console.error(e); try { send(res, 500, { error: 'INTERNAL' }); } catch { /* sent */ } }); });

  let bound = null;
  for (let i = 0; i <= tries && bound === null; i++) {
    const p = port === 0 ? 0 : port + i;
    bound = await new Promise((resolve, reject) => {
      const onError = (e) => { server.off('listening', onListening); e.code === 'EADDRINUSE' && port !== 0 ? resolve(null) : reject(e); };
      const onListening = () => { server.off('error', onError); resolve(server.address().port); };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, host);
    });
  }
  if (bound === null) { store.close(); throw new Error(`No free port from ${port} to ${port + tries}.`); }

  return {
    server, port: bound, store,
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => { store.close(); r(); }); }),
  };
}
