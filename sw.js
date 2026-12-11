/* Service Worker - Retomando o Controle (App Shell Offline-First v2)
 * Armazena apenas os arquivos estaticos do app shell.
 * Nao armazena localStorage, dados sensiveis ou backups JSON.
 */
'use strict';

const CACHE_NAME = 'retomando-shell-v2';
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

  // Navegacao same-origin: cache-first com fallback seguro para ./index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        if (cached) return cached;
        return fetch(req).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  // Estrategia cache-first apenas para arquivos estaticos do app shell
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req);
    })
  );
});
