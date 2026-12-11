/* html-to-anything browser shim — runs before the artifact's own scripts.
 * localStorage  → kept on the server (data.db), loaded into the page before it starts, so reads stay synchronous.
 * window.storage → Claude's artifact storage API (get / set / delete / list, personal or shared), served by the same server.
 * window.claude.complete → not available outside Claude; fails with a clear message.
 */
(function () {
  'use strict';
  var S = window.__H2A__ || {};
  var API = S.api || '/__h2a';
  var local = new Map(Object.entries(S.local || {}));
  var pending = [];
  var timer = null;

  function post(ops, beacon) {
    var body = JSON.stringify({ ops: ops });
    if (beacon && navigator.sendBeacon && body.length < 60000) {
      if (navigator.sendBeacon(API + '/kv', new Blob([body], { type: 'application/json' }))) return Promise.resolve();
    }
    return fetch(API + '/kv', {
      method: 'POST', credentials: 'same-origin', keepalive: body.length < 60000,
      headers: { 'content-type': 'application/json' }, body: body,
    }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (e) { throw new Error(e.message || ('HTTP ' + r.status)); });
      return r.json();
    });
  }

  var chain = Promise.resolve();
  function flush(beacon) {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pending.length) return chain;
    var ops = pending; pending = [];
    if (beacon) { post(ops, true); return chain; }
    chain = chain.then(function () { return post(ops); }).catch(function (e) { warn(e); });
    return chain;
  }
  function queue(op) {
    if (op.op === 'clear') pending = pending.filter(function (p) { return p.area !== op.area; });
    else pending = pending.filter(function (p) { return !(p.area === op.area && p.key === op.key && p.op !== 'clear'); });
    pending.push(op);
    if (!timer) timer = setTimeout(function () { flush(false); }, 250);
  }
  addEventListener('pagehide', function () { flush(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });

  var warned = false;
  function warn(e) {
    if (warned) return; warned = true;
    console.warn('[html-to-anything] could not save:', e);
    try {
      var d = document.createElement('div');
      d.textContent = (S.lang === 'vi' ? 'Không lưu được dữ liệu: ' : 'Could not save your data: ') + (e && e.message || e);
      d.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;background:#b42318;color:#fff;padding:8px 12px;border-radius:6px;font:14px system-ui';
      document.body.appendChild(d);
    } catch (_) { /* no body yet */ }
  }

  // ---- localStorage -------------------------------------------------------
  var api = {
    getItem: function (k) { k = String(k); return local.has(k) ? local.get(k) : null; },
    setItem: function (k, v) { k = String(k); v = String(v); local.set(k, v); queue({ area: 'local', op: 'set', key: k, value: v }); },
    removeItem: function (k) { k = String(k); if (local.delete(k)) queue({ area: 'local', op: 'delete', key: k }); },
    clear: function () { local.clear(); queue({ area: 'local', op: 'clear' }); },
    key: function (i) { var ks = Array.from(local.keys()); return i >= 0 && i < ks.length ? ks[i] : null; },
  };
  // Like the real Storage: methods are not enumerable, so Object.keys(localStorage) lists only stored keys.
  Object.keys(api).forEach(function (k) { Object.defineProperty(api, k, { enumerable: false }); });
  Object.defineProperty(api, 'length', { get: function () { return local.size; }, enumerable: false, configurable: true });
  var storageProxy = new Proxy(api, {
    get: function (t, p) {
      if (p in t) return t[p];
      return typeof p === 'string' && local.has(p) ? local.get(p) : undefined;
    },
    set: function (t, p, v) { api.setItem(p, v); return true; },
    deleteProperty: function (t, p) { api.removeItem(p); return true; },
    has: function (t, p) { return p in t || local.has(p); },
    ownKeys: function () {
      var own = Reflect.ownKeys(api);
      return Array.from(local.keys()).filter(function (k) { return own.indexOf(k) < 0; }).concat(own);
    },
    getOwnPropertyDescriptor: function (t, p) {
      if (Object.prototype.hasOwnProperty.call(t, p)) return Object.getOwnPropertyDescriptor(t, p);
      if (local.has(p)) return { value: local.get(p), enumerable: true, configurable: true, writable: true };
      return undefined;
    },
  });
  try { Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return storageProxy; } }); }
  catch (e) { console.warn('[html-to-anything] localStorage could not be replaced; data stays in this browser only.', e); }

  // ---- window.storage (Claude artifact storage API) -------------------------
  function call(method, path, body) {
    return flush(false).then(function () {
      return fetch(API + path, {
        method: method, credentials: 'same-origin',
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || ('HTTP ' + r.status)); return j; });
    });
  }
  function qs(o) { return Object.keys(o).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); }
  var claudeStorage = {
    get: function (key, shared) {
      return call('GET', '/kv?' + qs({ area: 'storage', shared: shared ? 1 : 0, key: String(key) })).then(function (r) {
        return r.found ? { key: String(key), value: r.value, shared: !!shared } : null;
      });
    },
    set: function (key, value, shared) {
      var v = typeof value === 'string' ? value : JSON.stringify(value);
      return call('POST', '/kv', { ops: [{ area: 'storage', shared: !!shared, op: 'set', key: String(key), value: v }] })
        .then(function () { return { key: String(key), value: v, shared: !!shared }; });
    },
    delete: function (key, shared) {
      return call('POST', '/kv', { ops: [{ area: 'storage', shared: !!shared, op: 'delete', key: String(key) }] })
        .then(function () { return { key: String(key), deleted: true, shared: !!shared }; });
    },
    list: function (prefix, shared) {
      return call('GET', '/list?' + qs({ area: 'storage', shared: shared ? 1 : 0, prefix: prefix || '' })).then(function (r) {
        return { keys: r.keys, prefix: prefix || '', shared: !!shared };
      });
    },
  };
  try { Object.defineProperty(window, 'storage', { configurable: true, writable: true, value: claudeStorage }); }
  catch (e) { window.storage = claudeStorage; }

  if (!window.claude) {
    window.claude = {
      complete: function () {
        return Promise.reject(new Error(S.lang === 'vi'
          ? 'Gọi AI (window.claude.complete) chỉ chạy bên trong Claude, không chạy khi tự host.'
          : 'AI calls (window.claude.complete) only work inside Claude, not when self-hosted.'));
      },
    };
  }
})();
