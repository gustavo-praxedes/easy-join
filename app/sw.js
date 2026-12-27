"use strict";

// Pacote atômico por versão: HTML, CSS, JS, manifesto e ícones só andam juntos.
// - Instalar baixa o pacote inteiro da versão; se um arquivo falhar, o pacote
//   antigo continua valendo (nunca mistura arquivo novo com velho).
// - A casca do app é servida só do cache desta versão, ignorando ?v= do pedido:
//   pedido de outra versão recebe o arquivo desta, nunca o da rede solto.
// - Ao ativar, apaga todos os caches de outras versões (atualização limpa,
//   inclusive ao reinstalar). Cadastro fica no localStorage, nunca em cache.
const VERSAO = "0.2.3";
const CACHE = "easy-join-" + VERSAO;
const ARQUIVOS = [
  ".",
  "index.html",
  "style.css?v=" + VERSAO,
  "app.js?v=" + VERSAO,
  "manifest.json",
  "icons/icon.svg?v=" + VERSAO,
  "icons/icon-maskable.svg?v=" + VERSAO,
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

function ehCasca(url) {
  const caminho = url.pathname;
  return caminho.endsWith("/")
    || /\/(index\.html|style\.css|app\.js|manifest\.json)$/.test(caminho)
    || /\/icons\/icon(-maskable)?\.svg$/.test(caminho);
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // CDN e Zoom passam direto
  if (!ehCasca(url)) return; // resto vai à rede sem entrar no cache da versão
  e.respondWith(
    caches.open(CACHE)
      .then((c) => c.match(e.request, { ignoreSearch: true }))
      .then((hit) => hit || caches.match("index.html", { ignoreSearch: true }))
      .then((hit) => hit || fetch(e.request, { cache: "no-store" }))
  );
});
