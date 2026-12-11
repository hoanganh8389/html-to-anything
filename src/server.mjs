// One small HTTP server per app: the artifact page (with the shim injected), its data API, and nothing else.
// Every request needs the app's share key (from the link, then a cookie), whoever and wherever it comes from:
// a tunnel reaches the server from 127.0.0.1 too, so "local" is never taken as proof of the owner.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsxPage } from './jsx.mjs';
import { openStore, StoreError } from './store.mjs';

const SHIM = readFileSync(fileURLToPath(new URL('./shim.js', import.meta.url)), 'utf8');
const MAX_BODY = 6 * 1024 * 1024;
const VISITOR = /^[a-f0-9]{32}$/;

export function injectShim(html, state) {
  const json = JSON.stringify(state).replace(/[<\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const tag = `<script>window.__H2A__=${json};</script><script>${SHIM}</script>`;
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

function send(res, status, body, headers = {}) {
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

function readBody(req) {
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

const DENIED = {
  en: ['Ask for the link', 'This app is private. Ask the person who shared it for the full link (it ends with ?k=…).'],
  vi: ['Cần đường link đầy đủ', 'Ứng dụng này là riêng tư. Hãy xin người chia sẻ đường link đầy đủ (có đuôi ?k=…).'],
};

/**
 * Start serving the app folder. Returns { server, port, store, close() }.
 * meta: artifact.json — { title, kind, data: 'personal'|'shared', key, id }.
 */
export async function startServer(dir, meta, { port = 4321, host = '127.0.0.1', lang = 'en', tries = 20 } = {}) {
  const store = openStore(join(dir, 'data.db'));
  const ck = `h2a_${meta.id}_k`;
  const cv = `h2a_${meta.id}_v`;

  function scopeOf(area, shared, visitor) {
    if (area === 'local') return meta.data === 'shared' ? 'shared:local' : `u:${visitor}:local`;
    if (area === 'storage') return shared ? 'shared:storage' : `u:${visitor}:storage`;
    throw new StoreError('BAD_AREA', `Unknown area ${area}.`);
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://app');
    const cookies = parseCookies(req.headers.cookie);
    const setCookies = [];
    const cookieAttrs = 'Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000';

    // Access: the key in the link, remembered in a cookie.
    const fromLink = url.searchParams.get('k');
    if (!sameSecret(cookies[ck], meta.key)) {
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

    try {
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        const appFile = join(dir, meta.kind === 'jsx' ? 'app.jsx' : 'app.html');
        if (!existsSync(appFile)) return send(res, 500, 'app file missing', extra);
        const page = meta.kind === 'jsx' ? jsxPage(meta.title) : readFileSync(appFile, 'utf8');
        const state = { api: '/__h2a', lang, data: meta.data, local: store.all(scopeOf('local', false, visitor)) };
        return send(res, 200, injectShim(page, state), extra);
      }
      if (req.method === 'GET' && url.pathname === '/app.jsx' && meta.kind === 'jsx') {
        return send(res, 200, readFileSync(join(dir, 'app.jsx'), 'utf8'), { ...extra, 'content-type': 'text/plain; charset=utf-8' });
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
