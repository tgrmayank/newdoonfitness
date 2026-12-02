/* DOON FITNESS service worker: the whole app opens with no internet.
   - App files (HTML/JS/CSS): saved on first visit, served from cache, refreshed in the background.
   - Supabase data is NOT cached here: the app keeps its own copy in IndexedDB and syncs it. */
const CACHE = 'df-shell';
const STATIC = ['/', '/index.html', '/manifest.webmanifest', '/theme-init.js', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/badge-96.png'];
const assetsIn = html => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]);

async function precacheFrom(html, cache) {
  const need = assetsIn(html);
  await Promise.all(need.map(async u => { if (!(await cache.match(u))) { try { await cache.add(u); } catch (e) {} } }));
  for (const k of await cache.keys()) { const p = new URL(k.url).pathname; if (p.startsWith('/assets/') && !need.includes(p)) await cache.delete(k); }
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const res = await fetch('/index.html', { cache: 'reload' });
    const html = await res.clone().text();
    await cache.put('/index.html', res.clone()); await cache.put('/', res);
    await Promise.all(STATIC.slice(2).map(u => cache.add(u).catch(() => {})));
    await precacheFrom(html, cache);
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== 'df-photos') await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {   /* network first (fresh app), cache when offline or slow */
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(r), new Promise((_, rej) => setTimeout(() => rej(), 3500))]);
        if (res.ok) { const c = res.clone(); e.waitUntil(c.text().then(async t => { await cache.put('/index.html', new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); await precacheFrom(t, cache); })); return res; }
      } catch (_) {}
      return (await cache.match('/index.html')) || (await cache.match('/')) || new Response('Offline', { status: 503 });
    })());
    return;
  }
  if (u.pathname.startsWith('/assets/')) {   /* hashed files never change: cache first */
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(r)) || fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; })));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => {   /* icons, manifest: instant from cache, refreshed behind */
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});


/* notification tap: open / focus the app on the right page */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const to = '/#' + ((e.notification.data && e.notification.data.url) || '/');
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { await c.focus(); try { await c.navigate(to); } catch (_) {} return; } }
    await self.clients.openWindow(to);
  })());
});
/* ready for real background push (needs a server, see README) */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'DOON FITNESS', { body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: d.url || '/' } }));
});


/* ================= BACKGROUND SYNC =================
   Changes made offline wait in IndexedDB ('queue'). When the phone gets internet again the browser wakes this worker
   (even if the app is closed) and the changes are sent from here. Needs Android Chrome / installed app; on iPhone the
   changes are sent the next time the app is opened.
   Same rules as the app: oldest change first, a change is removed only after the server accepted it. */
const MAX_TRY = 6;
const idbOpen = () => new Promise((res, rej) => {
  const r = indexedDB.open('df-app', 1);
  r.onupgradeneeded = () => { const d = r.result; for (const n of ['kv', 'blobs']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); if (!d.objectStoreNames.contains('queue')) d.createObjectStore('queue', { keyPath: 'qid', autoIncrement: true }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('db busy'));
});
const idbRun = (store, mode, make) => idbOpen().then(d => new Promise((res, rej) => {
  const tx = d.transaction(store, mode), r = make(tx.objectStore(store));
  tx.oncomplete = () => { d.close(); res(r.result); }; tx.onerror = tx.onabort = () => { d.close(); rej(tx.error || r.error); };
}));
const kvGet = k => idbRun('kv', 'readonly', s => s.get(k));
const kvSet = (k, v) => idbRun('kv', 'readwrite', s => s.put(v, k));
const blobGet = k => idbRun('blobs', 'readonly', s => s.get(k));
const blobDel = k => idbRun('blobs', 'readwrite', s => s.delete(k)).catch(() => {});
const qAll = () => idbRun('queue', 'readonly', s => s.getAll());
const qDel = id => idbRun('queue', 'readwrite', s => s.delete(id));
const qPut = op => idbRun('queue', 'readwrite', s => s.put(op));
const withLock = (name, fn) => (self.navigator && navigator.locks && navigator.locks.request ? navigator.locks.request(name, fn) : fn());

async function http(cfg, token, method, path, o = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), o.timeout || 30000);
  let r;
  try {
    r = await fetch(cfg.url + path, { method, signal: ac.signal, body: o.raw ? o.body : o.body !== undefined ? JSON.stringify(o.body) : undefined,
      headers: { apikey: cfg.key, Authorization: 'Bearer ' + token, ...(o.raw ? {} : { 'Content-Type': 'application/json' }), ...(o.headers || {}) } });
  } catch (_) { throw Object.assign(new Error('network'), { net: true }); }
  finally { clearTimeout(t); }
  if (!r.ok) { let j = {}; try { j = await r.json(); } catch (_) {} throw Object.assign(new Error(j.message || j.error_description || j.error || 'HTTP ' + r.status), { status: r.status, code: j.code, sc: j.statusCode }); }
  return r;
}
const isNetErr = e => e.net || e.status === 0 || e.status >= 500 || e.status === 429 || e.status === 408;
const isAuthErr = e => e.status === 401 || e.code === 'PGRST301' || /jwt/i.test(e.message || '');
const isDupErr = e => String(e.sc) === '409' || e.status === 409 || /already exists|duplicate/i.test(e.message || '');
const encPath = p => p.split('/').map(encodeURIComponent).join('/');

