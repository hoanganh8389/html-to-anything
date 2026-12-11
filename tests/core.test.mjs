import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { businessDoc } from '../src/promote.mjs';
import { startServer, injectShim } from '../src/server.mjs';
import { fetchClaudeArtifact, prepareApp, slugify, stripClaudeRuntime } from '../src/source.mjs';
import { LIMITS } from '../src/store.mjs';

const NOTES = new URL('../examples/notes/notes.html', import.meta.url);

describe('source', () => {
  test('slugify keeps Vietnamese readable', () => {
    assert.equal(slugify('Bảng chấm điểm CoMiSS'), 'bang-cham-diem-comiss');
    assert.equal(slugify('Đơn hàng — Tháng 12'), 'don-hang-thang-12');
    assert.equal(slugify('!!!'), 'artifact');
  });

  test('stripClaudeRuntime removes only the injected runtime', () => {
    const html = '<!DOCTYPE html>\n<html><head><!-- frame-runtime --><script>x()</script><script>y()</script><!-- /frame-runtime -->\n<title>T</title></head></html>';
    assert.equal(stripClaudeRuntime(html), '<!DOCTYPE html>\n<html><head><title>T</title></head></html>');
  });

  test('a public claude.ai link resolves to the artifact page', async () => {
    const calls = [];
    const fake = async (url) => {
      calls.push(url);
      if (url.startsWith('https://claude.ai/')) return new Response('<html data-frame-uchost="abc-123.frame.claudeusercontent.com">');
      return new Response('<!DOCTYPE html><html><head><!-- frame-runtime --><script>r()</script><!-- /frame-runtime --><title>X</title></head><body>hi</body></html>');
    };
    const html = await fetchClaudeArtifact('https://claude.ai/artifact/K73', fake);
    assert.deepEqual(calls, ['https://claude.ai/artifact/K73', 'https://abc-123.frame.claudeusercontent.com/_f/current/']);
    assert.ok(!html.includes('frame-runtime'));
    assert.ok(html.includes('<title>X</title>'));
  });

  test('any link to one web page works too (raw gist, raw GitHub file)', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'h2a-'));
    const page = '<!DOCTYPE html><html><head><title>Shop list</title></head><body>x</body></html>';
    const fake = async () => new Response(page, { headers: { 'content-type': 'text/plain' } });
    const { dir, meta } = await prepareApp('https://gist.githubusercontent.com/u/1/raw/shop.html', { cwd, fetchImpl: fake });
    assert.equal(meta.kind, 'html');
    assert.equal(dir, join(cwd, 'shop-list'));
    const notPage = async () => new Response('just text');
    await assert.rejects(prepareApp('https://example.com/notes.txt', { cwd, fetchImpl: notPage }), (e) => e.code === 'NOT_HTML');
  });

  test('a private link explains what to do', async () => {
    const fake = async () => new Response('<html>sign in</html>');
    await assert.rejects(fetchClaudeArtifact('https://claude.ai/artifact/K73', fake), (e) => e.code === 'NOT_PUBLIC');
  });

  test('running again keeps the folder, the key and the data mode, and refreshes the page', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'h2a-'));
    const file = join(cwd, 'notes.html');
    writeFileSync(file, readFileSync(NOTES, 'utf8'));
    const first = await prepareApp(file, { cwd, data: 'shared' });
    assert.equal(first.dir, join(cwd, 'team-notes'));
    assert.equal(first.meta.data, 'shared');
    writeFileSync(file, readFileSync(NOTES, 'utf8').replace('Team Notes</h1>', 'Team Notes v2</h1>'));
    const second = await prepareApp(file, { cwd });
    assert.equal(second.meta.key, first.meta.key);
    assert.equal(second.meta.data, 'shared');
    assert.equal(second.updated, true);
    assert.ok(readFileSync(join(second.dir, 'app.html'), 'utf8').includes('Team Notes v2'));
    const again = await prepareApp('team-notes', { cwd });
    assert.equal(again.meta.key, first.meta.key);
  });
});

describe('injectShim', () => {
  test('goes inside <head>, after the doctype, and cannot close the script tag', () => {
    const out = injectShim('<!DOCTYPE html><html><head><title>T</title></head></html>', { local: { a: '</script><b>' } });
    assert.ok(out.startsWith('<!DOCTYPE html><html><head><script>window.__H2A__='));
    assert.ok(!out.includes('</script><b>'));
  });
});

async function appWith(data) {
  const cwd = mkdtempSync(join(tmpdir(), 'h2a-'));
  writeFileSync(join(cwd, 'notes.html'), readFileSync(NOTES, 'utf8'));
  const { dir, meta } = await prepareApp(join(cwd, 'notes.html'), { cwd, data });
  const app = await startServer(dir, meta, { port: 0 });
  const base = `http://127.0.0.1:${app.port}`;
  return { dir, meta, app, base };
}

/** A browser: keeps its cookies between requests. */
function browser() {
  const jar = new Map();
  return async (url, init = {}) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url, { ...init, redirect: 'manual', headers: { ...(init.headers ?? {}), cookie } });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return res;
  };
}

