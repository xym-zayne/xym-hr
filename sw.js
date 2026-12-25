// XYM HR – fast start: the app shell opens straight from the phone (cache first) and refreshes quietly in the background.
// Data (Supabase) always goes to the network. Each release bumps CACHE so the new shell is downloaded fresh.
const CACHE = 'xym-hr-v82';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png'];
// Install the complete, matching HTML before taking over existing tabs.
const VERSION = CACHE.slice(4);
self.addEventListener('install', e => e.waitUntil((async()=>{
  const res = await fetch('./index.html?release='+VERSION, {cache:'no-store'});
  if (!res.ok || (await res.clone().text()).match(/APP_VERSION\s*=\s*'([^']+)'/)?.[1] !== VERSION)
    throw Error('HR release not ready');
  const cache = await caches.open(CACHE);
  const covers=await fetch('./books-v75.jpg',{cache:'reload'});
  if(!covers.ok || !covers.headers.get('content-type')?.startsWith('image/')) throw Error('Covers not ready');
  await cache.put('./books-v75.jpg',covers);
  await Promise.all([cache.put('./',res.clone()),cache.put('./index.html',res)]);
  await Promise.all(SHELL.slice(2).map(async path=>{
    try { const r=await fetch(path,{cache:'reload'}); if(r.ok) await cache.put(path,r); } catch (_) {}
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async()=>{
  await self.clients.claim();
  const keys = await caches.keys();
  await Promise.all(keys.filter(k=>/^xym-hr-v\d+$/.test(k) && k!==CACHE).map(k=>caches.delete(k)));
})()));
self.addEventListener('message', e=>{
  if (e.data==='hr-version') e.source?.postMessage({type:'hr-version',version:VERSION});
});
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET') return;
  if (u.hostname === 'cdn.jsdelivr.net') {      // supabase library: keep a copy on the phone, never wait for the network
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); return r; })));
    return;
  }
  if (u.origin !== location.origin) return;      // Supabase calls go straight to the network
  if (req.mode==='navigate' && [new URL('./',self.registration.scope).pathname,new URL('index.html',self.registration.scope).pathname].includes(u.pathname)) {
    e.respondWith(caches.open(CACHE).then(c=>c.match('./index.html')).then(hit=>hit || fetch(req)));
    return;
  }
  if (u.search || u.pathname.endsWith('.webmanifest')) return;                          // update check (index.html?u=...) always hits the network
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
