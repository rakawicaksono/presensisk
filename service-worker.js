const CACHE = 'presensi-shell-v67';
// Hanya file kecil yang di-precache. Logo/ikon besar diambil saat dibutuhkan, bukan saat install.
const SHELL = ['/', '/index.html', '/style.css', '/app-config.js', '/app.js', '/manifest.webmanifest', '/icons/favicon-16.png', '/icons/favicon-32.png', '/icons/favicon-48.png', '/icons/logo-sk-132.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname === '/api.php' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return;

  // Halaman: ambil dari jaringan, tapi jangan nunggu lama di koneksi lambat -> pakai cache setelah 3 detik.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const network = fetch(request).then(response => {
        if (response.ok) cache.put('/index.html', response.clone());
        return response;
      });
      const timeout = new Promise(resolve => setTimeout(() => resolve(null), 3000));
      try {
        const fast = await Promise.race([network, timeout]);
        if (fast) return fast;
        return (await cache.match('/index.html')) || network;
      } catch (e) {
        return (await cache.match('/index.html')) || Response.error();
      }
    })());
    return;
  }

  // CSS/JS/ikon/gambar: tampilkan dari cache langsung, perbarui diam-diam di belakang (stale-while-revalidate).
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    const refresh = fetch(request).then(response => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    }).catch(() => null);
    if (cached) { event.waitUntil(refresh); return cached; }
    return (await refresh) || Response.error();
  })());
});
