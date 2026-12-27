"use strict";

// Atualização imediata: rede primeiro para tudo da casca do app
// (HTML, JS, CSS, manifesto e ícones). Cache é só reserva offline.
// Cadastro de reuniões fica no localStorage, nunca em cache.
const CACHE = "easy-join-v5";
const ARQUIVOS = [
  ".",
  "index.html",
  "style.css?v=5",
  "app.js?v=5",
  "manifest.json",
  "icons/icon.svg",
  "icons/icon-maskable.svg",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // CDN e Zoom passam direto
  e.respondWith(
    fetch(e.request, { cache: "no-store" })
      .then((resp) => {
        if (resp && resp.ok) {
          const copia = resp.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copia));
        }
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then((hit) => hit || caches.match("index.html")))
  );
});
