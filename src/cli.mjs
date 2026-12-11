import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { businessDoc } from './promote.mjs';
import { prepareApp, readMeta, SourceError } from './source.mjs';
import { startHost } from './host.mjs';
import { startServer } from './server.mjs';
import { openTunnel } from './share.mjs';
import { openStore } from './store.mjs';
import { MESSAGES as WEB, publishWeb } from './web.mjs';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

const T = {
  en: {
    usage: `html-to-anything ${VERSION} — run a Claude artifact as a web app with its own data.

Usage:
  npx @bizcity/html-to-anything <artifact> [options]     run it (one command)
  npx @bizcity/html-to-anything export <app-folder>      all saved data as JSON
  npx @bizcity/html-to-anything promote <app-folder>     draft business-doc.md for Clone Everything
  npx @bizcity/html-to-anything host --root <folder>     for servers: many apps by host name (docs/HOST.md)

<artifact> is a .html / .jsx file, a public claude.ai artifact link, or an app folder made earlier.

Options:
  --web              put it on the web at <name>.bizcity.vn (sign in to bizcity.vn once)
  --share            public https link for friends (temporary, while this runs)
  --lan              let devices on the same Wi-Fi open it
  --data <mode>      personal (default): each visitor has their own data
                     shared: everyone sees and edits the same data
  --name <name>      app folder name (default: from the artifact's title)
  --port <n>         first port to try (default 4321)
  --no-open          do not open the browser
  --lang <en|vi>     language of these messages
`,
    ready: (t) => `\n✔ ${t} is running\n`,
    here: 'On this computer',
    lan: 'Same Wi-Fi',
    pub: 'Share with friends',
    folder: 'App folder',
    data: { personal: 'each visitor keeps their own data', shared: 'everyone sees and edits the same data' },
    updated: 'The artifact changed: the new version is in place, your data is kept.',
    hintShare: 'Run again with --share for a link to send to friends (or --lan on the same Wi-Fi).',
    tunneling: 'Opening a public link…',
    tunnelNote: (via) => `Temporary link through ${via}: it works while this window stays open. Do not share sensitive data this way; for a permanent address, deploy the app folder to a server.`,
    tunnelFail: (m) => `Could not open a public link: ${m}`,
    stop: 'Press Ctrl+C to stop. Your data stays in data.db.',
    exported: (f) => `Saved ${f}`,
    promoted: (f) => `Drafted ${f}. Answer the TODOs, then: npx clone-everything check ${f}`,
    noApp: (d) => `${d} is not an app folder. Run the artifact first.`,
  },
  vi: {
    usage: `html-to-anything ${VERSION} — chạy artifact của Claude thành web app có dữ liệu riêng.

Cách dùng:
  npx @bizcity/html-to-anything <artifact> [tuỳ chọn]    chạy (một lệnh)
  npx @bizcity/html-to-anything export <thư-mục-app>     xuất toàn bộ dữ liệu ra JSON
  npx @bizcity/html-to-anything promote <thư-mục-app>    soạn business-doc.md cho Clone Everything
  npx @bizcity/html-to-anything host --root <thư-mục>    cho máy chủ: nhiều app theo tên miền (docs/HOST.md)

<artifact> là file .html / .jsx, link artifact công khai trên claude.ai, hoặc thư mục app đã tạo trước đó.

Tuỳ chọn:
  --web              đưa lên web ở <tên>.bizcity.vn (đăng nhập bizcity.vn một lần)
  --share            link https công khai gửi bạn bè (tạm thời, khi lệnh còn chạy)
  --lan              cho máy khác cùng Wi-Fi mở được
  --data <chế độ>    personal (mặc định): mỗi người có dữ liệu riêng
                     shared: mọi người cùng xem và sửa một bộ dữ liệu
  --name <tên>       tên thư mục app (mặc định: theo tiêu đề artifact)
  --port <số>        cổng bắt đầu thử (mặc định 4321)
  --no-open          không tự mở trình duyệt
  --lang <en|vi>     ngôn ngữ thông báo
`,
    ready: (t) => `\n✔ ${t} đang chạy\n`,
    here: 'Trên máy này',
    lan: 'Cùng Wi-Fi',
    pub: 'Gửi bạn bè',
    folder: 'Thư mục app',
    data: { personal: 'mỗi người xem giữ dữ liệu riêng', shared: 'mọi người cùng xem và sửa một bộ dữ liệu' },
    updated: 'Artifact đã thay đổi: bản mới đã thay vào, dữ liệu vẫn giữ nguyên.',
    hintShare: 'Chạy lại với --share để có link gửi bạn bè (hoặc --lan nếu cùng Wi-Fi).',
    tunneling: 'Đang mở link công khai…',
    tunnelNote: (via) => `Link tạm qua ${via}: dùng được khi cửa sổ này còn mở. Không chia sẻ dữ liệu nhạy cảm theo cách này; muốn địa chỉ cố định, hãy đưa thư mục app lên máy chủ.`,
    tunnelFail: (m) => `Không mở được link công khai: ${m}`,
    stop: 'Bấm Ctrl+C để dừng. Dữ liệu vẫn nằm trong data.db.',
    exported: (f) => `Đã lưu ${f}`,
    promoted: (f) => `Đã soạn ${f}. Trả lời các mục TODO, rồi chạy: npx clone-everything check ${f}`,
    noApp: (d) => `${d} không phải thư mục app. Hãy chạy artifact trước.`,
  },
};

