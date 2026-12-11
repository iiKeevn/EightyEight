const CACHE_NAME = 'ee-v2';
const PUSH_ICON = '/assets/logo-square-512.png?v=20261211';

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});

// Web Push: every push must show a notification (iOS revokes the subscription otherwise).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const title = String(d.title || 'Eighty Eight');
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || ''),
    icon: PUSH_ICON,
    badge: PUSH_ICON,
    tag: String(d.tag || 'ee-general'),
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    data: { url: String(d.url || '/admin'), tab: String(d.tab || ''), ref: String(d.ref || '') }
  }));
});

// Tapping a notification focuses an open admin tab (and tells it what to open) or opens the panel.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const target = new URL(data.url || '/admin', self.location.origin);
  if (target.origin !== self.location.origin || !target.pathname.startsWith('/admin')) target.href = new URL('/admin', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((c) => new URL(c.url).pathname.startsWith('/admin'));
    if (open) {
      await open.focus();
      open.postMessage({ type: 'ee-push-open', tab: data.tab || '', ref: data.ref || '' });
      return;
    }
    await self.clients.openWindow(target.href);
  })());
});