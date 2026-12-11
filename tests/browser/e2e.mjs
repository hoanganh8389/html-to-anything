// Browser check: the artifact keeps its data across a reload and between two people, inside the sandboxed
// frame; and a hostile page cannot set cookies, send data out, or replace the frame (open-setup PHASE-004 §4).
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

const channels = [
  ['chrome', ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app', '/usr/bin/google-chrome']],
  ['msedge', ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Microsoft Edge.app', '/usr/bin/microsoft-edge']],
].filter(([, paths]) => paths.some(existsSync)).map(([c]) => c);
if (!channels.length) { console.log('skip: no Chrome or Edge found'); process.exit(0); }

const ex = (p) => fileURLToPath(new URL(`../../examples/${p}`, import.meta.url));
let failed = 0;

/** The sandboxed artifact frame of a page. */
async function content(page) {
  await page.waitForSelector('iframe');
  for (let i = 0; i < 100; i++) {
    const f = page.frames().find((x) => x.url().includes('/__content/'));
    if (f) { await f.waitForLoadState('domcontentloaded'); return f; }
    await page.waitForTimeout(50);
  }
  throw new Error('no content frame');
}

async function run(browser, name, source, data, fn) {
  const cwd = mkdtempSync(join(tmpdir(), 'h2a-e2e-')); // every check starts from empty data
  const { dir, meta } = await prepareApp(source, { cwd, data });
  const app = await startServer(dir, meta, { port: 0 });
  const link = `http://127.0.0.1:${app.port}/?k=${meta.key}`;
  const people = [await browser.newContext(), await browser.newContext()];
  const errors = [];
  try {
    await fn({
      link, people,
      open: async (who = 0) => {
        const page = await people[who].newPage();
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(link);
        return { page, frame: await content(page) };
      },
    });
    assert.deepEqual(errors, [], 'no script errors on the page');
    console.log(`  ✔ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✖ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
  } finally {
    for (const c of people) await c.close();
    await app.close();
  }
}

for (const channel of channels) {
  console.log(channel);
  const browser = await chromium.launch({ channel });

  await run(browser, 'HTML artifact: personal notes survive a reload; the shared board reaches a friend', ex('notes/notes.html'), 'personal', async ({ open }) => {
    const { page, frame } = await open(0);
    await frame.fill('#note', 'buy milk');
    await frame.press('#note', 'Enter');
    await frame.fill('#post', 'hello team');
    await frame.press('#post', 'Enter');
    await frame.waitForSelector('#board li');
    await page.waitForTimeout(600); // the shim saves localStorage in batches
    await page.reload();
    const again = await content(page);
    await again.waitForSelector('#notes li');
    assert.equal(await again.textContent('#notes li'), 'buy milk');
    assert.equal(await again.evaluate(() => Object.keys(localStorage).join()), 'notes');
    const friend = await open(1);
    await friend.frame.waitForSelector('#board li');
    assert.equal(await friend.frame.textContent('#board li'), 'hello team');
    assert.equal(await friend.frame.locator('#notes li').count(), 0, 'my notes stay mine');
  });

  await run(browser, 'React artifact: compiled in the sandboxed frame, state survives closing the page', ex('counter/counter.jsx'), 'shared', async ({ open }) => {
    const { page, frame } = await open(0);
    await frame.waitForSelector('#add', { timeout: 30_000 });
    await frame.click('#add'); await frame.click('#add');
    assert.equal(await frame.textContent('#count'), '2');
    await page.close(); // pagehide flushes immediately
    const friend = await open(1);
    await friend.frame.waitForSelector('#count', { timeout: 30_000 });
    await friend.frame.waitForFunction(() => document.querySelector('#count')?.textContent === '2', null, { timeout: 5_000 });
  });

  const hostile = fileURLToPath(new URL('./hostile.html', import.meta.url));
  const checkHostile = (out) => {
    assert.match(out.setCookie, /^blocked/, `setting a cookie must fail: ${out.setCookie}`);
    assert.match(out.readCookie, /^blocked/, `reading cookies must fail: ${out.readCookie}`);
    assert.match(out.exfiltrate, /^blocked/, `sending data out must fail: ${out.exfiltrate}`);
    assert.equal(out.localStorage, 'yes', 'the app storage still works');
  };
  await run(browser, 'Hostile page inside the frame: no cookie, no data out, cannot replace the frame', hostile, 'personal', async ({ open, people, link }) => {
    const { page, frame } = await open(0);
    await frame.waitForFunction(() => document.getElementById('out').textContent !== 'running');
    checkHostile(JSON.parse(await frame.textContent('#out')));
    await page.waitForTimeout(300);
    assert.equal(page.url(), link.replace(/\?k=.*/, ''), 'the frame was not replaced');
    const names = (await people[0].cookies()).map((c) => c.name);
    assert.ok(!names.includes('tossed'), `cookies: ${names}`);
  });
  await run(browser, 'Hostile page opened directly at /__content/: still sandboxed', hostile, 'personal', async ({ open, people }) => {
    const { frame } = await open(0);
    const direct = await people[0].newPage();
    await direct.goto(frame.url());
    await direct.waitForFunction(() => document.getElementById('out').textContent !== 'running');
    checkHostile(JSON.parse(await direct.textContent('#out')));
    const names = (await people[0].cookies()).map((c) => c.name);
    assert.ok(!names.includes('tossed'), `cookies: ${names}`);
  });

  if (process.argv[2]) {
    await run(browser, `your artifact: ${process.argv[2]}`, process.argv[2], 'personal', async ({ open }) => {
      const { page, frame } = await open(0);
      await frame.waitForLoadState('load');
      const clickable = frame.locator('button, [role=button], input[type=radio], label').first();
      if (await clickable.count()) await clickable.click().catch(() => {});
      await page.waitForTimeout(800);
      const keys = await frame.evaluate(() => Object.keys(localStorage));
      await page.reload();
      const again = await content(page);
      await again.waitForLoadState('load');
      const after = await again.evaluate(() => Object.keys(localStorage));
      console.log(`    localStorage keys after click ${keys.length}, after reload ${after.length}`);
      assert.deepEqual(after, keys);
    });
  }
  await browser.close();
}

process.exit(failed ? 1 : 0);
