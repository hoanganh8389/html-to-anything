// The app's data: one SQLite file (data.db) next to the artifact, built into Node — nothing to install.
// A scope is where a key lives:
//   shared:local      localStorage when the app runs with --data shared (everyone sees the same data)
//   u:<visitor>:local localStorage of one visitor (--data personal, the default)
//   shared:storage    window.storage.*(…, true)  — Claude's shared storage
//   u:<visitor>:storage window.storage.*(…)      — Claude's personal storage
import { DatabaseSync } from 'node:sqlite';

export const LIMITS = { keyLength: 200, valueBytes: 5 * 1024 * 1024, keysPerScope: 10_000 };

export class StoreError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS kv (
      scope TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (scope, key)
    );
  `);
  const q = {
    get: db.prepare('SELECT value FROM kv WHERE scope = ? AND key = ?'),
    all: db.prepare('SELECT key, value FROM kv WHERE scope = ? ORDER BY key'),
    keys: db.prepare('SELECT key FROM kv WHERE scope = ? AND key >= ? ORDER BY key'),
    count: db.prepare('SELECT COUNT(*) AS n FROM kv WHERE scope = ?'),
    set: db.prepare(`INSERT INTO kv (scope, key, value, updated_at) VALUES (?, ?, ?, ?)
                     ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`),
    del: db.prepare('DELETE FROM kv WHERE scope = ? AND key = ?'),
    clear: db.prepare('DELETE FROM kv WHERE scope = ?'),
    scopes: db.prepare('SELECT scope, COUNT(*) AS n FROM kv GROUP BY scope ORDER BY scope'),
    dump: db.prepare('SELECT scope, key, value, updated_at FROM kv ORDER BY scope, key'),
  };

  function check(key, value) {
    if (typeof key !== 'string' || key.length === 0 || key.length > LIMITS.keyLength) throw new StoreError('BAD_KEY', `A key must be 1–${LIMITS.keyLength} characters.`);
    if (value !== undefined && (typeof value !== 'string' || Buffer.byteLength(value) > LIMITS.valueBytes)) throw new StoreError('BAD_VALUE', 'A value must be text of at most 5 MB.');
  }

  return {
    get(scope, key) { return q.get.get(scope, key)?.value ?? null; },
    all(scope) { return Object.fromEntries(q.all.all(scope).map((r) => [r.key, r.value])); },
    keys(scope, prefix = '') {
      return q.keys.all(scope, prefix).map((r) => r.key).filter((k) => k.startsWith(prefix));
    },
    /** Apply operations in order, all or nothing. op: { scope, op: 'set'|'delete'|'clear', key?, value? } */
    apply(ops) {
      for (const o of ops) {
        if (o.op === 'set') check(o.key, o.value);
        else if (o.op === 'delete') check(o.key);
        else if (o.op !== 'clear') throw new StoreError('BAD_OP', `Unknown operation ${o.op}.`);
      }
      const now = new Date().toISOString();
      db.exec('BEGIN');
      try {
        for (const o of ops) {
          if (o.op === 'set') {
            if (q.get.get(o.scope, o.key) === undefined && q.count.get(o.scope).n >= LIMITS.keysPerScope) {
              throw new StoreError('TOO_MANY_KEYS', `At most ${LIMITS.keysPerScope} keys per scope.`);
            }
            q.set.run(o.scope, o.key, o.value, now);
          } else if (o.op === 'delete') q.del.run(o.scope, o.key);
          else q.clear.run(o.scope);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    scopes() { return q.scopes.all().map((r) => ({ scope: r.scope, keys: r.n })); },
    dump() { return q.dump.all(); },
    /** A consistent copy of the whole database in one file (works while the app is in use). */
    backupTo(file) { db.prepare('VACUUM INTO ?').run(file); },
    close() { db.close(); },
  };
}
