// promote: when the artifact has outgrown one page, draft the business document Clone Everything builds from.
// The draft only states what can be seen (title, description, the data the app actually saved); every rule,
// role and acceptance test is left as a question for a person, never guessed.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { descriptionOf } from './source.mjs';
import { openStore } from './store.mjs';

function shapeOf(value) {
  let v;
  try { v = JSON.parse(value); } catch { return 'text'; }
  if (Array.isArray(v)) {
    const first = v.find((x) => x && typeof x === 'object' && !Array.isArray(x));
    return first ? `list of { ${Object.keys(first).join(', ')} } (${v.length} rows)` : `list (${v.length} items)`;
  }
  if (v && typeof v === 'object') return `{ ${Object.keys(v).join(', ')} }`;
  return typeof v;
}

/** Collect what the app saved, without values (they may be personal). */
export function dataSummary(store) {
  const byKey = new Map();
  for (const row of store.dump()) {
    const area = row.scope.endsWith(':storage') ? 'window.storage' : 'localStorage';
    const shared = row.scope.startsWith('shared:');
    const id = `${area}|${row.key}`;
    const s = byKey.get(id) ?? { area, key: row.key, shared, owners: 0, shape: shapeOf(row.value) };
    s.owners += 1;
    byKey.set(id, s);
  }
  return [...byKey.values()];
}

export function businessDoc(dir, meta) {
  const html = meta.kind === 'html' && existsSync(join(dir, 'app.html')) ? readFileSync(join(dir, 'app.html'), 'utf8') : '';
  const description = descriptionOf(html);
  let saved = [];
  if (existsSync(join(dir, 'data.db'))) {
    const store = openStore(join(dir, 'data.db'));
    try { saved = dataSummary(store); } finally { store.close(); }
  }
  const today = new Date().toISOString().slice(0, 10);
  const records = saved.length
    ? saved.map((s) => `- \`${s.key}\` (${s.area}, ${s.shared ? 'shared by everyone' : `kept per person, ${s.owners} so far`}): ${s.shape}\n  - TODO: what is one of these called in your business, and which fields are required?`).join('\n')
    : '- TODO: nothing has been saved yet. Use the app for a while, then run promote again, or list the records here.';

  return `# App: ${meta.title}

<!-- Drafted by html-to-anything on ${today} from ${meta.source}. Answer every TODO in plain words, then:
     npx clone-everything check business-doc.md
     Values are not copied here: only the names and shapes of what the app saved. -->

## Purpose

${description || 'TODO: in two or three sentences, who uses this app and what it helps them do.'}

## Users and roles

- TODO: who uses it (for example: owner, staff, customer), and what each may see or change.

## Master data

- TODO: the lists shared with other apps (customers, items, staff, branches…). Mark each one you already keep elsewhere.

## Records

What the artifact saved so far:

${records}

## Workflow

- TODO: the statuses a record goes through, and who moves it from one to the next.

## Business rules

- TODO: one rule per line, each with an example with real numbers (BR-1, BR-2…).

## Reports

- TODO: what you need to see at the end of a day, week or month.

## Integrations

- TODO: other software or apps this one must send data to or receive data from.

## Acceptance tests

- TODO: AT-1 … "Given …, when …, then …", one per rule above.

## Out of scope

- TODO: what this app will not do.
`;
}
