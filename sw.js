/* Service Worker - Retomando o Controle (App Shell Offline-First v6)
 * Estrategia Network-First para index.html, app.js e manifest (evita cache obsoleto),
 * com fallback automatico para cache quando offline.
 * Nao armazena localStorage, dados sensiveis ou backups JSON.
 */
'use strict';

const CACHE_NAME = 'retomando-shell-v6';
const APP_SHELL = [
  './',
  './index.html',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-192-maskable.png',
  './icons/icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nunca interceptar ou cachear arquivos JSON de backup
  if (url.pathname.toLowerCase().endsWith('.json')) return;

  // Network-first para navegacao, HTML e JS (garante atualizacoes imediatas)
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  // Cache-first para icones estaticos
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
