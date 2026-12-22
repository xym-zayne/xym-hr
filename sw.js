// XYM HR – fast start: the app shell opens straight from the phone (cache first) and refreshes quietly in the background.
// Data (Supabase) always goes to the network. Each release bumps CACHE so the new shell is downloaded fresh.
const CACHE = 'xym-hr-v50';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, {cache:'reload'})).then(r => r.ok && c.put(u, r)).catch(()=>{})))).catch(()=>{})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET') return;
  if (u.hostname === 'cdn.jsdelivr.net') {      // supabase library: keep a copy on the phone, never wait for the network
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })));
    return;
  }
  if (u.origin !== location.origin) return;      // Supabase calls go straight to the network
  if (u.search) return;                          // update check (index.html?u=...) always hits the network
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => hit || caches.match('./index.html'));
    return hit || net;
  }));
});

// Phone notifications (leave applied / approved / rejected)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'XYM HR', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'XYM HR', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'xym-hr-' + (d.url || ''), renotify: true,
    data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) if (w.url.startsWith(self.registration.scope)) { w.navigate(url); return w.focus(); }
    return clients.openWindow(url);
  }));
});
