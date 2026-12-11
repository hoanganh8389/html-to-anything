// html-host: the workshop contract (bizcity_site_provisioning@1 at /_sites/v1) and the apps it serves by host name.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { checkSlug, startHost } from '../src/host.mjs';

const KEY = 'test-provision-key-0123456789abcdef';
const PAGE = '<!DOCTYPE html><html><head><title>Sổ ghi chú</title></head><body><script>localStorage.setItem("a","1")</script></body></html>';

function call(port, method, path, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const req = request({ host: '127.0.0.1', port, method, path, headers: { ...(data ? { 'content-type': 'application/json' } : {}), ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* html */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

let h, n = 0;
const admin = (method, path, opts = {}) => call(h.adminPort, method, `/_sites/v1${path}`, {
  ...opts,
  headers: { authorization: `Bearer ${KEY}`, ...(method === 'GET' ? {} : { 'idempotency-key': opts.idem ?? `idem-${Date.now()}-${++n}` }), ...opts.headers },
});
const visit = (domain, path = '/', headers = {}) => call(h.publicPort, 'GET', path, { headers: { host: domain, ...headers } });

async function waitJob(jobId) {
  for (let i = 0; i < 200; i++) {
    const r = await admin('GET', `/jobs/${jobId}`);
    if (r.json.status === 'done' || r.json.status === 'failed') return r.json;
    await new Promise((x) => setTimeout(x, 10));
  }
  throw new Error('job did not finish');
}

async function create(slug, input = { source: { html: PAGE } }, extra = {}) {
  const r = await admin('POST', '/sites', { body: { slug, domain: `${slug}.bizcity.vn`, displayName: extra.displayName, externalRef: 'wp:7', owner: { email: 'Chu@Example.vn' }, productInput: input } });
  assert.equal(r.status, 202, r.text);
  const job = await waitJob(r.json.jobId);
  return { ...r.json, job };
}

before(async () => {
  const fetchImpl = async (url) => url.includes('missing')
    ? new Response('nope', { status: 404 })
    : new Response('<!DOCTYPE html><html><head><title>Từ link</title></head><body>x</body></html>');
  h = await startHost({ root: mkdtempSync(join(tmpdir(), 'h2a-host-')), key: KEY, port: 0, adminPort: 0, schedule: false, fetchImpl, log: { error() {}, warn() {} } });
});
after(() => h.close());

describe('html-host: admin contract', () => {
  test('no key or a wrong key: 401 PROVISION_KEY_INVALID, in the contract error shape', async () => {
    const r = await call(h.adminPort, 'GET', '/_sites/v1/health');
    assert.equal(r.status, 401);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.error.code, 'PROVISION_KEY_INVALID');
    assert.ok(r.json.error.requestId);
    const w = await call(h.adminPort, 'GET', '/_sites/v1/health', { headers: { authorization: 'Bearer wrong' } });
    assert.equal(w.status, 401);
  });

  test('health names the contract and the optional commands this workshop has', async () => {
    const r = await admin('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.contract, 'bizcity_site_provisioning@1');
    assert.deepEqual(r.json.capabilities, ['export', 'domains']);
    assert.ok('disk' in r.json);
  });

  test('a write without Idempotency-Key is refused', async () => {
    const r = await admin('POST', '/sites', { body: {}, headers: { 'idempotency-key': '' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'IDEMPOTENCY_KEY_REQUIRED');
  });

  test('names: format, reserved words, names that look like a sign-in or bank page', () => {
    assert.equal(checkSlug('so-ghi-chu'), null);
    for (const bad of ['ab', '1abc', 'abc-', 'a--b', 'admin', 'www', 'dang-nhap-vcb', 'mybank', 'bizcityshop', 'Abc']) assert.equal(checkSlug(bad), 'SITE_SLUG_INVALID', bad);
  });

  test('create from HTML: 202, job steps, the app is served by host name with the banner', async () => {
    const { siteId, job } = await create('soghichu');
    assert.equal(job.status, 'done', JSON.stringify(job));
    assert.deepEqual(job.steps.map((s) => s.key), ['validate', 'fetch_source', 'write_files', 'activate']);
    const site = (await admin('GET', `/sites/${siteId}`)).json;
    assert.equal(site.status, 'active');
    assert.equal(site.displayName, 'Sổ ghi chú');
    assert.deepEqual(site.domains, [{ domain: 'soghichu.bizcity.vn', primary: true }]);
    assert.equal(site.externalRef, 'wp:7');

    const frame = await visit('soghichu.bizcity.vn');
    assert.equal(frame.status, 200);
    assert.match(frame.text, /Ứng dụng do người dùng tạo/);
    assert.match(frame.text, /bao-vi-pham\/\?app=soghichu\.bizcity\.vn/);
    assert.match(frame.headers['content-security-policy'], /frame-src 'self'/);
    // Public: no ?k= needed. The visitor cookie is for this host only (no Domain=).
    const cookie = String(frame.headers['set-cookie']);
    assert.ok(!/domain=/i.test(cookie), cookie);
    const src = /src="([^"]+)"/.exec(frame.text)[1].replace(/&amp;/g, '&');
    const content = await visit('soghichu.bizcity.vn', src);
    assert.equal(content.status, 200);
    assert.match(content.headers['content-security-policy'], /^sandbox /);
    assert.match(content.text, /window\.__H2A__/);

    // Storage with the visitor token, cookies ignored.
    const token = new URL(src, 'http://x').searchParams.get('t');
    const w = await call(h.publicPort, 'POST', `/__h2a/kv?t=${token}`, { headers: { host: 'soghichu.bizcity.vn' }, body: { ops: [{ area: 'local', op: 'set', key: 'k', value: 'v' }] } });
    assert.equal(w.status, 200, w.text);
    const r = await visit('soghichu.bizcity.vn', `/__h2a/kv?area=local&key=k&t=${token}`);
    assert.deepEqual(r.json, { found: true, value: 'v' });
  });

  test('create from a link: the workshop downloads it; a bad link fails the job and frees the name', async () => {
    const ok = await create('tulink', { source: { link: 'https://example.com/app.html' } });
    assert.equal(ok.job.status, 'done');
    assert.equal((await admin('GET', `/sites/${ok.siteId}`)).json.displayName, 'Từ link');

    const bad = await create('linkhong', { source: { link: 'https://example.com/missing.html' } });
    assert.equal(bad.job.status, 'failed');
    assert.equal(bad.job.error.code, 'FETCH_FAILED');
    await new Promise((x) => setTimeout(x, 20));
    assert.equal((await admin('GET', `/sites/${bad.siteId}`)).json.status, 'deleted');
    const again = await create('linkhong');
    assert.equal(again.job.status, 'done');
  });

  test('same Idempotency-Key + same body: the same job; + another body: 422', async () => {
    const body = { slug: 'motlan', domain: 'motlan.bizcity.vn', productInput: { source: { html: PAGE } } };
    const a = await admin('POST', '/sites', { body, idem: 'idem-fixed-0001' });
    const b = await admin('POST', '/sites', { body, idem: 'idem-fixed-0001' });
    assert.equal(a.status, 202);
    assert.deepEqual(b.json, a.json);
    const c = await admin('POST', '/sites', { body: { ...body, slug: 'motlan2', domain: 'motlan2.bizcity.vn' }, idem: 'idem-fixed-0001' });
    assert.equal(c.status, 422);
    assert.equal(c.json.error.code, 'IDEMPOTENCY_KEY_REUSED');
  });

  test('taken names, domains outside the allowed roots, missing source', async () => {
    await create('trungten');
    const t = await admin('POST', '/sites', { body: { slug: 'trungten', domain: 'trungten2.bizcity.vn', productInput: { source: { html: PAGE } } } });
    assert.equal(t.json.error.code, 'SITE_SLUG_TAKEN');
    const d = await admin('POST', '/sites', { body: { slug: 'khac', domain: 'khac.example.com', productInput: { source: { html: PAGE } } } });
    assert.equal(d.json.error.code, 'SITE_DOMAIN_INVALID');
    const s = await admin('POST', '/sites', { body: { slug: 'thieu', domain: 'thieu.bizcity.vn', productInput: {} } });
    assert.equal(s.json.error.code, 'VALIDATION_FAILED');
  });

  test('suspend → 423 for visitors; delete needs suspended + a fresh checked backup; deleted → 404', async () => {
    const { siteId } = await create('vongdoi');
    const del0 = await admin('DELETE', `/sites/${siteId}`);
    assert.equal(del0.json.error.code, 'SITE_NOT_SUSPENDED');

    assert.equal((await waitJob((await admin('POST', `/sites/${siteId}/suspend`, { body: { reason: 'báo vi phạm' } })).json.jobId)).status, 'done');
    assert.equal((await visit('vongdoi.bizcity.vn')).status, 423);
    assert.equal((await visit('vongdoi.bizcity.vn', '/__h2a/kv?area=local&key=a&t=x')).status, 423);

    const del1 = await admin('DELETE', `/sites/${siteId}`);
    assert.equal(del1.json.error.code, 'SITE_BACKUP_REQUIRED');

    const bj = await waitJob((await admin('POST', `/sites/${siteId}/backups`)).json.jobId);
    assert.equal(bj.status, 'done', JSON.stringify(bj));
    const list = (await admin('GET', `/sites/${siteId}/backups`)).json.items;
    assert.equal(list.length, 1);
    assert.equal(list[0].verified, true);

    const exp = await admin('GET', `/sites/${siteId}/export`);
    assert.equal(exp.status, 200);
    assert.ok(Array.isArray(exp.json.data));

    assert.equal((await waitJob((await admin('DELETE', `/sites/${siteId}`)).json.jobId)).status, 'done');
    const site = (await admin('GET', `/sites/${siteId}`)).json;
    assert.equal(site.status, 'deleted');
    assert.ok(site.purgeAfter > site.deletedAt);
    assert.ok(site.attention.includes('deleted'));
    assert.equal((await visit('vongdoi.bizcity.vn')).status, 404);
  });

  test("the owner's own domain: add as an extra door (www too), refuse ours / taken / primary, remove, freed on delete", async () => {
    const { siteId } = await create('cuahang');
    const other = await create('cuakhac');
    const add = await admin('POST', `/sites/${siteId}/domains`, { body: { domain: 'WWW.TrangHana.vn', primary: false } });
    assert.equal(add.status, 200, add.text);
    assert.deepEqual(add.json.domains, [{ domain: 'cuahang.bizcity.vn', primary: true }, { domain: 'tranghana.vn', primary: false }]);
    for (const host of ['tranghana.vn', 'www.tranghana.vn']) {
      const v = await visit(host);
      assert.equal(v.status, 200, host);
      assert.match(v.text, /Ứng dụng do người dùng tạo/);
    }
    // the same again: fine (no second row)
    assert.equal((await admin('POST', `/sites/${siteId}/domains`, { body: { domain: 'tranghana.vn' } })).json.domains.length, 2);
    // another app cannot take it; names under our roots are not "own domains"; changing the primary is not here yet
    assert.equal((await admin('POST', `/sites/${other.siteId}/domains`, { body: { domain: 'tranghana.vn' } })).json.error.code, 'SITE_DOMAIN_TAKEN');
    assert.equal((await admin('POST', `/sites/${other.siteId}/domains`, { body: { domain: 'cuahang.bizcity.vn' } })).json.error.code, 'SITE_DOMAIN_INVALID');
    assert.equal((await admin('POST', `/sites/${other.siteId}/domains`, { body: { domain: 'x.bizcity.vn' } })).json.error.code, 'SITE_DOMAIN_INVALID');
    assert.equal((await admin('POST', `/sites/${other.siteId}/domains`, { body: { domain: 'no_dot' } })).json.error.code, 'SITE_DOMAIN_INVALID');
    assert.equal((await admin('POST', `/sites/${siteId}/domains`, { body: { domain: 'moi.vn', primary: true } })).json.error.code, 'VALIDATION_FAILED');
    assert.equal((await admin('POST', '/sites/khongco/domains', { body: { domain: 'a.vn' } })).status, 404);
    // remove: not the primary, not someone else's
    assert.equal((await admin('DELETE', `/sites/${siteId}/domains/cuahang.bizcity.vn`)).json.error.code, 'SITE_DOMAIN_PRIMARY');
    assert.equal((await admin('DELETE', `/sites/${other.siteId}/domains/tranghana.vn`)).json.error.code, 'SITE_DOMAIN_UNKNOWN');
    const rm = await admin('DELETE', `/sites/${siteId}/domains/tranghana.vn`);
    assert.equal(rm.status, 200);
    assert.equal(rm.json.domains.length, 1);
    assert.equal((await visit('tranghana.vn')).status, 404);
    // suspended: the extra door is closed too (423); deleted: the domain is free for another app
    await admin('POST', `/sites/${siteId}/domains`, { body: { domain: 'tranghana.vn' } });
    await waitJob((await admin('POST', `/sites/${siteId}/suspend`)).json.jobId);
    assert.equal((await visit('tranghana.vn')).status, 423);
    await waitJob((await admin('POST', `/sites/${siteId}/backups`)).json.jobId);
    await waitJob((await admin('DELETE', `/sites/${siteId}`)).json.jobId);
    assert.equal((await admin('POST', `/sites/${other.siteId}/domains`, { body: { domain: 'tranghana.vn' } })).status, 200);
    assert.equal((await visit('tranghana.vn')).status, 200);
  });

  test('resume brings a suspended app back', async () => {
    const { siteId } = await create('molai');
    await waitJob((await admin('POST', `/sites/${siteId}/suspend`)).json.jobId);
    await waitJob((await admin('POST', `/sites/${siteId}/resume`)).json.jobId);
    assert.equal((await visit('molai.bizcity.vn')).status, 200);
  });

  test('list: paging with a cursor, updatedAfter, a bad cursor', async () => {
    const p1 = (await admin('GET', '/sites?limit=2')).json;
    assert.equal(p1.items.length, 2);
    assert.ok(p1.next);
    const p2 = (await admin('GET', `/sites?limit=2&cursor=${p1.next}`)).json;
    assert.ok(p2.items.every((s) => !p1.items.some((x) => x.siteId === s.siteId)));
    const all = (await admin('GET', '/sites?limit=500')).json.items;
    const later = (await admin('GET', `/sites?updatedAfter=${encodeURIComponent(all.at(-1).updatedAt)}`)).json.items;
    assert.equal(later.length, 0);
    assert.equal((await admin('GET', '/sites?cursor=bad')).json.error.code, 'CURSOR_INVALID');
  });

  test('unknown host name: 404 page; the scheduler backs up every live app', async () => {
    assert.equal((await visit('khongco.bizcity.vn')).status, 404);
    assert.equal((await visit('evil.example.com')).status, 404);
    h.tick();
    await new Promise((x) => setTimeout(x, 100));
    const live = (await admin('GET', '/sites?status=active')).json.items;
    assert.ok(live.length > 0);
    for (const s of live) assert.ok(s.lastBackupAt, s.slug);
  });
});
