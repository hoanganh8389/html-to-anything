// Browser check of html-host (the web version, open-setup PHASE-005): apps created through /_sites/v1 and opened
// by host name. Chrome and Edge send every *.localhost to this computer, so <name>.localhost:<port> stands in for
// <name>.bizcity.vn without DNS. Checks: data survives a reload and reaches a friend, the banner is there,
// a hostile page cannot set cookies, send data out or replace the frame, a suspended app is closed.
// Usage: node tests/browser/host-e2e.mjs
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHost } from '../../src/host.mjs';

let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { console.log('skip: playwright-core is not installed (npm i -D playwright-core)'); process.exit(0); }

const channels = [
  ['chrome', ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app', '/usr/bin/google-chrome']],
  ['msedge', ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Microsoft Edge.app', '/usr/bin/microsoft-edge']],
].filter(([, paths]) => paths.some(existsSync)).map(([c]) => c);
if (!channels.length) { console.log('skip: no Chrome or Edge found'); process.exit(0); }

const KEY = 'browser-check-provision-key-0123456789';
const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
let failed = 0;

async function admin(h, method, path, body) {
  const r = await fetch(`http://127.0.0.1:${h.adminPort}/_sites/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', ...(method === 'GET' ? {} : { 'idempotency-key': `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}
async function waitJob(h, jobId) {
  for (let i = 0; i < 300; i++) {
    const j = await admin(h, 'GET', `/jobs/${jobId}`);
    if (j.status === 'done' || j.status === 'failed') return j;
    await new Promise((x) => setTimeout(x, 20));
  }
  throw new Error('job did not finish');
}
async function content(page) {
  await page.waitForSelector('iframe');
  for (let i = 0; i < 100; i++) {
    const f = page.frames().find((x) => x.url().includes('/__content/'));
    if (f) { await f.waitForLoadState('domcontentloaded'); return f; }
    await page.waitForTimeout(50);
  }
  throw new Error('no content frame');
}

for (const channel of channels) {
  console.log(channel);
  const h = await startHost({ root: mkdtempSync(join(tmpdir(), 'h2a-hoste2e-')), key: KEY, domains: ['localhost'], port: 0, adminPort: 0, schedule: false });
  const make = async (slug, html, kind = 'html', data = 'personal') => {
    const r = await admin(h, 'POST', '/sites', { slug, domain: `${slug}.localhost`, productInput: { source: { html, kind }, data } });
    const j = await waitJob(h, r.jobId);
    assert.equal(j.status, 'done', JSON.stringify(j));
    return { siteId: r.siteId, url: `http://${slug}.localhost:${h.publicPort}/` };
  };
  const browser = await chromium.launch({ channel });
  const check = async (name, fn) => {
    const people = [await browser.newContext(), await browser.newContext()];
    const errors = [];
    try {
      await fn(people, (p) => p.on('pageerror', (e) => errors.push(String(e))));
      assert.deepEqual(errors, [], 'no script errors on the page');
      console.log(`  ✔ ${name}`);
    } catch (e) {
      failed++;
      console.log(`  ✖ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
    } finally { for (const c of people) await c.close(); }
  };

  const notes = await make('ghichu', read('../../examples/notes/notes.html'));
  await check('notes at ghichu.localhost: banner, data survives a reload, the shared board reaches a friend', async (people, watch) => {
    const page = await people[0].newPage(); watch(page);
    await page.goto(notes.url);
    assert.match(await page.textContent('.h2a-bar'), /Ứng dụng do người dùng tạo/);
    const frame = await content(page);
    await frame.fill('#note', 'mua sữa'); await frame.press('#note', 'Enter');
    await frame.fill('#post', 'chào cả nhóm'); await frame.press('#post', 'Enter');
    await frame.waitForSelector('#board li');
    await page.waitForTimeout(600);
    await page.reload();
    const again = await content(page);
    await again.waitForSelector('#notes li');
    assert.equal(await again.textContent('#notes li'), 'mua sữa');
    const friend = await people[1].newPage(); watch(friend);
    await friend.goto(notes.url);
    const ff = await content(friend);
    await ff.waitForSelector('#board li');
    assert.equal(await ff.textContent('#board li'), 'chào cả nhóm');
    assert.equal(await ff.locator('#notes li').count(), 0, 'my notes stay mine');
  });

  const counter = await make('demso', read('../../examples/counter/counter.jsx'), 'jsx', 'shared');
  await check('React artifact at demso.localhost: state survives closing the page', async (people, watch) => {
    const page = await people[0].newPage(); watch(page);
    await page.goto(counter.url);
    const frame = await content(page);
    await frame.waitForSelector('#add', { timeout: 30_000 });
    await frame.click('#add'); await frame.click('#add');
    await page.close();
    const friend = await people[1].newPage(); watch(friend);
    await friend.goto(counter.url);
    const ff = await content(friend);
    await ff.waitForFunction(() => document.querySelector('#count')?.textContent === '2', null, { timeout: 30_000 });
  });

  const hostile = await make('thupha', read('./hostile.html'));
  await check('hostile page at thupha.localhost: no cookie, no data out, frame stays; direct /__content/ also sandboxed', async (people) => {
    const page = await people[0].newPage();
    await page.goto(hostile.url);
    const frame = await content(page);
    await frame.waitForFunction(() => document.getElementById('out').textContent !== 'running');
    const out = JSON.parse(await frame.textContent('#out'));
    assert.match(out.setCookie, /^blocked/, out.setCookie);
    assert.match(out.readCookie, /^blocked/, out.readCookie);
    assert.match(out.exfiltrate, /^blocked/, out.exfiltrate);
    assert.equal(out.localStorage, 'yes');
    await page.waitForTimeout(300);
    assert.equal(page.url(), hostile.url, 'the frame was not replaced');
    const direct = await people[0].newPage();
    await direct.goto(frame.url());
    await direct.waitForFunction(() => document.getElementById('out').textContent !== 'running');
    const d = JSON.parse(await direct.textContent('#out'));
    assert.match(d.setCookie, /^blocked/); assert.match(d.exfiltrate, /^blocked/);
    const names = (await people[0].cookies()).map((c) => c.name);
    assert.ok(!names.includes('tossed'), `cookies: ${names}`);
  });

  await check('suspended app: visitors see the closed page', async (people) => {
    await waitJob(h, (await admin(h, 'POST', `/sites/${notes.siteId}/suspend`, { reason: 'thử' })).jobId);
    const page = await people[0].newPage();
    const res = await page.goto(notes.url);
    assert.equal(res.status(), 423);
    assert.match(await page.textContent('h1'), /tạm khoá/);
  });

  await browser.close();
  await h.close();
}
process.exit(failed ? 1 : 0);
