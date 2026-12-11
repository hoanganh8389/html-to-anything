// Browser check: the artifact really keeps its data across a reload and between two people.
// Needs playwright-core and Chrome or Edge installed (no browser download): npm i -D playwright-core
// Usage: node tests/browser/e2e.mjs [extra-artifact.html|link]
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../src/server.mjs';
import { prepareApp } from '../../src/source.mjs';

let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { console.log('skip: playwright-core is not installed (npm i -D playwright-core)'); process.exit(0); }

const channel = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app', '/usr/bin/google-chrome']
  .some(existsSync) ? 'chrome' : 'msedge';
const browser = await chromium.launch({ channel });
const cwd = mkdtempSync(join(tmpdir(), 'h2a-e2e-'));
const ex = (p) => fileURLToPath(new URL(`../../examples/${p}`, import.meta.url));
let failed = 0;

async function run(name, source, data, fn) {
  const { dir, meta } = await prepareApp(source, { cwd, data });
  const app = await startServer(dir, meta, { port: 0 });
  const link = `http://127.0.0.1:${app.port}/?k=${meta.key}`;
  const people = [await browser.newContext(), await browser.newContext()];
  const errors = [];
  try {
    await fn({ link, open: async (who = 0) => {
      const page = await people[who].newPage();
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(link);
      return page;
    } });
    assert.deepEqual(errors, [], 'no script errors on the page');
    console.log(`✔ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✖ ${name}\n  ${e.message.split('\n').join('\n  ')}`);
  } finally {
    for (const c of people) await c.close();
    await app.close();
  }
}

await run('HTML artifact: personal notes survive a reload; the shared board reaches a friend', ex('notes/notes.html'), 'personal', async ({ open }) => {
  const me = await open(0);
  await me.fill('#note', 'buy milk');
  await me.press('#note', 'Enter');
  await me.fill('#post', 'hello team');
  await me.press('#post', 'Enter');
  await me.waitForSelector('#board li');
  await me.waitForTimeout(600); // the shim saves localStorage in batches
  await me.reload();
  assert.equal(await me.textContent('#notes li'), 'buy milk');
  assert.equal(await me.evaluate(() => Object.keys(localStorage).join()), 'notes');
  const friend = await open(1);
  await friend.waitForSelector('#board li');
  assert.equal(await friend.textContent('#board li'), 'hello team');
  assert.equal(await friend.locator('#notes li').count(), 0, 'my notes stay mine');
});

await run('React artifact: compiled in the browser, state survives a reload', ex('counter/counter.jsx'), 'shared', async ({ open }) => {
  const me = await open(0);
  await me.waitForSelector('#add', { timeout: 30_000 });
  await me.click('#add'); await me.click('#add');
  assert.equal(await me.textContent('#count'), '2');
  await me.close(); // pagehide flushes immediately
  const friend = await open(1);
  await friend.waitForSelector('#count', { timeout: 30_000 });
  await friend.waitForFunction(() => document.querySelector('#count')?.textContent === '2', null, { timeout: 5_000 });
});

if (process.argv[2]) {
  await run(`your artifact: ${process.argv[2]}`, process.argv[2], 'personal', async ({ open }) => {
    const me = await open(0);
    await me.waitForLoadState('networkidle');
    const before = await me.evaluate(() => Object.keys(localStorage).length);
    const clickable = me.locator('button, [role=button], input[type=radio], label').first();
    if (await clickable.count()) await clickable.click({ trial: false }).catch(() => {});
    await me.waitForTimeout(800);
    const keys = await me.evaluate(() => Object.keys(localStorage));
    await me.reload();
    await me.waitForLoadState('networkidle');
    const after = await me.evaluate(() => Object.keys(localStorage));
    console.log(`  localStorage keys: before ${before}, after click ${keys.length}, after reload ${after.length}`);
    assert.deepEqual(after, keys);
  });
}

await browser.close();
process.exit(failed ? 1 : 0);