const VI_ERRORS = {
  USAGE: () => 'Hãy dán link hoặc tên file vào sau lệnh.',
  NOT_PUBLIC: () => 'Link này chưa mở công khai. Trong Claude, bấm Share → Publish rồi chép lại link. Hoặc bấm ⋯ → Download để tải file về, rồi chạy lệnh với file đó.',
  NOT_HTML: () => 'Link này không dẫn tới một trang web.',
  FETCH_FAILED: () => 'Không tải được link. Kiểm tra mạng và link, rồi thử lại.',
  NOT_FOUND: (a) => `Không thấy file: ${a}`,
  UNKNOWN_FILE: () => 'Chỉ chạy được file .html (trang web) hoặc .jsx / .tsx (artifact React).',
  NOT_APP: (a) => `${a} không phải thư mục app. Hãy chạy link hoặc file trước.`,
  FOLDER_TAKEN: () => 'Đã có thư mục cùng tên. Thêm --name <tên khác>.',
};

function detectLang(flag) {
  if (flag === 'vi' || flag === 'en') return flag;
  const env = process.env.H2A_LANG || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || '';
  return /^vi/i.test(env) ? 'vi' : 'en';
}

function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return null;
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* no browser */ }
}

function appFolder(arg, t) {
  const dir = resolve(arg ?? '.');
  const meta = existsSync(dir) ? readMeta(dir) : null;
  if (!meta) throw new SourceError('NOT_APP', t.noApp(arg ?? '.'));
  return { dir, meta };
}

