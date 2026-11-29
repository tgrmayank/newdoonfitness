/* DOON FITNESS service worker: the whole app opens with no internet.
   - App files (HTML/JS/CSS): saved on first visit, served from cache, refreshed in the background.
   - Supabase data is NOT cached here: the app keeps its own copy in IndexedDB and syncs it. */
const CACHE = 'df-shell';
const STATIC = ['/', '/index.html', '/manifest.webmanifest', '/theme-init.js', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];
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
  e.waitUntil(self.registration.showNotification(d.title || 'DOON FITNESS', { body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: d.url || '/' } }));
});
