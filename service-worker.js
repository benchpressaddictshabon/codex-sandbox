const CACHE_VERSION = "school-guide-v4";

// アプリ本体のキャッシュは全件成功させ、任意フォントの有無に影響されないようにする。
const REQUIRED_ASSETS = [
  "./",
  "index.html",
  "styles.css",
  "enhancements.css",
  "app.js",
  "enhancements.js",
  "manifest.json",
  "service-worker.js",
  "vendor/simple-pdf.js",
  "vendor/simple-pdf-v2.js",
  "icons/icon.svg",
];
const OPTIONAL_FONT_ASSETS = [
  "fonts/NotoSansJP-Regular.ttf",
  "fonts/NotoSansJP-Bold.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(REQUIRED_ASSETS);
    // フォントはGitHub側で後から追加できる任意資産。失敗してもインストールを継続する。
    await Promise.allSettled(OPTIONAL_FONT_ASSETS.map((path) => cache.add(path)));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
      }
      return response;
    })
    .catch(() => event.request.mode === "navigate" ? caches.match("index.html") : Response.error())));
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
