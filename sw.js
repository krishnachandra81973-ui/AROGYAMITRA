/* ArogyaMitra PWA Service Worker — App Shell Only (Never caches PHI / APIs / Rx images) */
'use strict';

const CACHE_NAME = 'arogyamitra-shell-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.png',
  '/css/tokens.css',
  '/css/base.css',
  '/css/components.css',
  '/css/pages.css',
  '/js/data.js',
  '/js/i18n.js',
  '/js/app.js',
  '/js/platform.js',
  '/assets/logo-mark.png',
  '/assets/logo-badge.png',
  '/assets/pwa-icon-192.png',
  '/assets/pwa-icon-512.png'
];

function isSensitiveRequest(url) {
  const path = url.pathname || '';
  if (path.startsWith('/api/')) return true;
  if (path === '/admin' || path.startsWith('/admin/') || path === '/admin.html') return true;
  if (url.searchParams.get('action') === 'image') return true;
  if (path.startsWith('/uploads/')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL.map((asset) =>
            fetch(asset, { cache: 'no-cache' })
              .then((res) => (res.ok ? cache.put(asset, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (isSensitiveRequest(url)) return;

  // Network-first for HTML navigations so fresh updates always show when online.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((hit) => hit || caches.match('/')))
    );
    return;
  }

  // Network-first with cache fallback for same-origin static shell assets.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
