// SERVICE WORKER: Deixa o GigaBoy instalável no celular como app (PWA) e sempre puxa a versão mais nova quando online!
var CACHE_NAME = "gigaboy-pwa-v13";
var SHELL_FILES = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./manifest.json",
  "./assets/gigaboy-mascote.png",
  "./js/models/data.model.js",
  "./js/services/supabase.service.js",
  "./js/models/auth.model.js",
  "./js/models/order.model.js",
  "./js/vendor/pdf.min.js",
  "./js/services/pdf.service.js",
  "./js/services/csv.service.js",
  "./js/views/ui.view.js",
  "./js/views/admin.view.js",
  "./js/views/motoboy.view.js",
  "./js/controllers/app.controller.js"
];

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_FILES);
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (k) {
            if (k !== CACHE_NAME) return caches.delete(k);
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || e.request.url.indexOf("supabase.co") !== -1) {
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then(function (netRes) {
        if (netRes && netRes.ok) {
          var clone = netRes.clone();
          caches.open(CACHE_NAME).then(function (c) {
            c.put(e.request, clone);
          });
        }
        return netRes;
      })
      .catch(function () {
        return caches.match(e.request);
      })
  );
});
