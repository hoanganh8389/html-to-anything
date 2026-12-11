// Where an artifact comes from (a file, a public claude.ai link, or an app folder made earlier),
// and the app folder it lives in: app.html | app.jsx, artifact.json, data.db.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';

export const META = 'artifact.json';

export class SourceError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Vietnamese-friendly slug: "Bảng chấm điểm CoMiSS" → "bang-cham-diem-comiss". */
export function slugify(text) {
  const s = String(text ?? '')
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 48).replace(/-+$/, '');
  return s || 'artifact';
}

/** Remove what claude.ai injects around a published artifact, keep the artifact itself. */
export function stripClaudeRuntime(html) {
  return html.replace(/<!--\s*frame-runtime\s*-->[\s\S]*?<!--\s*\/frame-runtime\s*-->\s*/g, '');
}

export function titleOf(html) {
  const m = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  return m ? decodeEntities(m[1].trim()) : '';
}

export function descriptionOf(html) {
  const m = /<meta\s+name=["'](?:claude:search|description)["']\s+content=["']([^"']*)["']/i.exec(html);
  return m ? decodeEntities(m[1].trim()) : '';
}

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

export function kindOf(file) {
  const ext = extname(file).toLowerCase();
  if (ext === '.html' || ext === '.htm') return 'html';
  if (['.jsx', '.tsx', '.js', '.ts'].includes(ext)) return 'jsx';
  return null;
}

const CLAUDE_LINK = /^https:\/\/(?:www\.)?claude\.(?:ai|site)\/(?:public\/)?artifacts?\/([A-Za-z0-9_-]+)/;
const FRAME_HOST = /^https:\/\/[a-z0-9-]+\.frame\.claudeusercontent\.com\//;

/** Fetch a public claude.ai artifact and return its own HTML. */
export async function fetchClaudeArtifact(url, fetchImpl = fetch) {
  let frameUrl;
  if (FRAME_HOST.test(url)) {
    frameUrl = new URL('/_f/current/', url).href;
  } else {
    const page = await fetchText(fetchImpl, url);
    const m = /data-frame-uchost="([a-z0-9-]+\.frame\.claudeusercontent\.com)"/.exec(page);
    if (!m) {
      throw new SourceError('NOT_PUBLIC',
        'This link does not open as a public artifact. In Claude, publish it (Share → Publish) and copy the link again, or download it (⋯ → Download) and run the file.');
    }
    frameUrl = `https://${m[1]}/_f/current/`;
  }
  const html = stripClaudeRuntime(await fetchText(fetchImpl, frameUrl));
  if (!/<html|<body|<div|<script/i.test(html)) throw new SourceError('NOT_HTML', 'The link did not return a web page.');
  return html;
}

async function fetchText(fetchImpl, url) {
  let res;
  try { res = await fetchImpl(url, { redirect: 'follow', headers: { 'user-agent': 'html-to-anything' } }); }
  catch (e) { throw new SourceError('FETCH_FAILED', `Could not download ${url}: ${e.message}`); }
  if (!res.ok) throw new SourceError('FETCH_FAILED', `Could not download ${url}: HTTP ${res.status}`);
  return await res.text();
}

/** Download what a link points to: a public claude.ai artifact, or one web page / one .jsx file. Returns { content, kind }. */
export async function loadLink(arg, fetchImpl) {
  if (CLAUDE_LINK.test(arg) || FRAME_HOST.test(arg)) return { content: await fetchClaudeArtifact(arg, fetchImpl), kind: 'html' };
  // Any other link to one web page or one .jsx file (a raw gist, a raw GitHub file, a shared .html…).
  let content = await fetchText(fetchImpl ?? fetch, arg);
  const kind = kindOf(new URL(arg).pathname) === 'jsx' && !/^\s*</.test(content) ? 'jsx' : 'html';
  if (kind === 'html' && !/<html|<body|<div|<script/i.test(content)) throw new SourceError('NOT_HTML', 'The link did not return a web page.');
  if (kind === 'html') content = stripClaudeRuntime(content);
  return { content, kind };
}

/** The title used when an artifact has none. */
export function fallbackTitle(link) {
  return CLAUDE_LINK.exec(link)?.[1] ?? (basename(new URL(link).pathname, extname(new URL(link).pathname)) || 'app');
}

export function isLink(arg) { return /^https?:\/\//i.test(arg); }

export function readMeta(dir) {
  const p = join(dir, META);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
}

export function writeMeta(dir, meta) {
  writeFileSync(join(dir, META), JSON.stringify(meta, null, 2) + '\n');
}

/**
 * Turn the argument into an app folder and return { dir, meta, updated }.
 * Running again with the same file or link refreshes app.html / app.jsx and keeps data.db.
 */
export async function prepareApp(arg, { cwd = process.cwd(), name, data, fetchImpl } = {}) {
  if (!arg) throw new SourceError('USAGE', 'Give an artifact: a .html / .jsx file, a public claude.ai link, or an app folder.');

  // 1. An app folder made earlier.
  const asPath = resolve(cwd, arg);
  if (!isLink(arg) && existsSync(asPath) && statSync(asPath).isDirectory()) {
    const meta = readMeta(asPath);
    if (!meta) throw new SourceError('NOT_APP', `${arg} is a folder but not an app folder (no ${META}).`);
    if (data && data !== meta.data) { meta.data = data; writeMeta(asPath, meta); }
    return { dir: asPath, meta, updated: false };
  }

  // 2. A link or a file: read the artifact.
  let content, kind, source;
  if (isLink(arg)) {
    ({ content, kind } = await loadLink(arg, fetchImpl));
    source = arg;
  } else {
    if (!existsSync(asPath)) throw new SourceError('NOT_FOUND', `File not found: ${arg}`);
    kind = kindOf(asPath);
    if (!kind) throw new SourceError('UNKNOWN_FILE', 'Supported files: .html, .htm (web page artifacts), .jsx, .tsx (React artifacts).');
    content = readFileSync(asPath, 'utf8');
    if (kind === 'html') content = stripClaudeRuntime(content);
    source = asPath;
  }

  const title = kind === 'html' ? titleOf(content) : '';
  const fallback = isLink(arg)
    ? (CLAUDE_LINK.exec(arg)?.[1] ?? (basename(new URL(arg).pathname, extname(new URL(arg).pathname)) || 'app'))
    : basename(asPath, extname(asPath));
  const dir = resolve(cwd, name ? slugify(name) : slugify(title || fallback));

  let meta = existsSync(dir) ? readMeta(dir) : null;
  if (existsSync(dir) && !meta) throw new SourceError('FOLDER_TAKEN', `The folder ${dir} exists and is not an app folder. Pick another name with --name.`);
  mkdirSync(dir, { recursive: true });

  const appFile = kind === 'html' ? 'app.html' : 'app.jsx';
  const before = existsSync(join(dir, appFile)) ? readFileSync(join(dir, appFile), 'utf8') : null;
  writeFileSync(join(dir, appFile), content);

  if (!meta) {
    meta = {
      title: title || fallback,
      kind,
      source,
      data: data ?? 'personal',
      key: randomBytes(12).toString('base64url'),
      id: randomBytes(4).toString('hex'),
      createdAt: new Date().toISOString(),
    };
  } else {
    meta.kind = kind;
    meta.source = source;
    if (title) meta.title = title;
    if (data) meta.data = data;
  }
  writeMeta(dir, meta);
  return { dir, meta, updated: before !== null && before !== content };
}
