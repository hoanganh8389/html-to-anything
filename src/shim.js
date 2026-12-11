/* html-to-anything browser shim — runs before the artifact's own scripts (storage contract html_app_storage@1).
 * localStorage   → kept on the server (data.db), loaded into the page before it starts, so reads stay synchronous.
 * window.storage → Claude's artifact storage API (get / set / delete / list, personal or shared), same server.
 * The page runs sandboxed (opaque origin): no cookies. Every call carries the visitor token as ?t=…, and is a
 * "simple" request (GET, or POST text/plain) so the browser sends no preflight.
 * sessionStorage and document.cookie throw in an opaque origin: they are replaced by harmless in-memory versions.
 * window.claude.complete → not available outside Claude; fails with a clear message.
 */
(function () {
  'use strict';
  var S = window.__H2A__ || {};
  var API = S.api || '/__h2a';
  var TOKEN = S.token || '';
  var local = new Map(Object.entries(S.local || {}));
  var pending = [];
  var timer = null;

  function url(path) {
    if (!TOKEN) return API + path;
    return API + path + (path.indexOf('?') < 0 ? '?' : '&') + 't=' + encodeURIComponent(TOKEN);
  }
  function request(method, path, body, keepalive) {
    return fetch(url(path), {
      method: method, credentials: TOKEN ? 'omit' : 'same-origin', keepalive: !!keepalive,
      headers: body ? { 'content-type': 'text/plain;charset=UTF-8' } : undefined, body: body,
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.message || ('HTTP ' + r.status));
        return j;
      });
    });
  }

  function post(ops, beacon) {
    var body = JSON.stringify({ ops: ops });
    if (beacon && navigator.sendBeacon && body.length < 60000) {
      if (navigator.sendBeacon(url('/kv'), new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return Promise.resolve();
    }
    return request('POST', '/kv', body, body.length < 60000);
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

  /** A Storage look-alike over a Map; onChange(op) is told about every write. */
  function makeStorage(map, onChange) {
    var api = {
      getItem: function (k) { k = String(k); return map.has(k) ? map.get(k) : null; },
      setItem: function (k, v) { k = String(k); v = String(v); map.set(k, v); onChange({ op: 'set', key: k, value: v }); },
      removeItem: function (k) { k = String(k); if (map.delete(k)) onChange({ op: 'delete', key: k }); },
      clear: function () { map.clear(); onChange({ op: 'clear' }); },
      key: function (i) { var ks = Array.from(map.keys()); return i >= 0 && i < ks.length ? ks[i] : null; },
    };
    // Like the real Storage: methods are not enumerable, so Object.keys(storage) lists only stored keys.
    Object.keys(api).forEach(function (k) { Object.defineProperty(api, k, { enumerable: false }); });
    Object.defineProperty(api, 'length', { get: function () { return map.size; }, enumerable: false, configurable: true });
    return new Proxy(api, {
      get: function (t, p) {
        if (p in t) return t[p];
        return typeof p === 'string' && map.has(p) ? map.get(p) : undefined;
      },
      set: function (t, p, v) { api.setItem(p, v); return true; },
      deleteProperty: function (t, p) { api.removeItem(p); return true; },
      has: function (t, p) { return p in t || map.has(p); },
      ownKeys: function () {
        var own = Reflect.ownKeys(api);
        return Array.from(map.keys()).filter(function (k) { return own.indexOf(k) < 0; }).concat(own);
      },
      getOwnPropertyDescriptor: function (t, p) {
        if (Object.prototype.hasOwnProperty.call(t, p)) return Object.getOwnPropertyDescriptor(t, p);
        if (map.has(p)) return { value: map.get(p), enumerable: true, configurable: true, writable: true };
        return undefined;
      },
    });
  }
  function define(target, name, getter) {
    try { Object.defineProperty(target, name, { configurable: true, get: getter }); return true; }
    catch (e) { return false; }
  }
  function throws(fn) { try { fn(); return false; } catch (e) { return true; } }

  // ---- localStorage → server ----------------------------------------------------
  var localStorageProxy = makeStorage(local, function (op) { op.area = 'local'; queue(op); });
  if (!define(window, 'localStorage', function () { return localStorageProxy; })) {
    console.warn('[html-to-anything] localStorage could not be replaced; data stays in this browser only.');
  }

  // ---- sessionStorage and document.cookie in an opaque origin ------------------
  if (throws(function () { return window.sessionStorage; })) {
    var sessionProxy = makeStorage(new Map(), function () {});
    define(window, 'sessionStorage', function () { return sessionProxy; });
  }
  if (throws(function () { return document.cookie; })) {
    try {
      Object.defineProperty(document, 'cookie', { configurable: true, get: function () { return ''; }, set: function () {} });
    } catch (e) { /* leave it */ }
  }

  // ---- window.storage (Claude artifact storage API) ------------------------------
  function call(method, path, body) {
    return flush(false).then(function () { return request(method, path, body ? JSON.stringify(body) : undefined); });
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