const post = (b, base, ops) => b(`${base}/__h2a/kv`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ops }) });
const pageState = async (b, base) => {
  const html = await (await b(`${base}/`)).text();
  return JSON.parse(/window\.__H2A__=(.*?);<\/script>/.exec(html)[1]);
};

describe('server, personal data (default)', () => {
  let ctx;
  before(async () => { ctx = await appWith(undefined); });
  after(() => ctx.app.close());

  test('no key, no access', async () => {
    const res = await fetch(`${ctx.base}/`);
    assert.equal(res.status, 403);
    assert.equal((await fetch(`${ctx.base}/__h2a/kv?area=local&key=x`)).status, 403);
    assert.equal((await fetch(`${ctx.base}/?k=wrong`)).status, 403);
  });

  test('the link with the key opens it, then the address bar is cleaned', async () => {
    const b = browser();
    const res = await b(`${ctx.base}/?k=${ctx.meta.key}`);
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/');
    const page = await b(`${ctx.base}/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes('<title>Team Notes</title>'));
    assert.ok(html.indexOf('window.__H2A__') < html.indexOf('<title>'));
  });

  test('localStorage survives a reload, and stays with its visitor', async () => {
    const alice = browser(), bob = browser();
    await alice(`${ctx.base}/?k=${ctx.meta.key}`);
    await bob(`${ctx.base}/?k=${ctx.meta.key}`);
    assert.equal((await post(alice, ctx.base, [{ area: 'local', op: 'set', key: 'notes', value: '[{"text":"hi"}]' }])).status, 200);
    assert.deepEqual((await pageState(alice, ctx.base)).local, { notes: '[{"text":"hi"}]' });
    assert.deepEqual((await pageState(bob, ctx.base)).local, {});
  });

  test('window.storage: personal and shared', async () => {
    const alice = browser(), bob = browser();
    await alice(`${ctx.base}/?k=${ctx.meta.key}`);
    await bob(`${ctx.base}/?k=${ctx.meta.key}`);
    await post(alice, ctx.base, [
      { area: 'storage', shared: true, op: 'set', key: 'board', value: '[1]' },
      { area: 'storage', shared: false, op: 'set', key: 'mine', value: 'a' },
    ]);
    assert.deepEqual(await (await bob(`${ctx.base}/__h2a/kv?area=storage&shared=1&key=board`)).json(), { found: true, value: '[1]' });
    assert.deepEqual(await (await bob(`${ctx.base}/__h2a/kv?area=storage&shared=0&key=mine`)).json(), { found: false });
    assert.deepEqual(await (await alice(`${ctx.base}/__h2a/list?area=storage&shared=0&prefix=mi`)).json(), { keys: ['mine'] });
    await post(alice, ctx.base, [{ area: 'storage', shared: true, op: 'delete', key: 'board' }]);
    assert.deepEqual(await (await bob(`${ctx.base}/__h2a/kv?area=storage&shared=1&key=board`)).json(), { found: false });
  });

  test('a batch is all or nothing, and bad input is refused', async () => {
    const b = browser();
    await b(`${ctx.base}/?k=${ctx.meta.key}`);
    const bad = await post(b, ctx.base, [
      { area: 'local', op: 'set', key: 'ok', value: '1' },
      { area: 'local', op: 'set', key: 'x'.repeat(LIMITS.keyLength + 1), value: '1' },
    ]);
    assert.equal(bad.status, 400);
    assert.deepEqual((await pageState(b, ctx.base)).local, {});
    assert.equal((await post(b, ctx.base, [{ area: 'disk', op: 'set', key: 'a', value: '1' }])).status, 400);
    assert.equal((await b(`${ctx.base}/__h2a/kv`, { method: 'POST', body: 'not json' })).status, 400);
  });
});

describe('server, shared data', () => {
  let ctx;
  before(async () => { ctx = await appWith('shared'); });
  after(() => ctx.app.close());

  test('everyone sees the same localStorage', async () => {
    const alice = browser(), bob = browser();
    await alice(`${ctx.base}/?k=${ctx.meta.key}`);
    await bob(`${ctx.base}/?k=${ctx.meta.key}`);
    await post(alice, ctx.base, [{ area: 'local', op: 'set', key: 'notes', value: '["team"]' }]);
    assert.deepEqual((await pageState(bob, ctx.base)).local, { notes: '["team"]' });
  });

  test('promote drafts a business document from what was saved, without the values', async () => {
    const b = browser();
    await b(`${ctx.base}/?k=${ctx.meta.key}`);
    await post(b, ctx.base, [{ area: 'local', op: 'set', key: 'orders', value: '[{"customer":"Secret Co","total":120000}]' }]);
    const doc = businessDoc(ctx.dir, ctx.meta);
    assert.ok(doc.startsWith('# App: Team Notes'));
    assert.ok(doc.includes('`orders` (localStorage, shared by everyone): list of { customer, total } (1 rows)'));
    assert.ok(doc.includes('private notes kept with localStorage'));
    assert.ok(!doc.includes('Secret Co'));
  });
});
