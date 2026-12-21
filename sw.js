// SERVICE WORKER: Deixa o GigaBoy instalável no celular como app (PWA) e abre rapidinho!
var CACHE_NAME = "gigaboy-pwa-v1";
var SHELL_FILES = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./manifest.json",
  "./assets/gigaboy-mascote.png",
  "./js/models/data.model.js",
  "./js/models/auth.model.js",
  "./js/models/order.model.js",
  "./js/services/supabase.service.js",
  "./js/services/pdf.service.js",
  "./js/services/csv.service.js",
  "./js/views/ui.view.js",
  "./js/views/admin.view.js",
  "./js/views/motoboy.view.js",
  "./js/controllers/app.controller.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_FILES);
    })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || e.request.url.indexOf("supabase.co") !== -1) {
    return;
  }
  e.respondWith(
    fetch(e.request).catch(function () {
      return caches.match(e.request);
    })
  );
});