/* a valid login token: the saved one if it still has time, otherwise refreshed here and saved for the app to use */
async function getToken(cfg) {
  return withLock('lock:df-auth', async () => {   /* same lock name the app's login library uses, so both never refresh at once */
    const raw = await kvGet('auth:df-auth'); if (!raw) throw Object.assign(new Error('no login'), { noauth: true });
    let ses; try { ses = JSON.parse(raw); } catch (_) { throw Object.assign(new Error('no login'), { noauth: true }); }
    if (ses.access_token && ses.expires_at && ses.expires_at * 1000 - 90000 > Date.now()) return ses.access_token;
    if (!ses.refresh_token) throw Object.assign(new Error('no login'), { noauth: true });
    let r;
    try { r = await fetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: ses.refresh_token }) }); }
    catch (_) { throw Object.assign(new Error('network'), { net: true }); }
    if (!r.ok) { if (r.status >= 500 || r.status === 429 || r.status === 408) throw Object.assign(new Error('network'), { net: true }); throw Object.assign(new Error('login expired'), { noauth: true }); }
    const n = await r.json();
    if (!n.access_token || !n.refresh_token) throw Object.assign(new Error('login expired'), { noauth: true });
    const next = { ...ses, ...n, expires_at: n.expires_at || Math.round(Date.now() / 1000) + (n.expires_in || 3600) };
    await kvSet('auth:df-auth', JSON.stringify(next));
    return next.access_token;
  });
}

async function runOp(cfg, token, op) {
  const pk = op.pk || 'id';
  if (op.t === 'up') await http(cfg, token, 'POST', `/rest/v1/${op.table}?on_conflict=id`, { body: op.row, headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' } });
  else if (op.t === 'upd') await http(cfg, token, 'PATCH', `/rest/v1/${op.table}?${pk}=eq.${encodeURIComponent(op.id)}`, { body: op.patch, headers: { Prefer: 'return=minimal' } });
  else if (op.t === 'del') await http(cfg, token, 'DELETE', `/rest/v1/${op.table}?${pk}=eq.${encodeURIComponent(op.id)}`, { headers: { Prefer: 'return=minimal' } });
  else if (op.t === 'rmobj') { try { await http(cfg, token, 'DELETE', `/storage/v1/object/${cfg.bucket}`, { body: { prefixes: [op.path] } }); } catch (e) { if (isNetErr(e) || isAuthErr(e)) throw e; } }
  else if (op.t === 'photo') {
    const blob = await blobGet(op.key); if (!blob) return;
    const path = `${cfg.gym}/${op.key}.jpg`;
    try { await http(cfg, token, 'POST', `/storage/v1/object/${cfg.bucket}/${encPath(path)}`, { raw: true, body: blob, timeout: 60000, headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' } }); }
    catch (e) { if (!isDupErr(e)) throw e; }
    const r = await http(cfg, token, 'PATCH', `/rest/v1/members?id=eq.${encodeURIComponent(op.mid)}&select=id`, { body: { photo: path }, headers: { Prefer: 'return=representation' } });
    let rows = []; try { rows = await r.json(); } catch (_) {}
    const rm = p => http(cfg, token, 'DELETE', `/storage/v1/object/${cfg.bucket}`, { body: { prefixes: [p] } }).catch(() => {});
    if (!rows.length) await rm(path);
    else {
      if (op.old) await rm(op.old);
      try { await (await caches.open('df-photos')).put('/__photo/' + path, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } })); } catch (_) {}
    }
    await blobDel(op.key);
  }
}

async function bury(op, e) {
  try { const d = (await kvGet('dead')) || []; d.push({ op, err: e.message || 'unknown', at: Date.now() }); await kvSet('dead', d.slice(-50)); } catch (_) {}
  if (op.t === 'photo') await blobDel(op.key);
}

/* returns the number of changes sent; throws only when the browser should try again later (no internet / server busy) */
async function bgSync() {
  const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const open = cs.filter(c => c.visibilityState === 'visible');
  if (open.length) { open.forEach(c => c.postMessage({ type: 'df-sync' })); return 0; }   /* the app is on screen: it syncs itself */
  const cfg = await kvGet('cfg'); if (!cfg || !cfg.url || !cfg.key) return 0;
  if (!(await qAll()).length) return 0;
  return withLock('df-flush', async () => {
    let sent = 0, token = null, authTry = 0, netFail = false;
    for (;;) {
      const q = await qAll(); if (!q.length) break;
      const op = q[0];
      try {
        if (!token) token = await getToken(cfg);
        await runOp(cfg, token, op);
      } catch (e) {
        if (e.noauth) break;   /* login is gone: the app asks the user to log in again, changes stay saved */
        if (isNetErr(e)) { netFail = true; break; }
        if (isAuthErr(e)) { if (++authTry > 2) break; token = null; try { const raw = JSON.parse(await kvGet('auth:df-auth')); raw.expires_at = 0; await kvSet('auth:df-auth', JSON.stringify(raw)); } catch (_) {} continue; }
        op.tries = (op.tries || 0) + 1; op.err = e.message || 'unknown';
        if (op.tries < MAX_TRY) { await qPut(op); break; }
        await bury(op, e);
      }
      await qDel(op.qid); sent++;
    }
    if (sent > 0 && !(await qAll()).length && self.Notification && Notification.permission === 'granted' && (await kvGet('notifyOn')) !== false) {
      try { await self.registration.showNotification('Back online', { body: `${sent} change${sent > 1 ? 's' : ''} synced.`, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', tag: 'df-online', data: { url: '/' } }); } catch (_) {}
    }
    if (netFail) throw new Error('retry later');
    return sent;
  });
}
self.addEventListener('sync', e => { if (e.tag === 'df-sync') e.waitUntil(bgSync()); });
self.addEventListener('periodicsync', e => { if (e.tag === 'df-sync-p') e.waitUntil(bgSync().catch(() => {})); });
