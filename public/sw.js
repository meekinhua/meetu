// The app runs fully on the visitor's device. The server only hands out these files once.
// The build fills in the values below. Models have their own cache, so app updates do not download them again.
const APP = 'meetu-app-__APPV__', ML = 'meetu-ml-__MLV__', APP_FILES = __APPF__, ML_FILES = __MLF__;
const fill = async (name, files) => { const c = await caches.open(name), miss = []; for (const f of files) if (!(await c.match(f))) miss.push(new Request(f, { cache: 'no-cache' })); while (miss.length) await c.addAll(miss.splice(0, 4)); }; // a few at a time, to stay light on phones
self.addEventListener('install', e => e.waitUntil(fill(APP, APP_FILES).then(() => fill(ML, ML_FILES)).then(() => self.skipWaiting())));
// A new version takes over at once. Windows still on the old one keep working from its cache, which is removed when a single window is left on the new one.
const old = async () => (await caches.keys()).filter(x => /^(dewlight|meetu)-/.test(x) && x !== APP && x !== ML);
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'tidy') e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async w => { if (w.filter(c => !c.url.includes('/ml/')).length < 2) await Promise.all((await old()).map(x => caches.delete(x))); })); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  const ml = u.pathname.includes('/ml/');
  e.respondWith((async () => {
    const c = await caches.open(ml ? ML : APP), hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit;
    if (r.mode === 'navigate' && !ml) { const page = await c.match('./index.html'); if (page) return page; }
    for (const x of await old()) { const h = await (await caches.open(x)).match(r, { ignoreSearch: true }); if (h) return h; }
    const res = await fetch(r); if (ml && res.status === 200) c.put(r, res.clone()); return res; // files only older browsers need
  })());
});