export async function main(argv) {
  let args;
  try {
    args = parseArgs({
      args: argv, allowPositionals: true,
      options: {
        share: { type: 'boolean' }, web: { type: 'boolean' }, lan: { type: 'boolean' }, data: { type: 'string' }, name: { type: 'string' },
        port: { type: 'string' }, 'no-open': { type: 'boolean' }, lang: { type: 'string' }, out: { type: 'string' },
        root: { type: 'string' }, 'admin-port': { type: 'string' }, bind: { type: 'string' }, domains: { type: 'string' }, 'report-url': { type: 'string' },
        help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  const o = args.values;
  const lang = detectLang(o.lang);
  const t = T[lang];
  const [cmd, ...rest] = args.positionals;

  if (o.version) { console.log(VERSION); return 0; }
  if (o.help || !cmd || cmd === 'help') { console.log(t.usage); return cmd || o.help ? 0 : 2; }
  if (o.data && !['personal', 'shared'].includes(o.data)) { console.error('--data must be personal or shared'); return 2; }

  try {
    if (cmd === 'export') {
      const { dir, meta } = appFolder(rest[0], t);
      const store = openStore(join(dir, 'data.db'));
      const out = { app: meta.title, data: meta.data, exportedAt: new Date().toISOString(), rows: store.dump() };
      store.close();
      const file = o.out ?? join(dir, 'export.json');
      writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
      console.log(t.exported(relative(process.cwd(), file) || file));
      return 0;
    }
    if (cmd === 'host') {
      const key = process.env.H2A_PROVISION_KEY;
      if (!key || key.length < 24) { console.error('✖ Set H2A_PROVISION_KEY (at least 24 characters): the key the factory (open-setup) uses to call /_sites/v1.'); return 2; }
      const root = resolve(o.root ?? 'html-apps');
      const h = await startHost({
        root, key,
        domains: (o.domains ?? 'bizcity.vn').split(',').map((d) => d.trim()).filter(Boolean),
        reportUrl: o['report-url'] ?? 'https://bizcity.vn/bao-vi-pham/',
        bind: o.bind ?? '127.0.0.1',
        port: o.port ? Number(o.port) : 4400,
        adminPort: o['admin-port'] ? Number(o['admin-port']) : 4401,
      });
      console.log(`html-host ${VERSION}
  apps:  http://${o.bind ?? '127.0.0.1'}:${h.publicPort}  (by Host header)
  admin: http://${o.bind ?? '127.0.0.1'}:${h.adminPort}/_sites/v1  (Bearer H2A_PROVISION_KEY)
  root:  ${root}`);
      await new Promise((resolveStop) => {
        const stop = () => h.close().then(resolveStop);
        process.once('SIGINT', stop);
        process.once('SIGTERM', stop);
      });
      return 0;
    }
    if (cmd === 'promote') {
      const { dir, meta } = appFolder(rest[0], t);
      const file = o.out ?? join(dir, 'business-doc.md');
      writeFileSync(file, businessDoc(dir, meta));
      console.log(t.promoted(relative(process.cwd(), file) || file));
      return 0;
    }

    if (o.web) {
      const w = WEB[lang];
      const r = await publishWeb(cmd, { name: o.name, data: o.data }, { t: w, open: o['no-open'] ? null : openBrowser });
      console.log(w.done(r.url));
      console.log(w.manage(r.workspace));
      return 0;
    }

    const { dir, meta, updated } = await prepareApp(cmd, { name: o.name, data: o.data });
    const host = o.lan ? '0.0.0.0' : '127.0.0.1';
    const app = await startServer(dir, meta, { port: o.port ? Number(o.port) : 4321, host, lang });
    const local = `http://127.0.0.1:${app.port}/?k=${meta.key}`;

    console.log(t.ready(meta.title));
    if (updated) console.log(`  ${t.updated}\n`);
    console.log(`  ${t.here}:  ${local}`);
    if (o.lan) {
      const ip = lanAddress();
      if (ip) console.log(`  ${t.lan}:     http://${ip}:${app.port}/?k=${meta.key}`);
    }
    console.log(`  ${t.folder}:   ${relative(process.cwd(), dir) || '.'}  (data.db — ${t.data[meta.data] ?? meta.data})`);

    let tunnel = null;
    if (o.share) {
      console.log(`\n  ${t.tunneling}`);
      try {
        tunnel = await openTunnel(app.port);
        console.log(`  ${t.pub}: ${tunnel.url}/?k=${meta.key}`);
        console.log(`  ${t.tunnelNote(tunnel.via)}`);
      } catch (e) {
        console.log(`  ${t.tunnelFail(e.message)}`);
      }
    } else if (!o.lan) {
      console.log(`\n  ${t.hintShare}`);
    }
    console.log(`\n  ${t.stop}\n`);
    if (!o['no-open']) openBrowser(local);

    await new Promise((resolveStop) => {
      const stop = () => { tunnel?.stop(); app.close().then(resolveStop); };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
    return 0;
  } catch (e) {
    const plain = lang === 'vi' ? VI_ERRORS[e.code]?.(cmd) : null;
    console.error(`✖ ${plain ?? e.message}`);
    if (!(e instanceof SourceError) && process.env.H2A_DEBUG) console.error(e);
    return 1;
  }
}
