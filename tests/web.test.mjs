// --web (bizcity-web W05-8): device login once, key kept, then start + job on a fake bizcity.vn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publishWeb, readToken, webSource } from '../src/web.mjs';

function fakeBizcity() {
  const st = { approved: false, denied: false, tokens: new Set(), starts: [], opened: [], polls: 0 };
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const j = body ? JSON.parse(body) : {};
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    const path = req.url.replace('/wp-json/bizcity-web/v1/', '');
    const auth = (req.headers.authorization || '').replace('Bearer ', '');
    if (path === 'device/start') return send(200, { device_code: 'D'.repeat(40), user_code: 'BCDF-GHJK', verify_url: 'http://x/workspace/?ma=BCDF-GHJK#ket-noi', interval: 0, expires_in: 60 });
    if (path === 'device/token') {
      st.polls++;
      if (st.denied) return send(403, { code: 'access_denied', message: 'no' });
      if (!st.approved) { if (st.polls >= 2) st.approved = true; return send(400, { code: 'authorization_pending', message: 'wait' }); }
      const tok = 'bzk_' + 'a'.repeat(39) + st.tokens.size; st.tokens.add(tok);
      return send(200, { token: tok, user: { name: 'Trang' } });
    }
    if (!st.tokens.has(auth)) return send(401, { code: 'TOKEN_INVALID', message: 'revoked' });
    if (path === 'apps/vibe/start') { st.starts.push(j); return send(200, { status: 'running', job: { job: 'j1', domain: 'bangdiem.bizcity.vn', status: 'running', log: [] } }); }
    if (path.startsWith('apps/vibe/job')) return send(200, { status: 'done', job: { job: 'j1', domain: 'bangdiem.bizcity.vn', status: 'done', url: 'https://bangdiem.bizcity.vn', log: [{ m: 'Xong.' }] } });
    send(404, { code: 'NOPE' });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, st, base: `http://127.0.0.1:${server.address().port}` })));
}

test('--web: signs in once, keeps the key, sends the file, returns the address', async () => {
  const { server, st, base } = await fakeBizcity();
  const dir = mkdtempSync(join(tmpdir(), 'h2a-web-'));
  const file = join(dir, 'bang.html');
  writeFileSync(file, '<!doctype html><title>Bảng điểm</title><p>hi</p>');
  const lines = [];
  const io = { base, dir, sleep: async () => {}, say: (l) => lines.push(l), open: (u) => st.opened.push(u) };
  try {
    const r = await publishWeb(file, { data: 'shared' }, io);
    assert.equal(r.url, 'https://bangdiem.bizcity.vn');
    assert.equal(st.opened.length, 1, 'opens the approval page once');
    assert.ok(lines.some((l) => l.includes('BCDF-GHJK')), 'shows the code to compare');
    assert.equal(st.starts[0].kind, 'html');
    assert.equal(st.starts[0].title, 'Bảng điểm');
    assert.equal(st.starts[0].data, 'shared');
    assert.ok(readToken(dir, base)?.startsWith('bzk_'), 'key saved');
    assert.ok(!lines.join('\n').includes('bzk_'), 'key never printed');

    // Second run: no login.
    await publishWeb('https://claude.ai/public/artifacts/abc', {}, io);
    assert.equal(st.opened.length, 1);
    assert.deepEqual(st.starts[1], { link: 'https://claude.ai/public/artifacts/abc' });

    // Key revoked on bizcity.vn: sign in again once, then go on.
    st.tokens.clear(); st.approved = false; st.polls = 0;
    await publishWeb(file, {}, io);
    assert.equal(st.opened.length, 2);
    assert.equal(st.starts.length, 3);

    // Not allowed.
    const dir2 = mkdtempSync(join(tmpdir(), 'h2a-web-'));
    st.denied = true;
    await assert.rejects(publishWeb(file, {}, { ...io, dir: dir2 }), (e) => e.code === 'DENIED');
    assert.equal(readToken(dir2, base), null);
  } finally {
    server.close();
  }
});

test('--web: bizcity.vn without the web version says so', async () => {
  const server = createServer((req, res) => { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"code":"rest_no_route","message":"No route"}'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = mkdtempSync(join(tmpdir(), 'h2a-web-'));
  try {
    await assert.rejects(publishWeb('https://claude.ai/public/artifacts/x', {}, { base: `http://127.0.0.1:${server.address().port}`, dir, sleep: async () => {}, say: () => {} }),
      (e) => e.code === 'NOT_OPEN' && /--share/.test(e.message));
  } finally { server.close(); }
});

test('--web: what is sent for a link, a .jsx file and a non-https link', () => {
  const dir = mkdtempSync(join(tmpdir(), 'h2a-web-'));
  writeFileSync(join(dir, 'a.jsx'), 'export default () => <p/>');
  assert.deepEqual(webSource(join(dir, 'a.jsx')), { html: 'export default () => <p/>', kind: 'jsx', title: '' });
  assert.throws(() => webSource('http://x.y/'), (e) => e.code === 'LINK_INVALID');
  assert.throws(() => webSource(join(dir, 'none.html')), (e) => e.code === 'NOT_FOUND');
  assert.ok(readFileSync(join(dir, 'a.jsx')));
});
