/* Service worker: la app se abre y se usa sin cobertura.
   VERSION y SHELL los rellena scripts/build_site.py al publicar. Sin publicar (en local)
   SHELL está vacío y el código se pide siempre a la red.
   - Programa: se guarda completo al instalar cada versión; la página y sus módulos son siempre de la misma.
   - Datos: red primero; la última copia buena si no hay red o tarda demasiado.
   - Teselas y fuentes: caché primero, con límite. Las fotos no se guardan. */
const VERSION = "dev";
const SHELL = [];
const DATA = ["data/places.json", "data/areas.json", "data/photos.json"];
const C_SHELL = "dv-shell-" + VERSION, C_DATA = "dv-data", C_TILES = "dv-tiles", C_FONTS = "dv-fonts";
const TILE_HOSTS = /(^|\.)(tile\.openstreetmap\.org|tile\.opentopomap\.org|basemaps\.cartocdn\.com|server\.arcgisonline\.com)$/;
const FONT_HOSTS = /^fonts\.(googleapis|gstatic)\.com$/;
const MAX_TILES = 1500, MAX_FONTS = 40, WAIT_MS = 5000;

self.addEventListener("install", e => e.waitUntil(install()));
async function install() {
  await (await caches.open(C_SHELL)).addAll(SHELL.map(u => new Request(u, { cache: "reload" })));
  // los datos no son imprescindibles para instalar: si alguno falla se guardará en la próxima visita
  const data = await caches.open(C_DATA);
  await Promise.allSettled(DATA.map(async u => (await data.match(u)) || data.add(u)));
  await self.skipWaiting();
}
self.addEventListener("activate", e => e.waitUntil(activate()));
async function activate() {
  const keep = [C_SHELL, C_DATA, C_TILES, C_FONTS];
  await Promise.all((await caches.keys()).filter(k => k.startsWith("dv-") && !keep.includes(k)).map(k => caches.delete(k)));
  await self.clients.claim();
}

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin === location.origin) {
    if (e.request.mode === "navigate") e.respondWith(networkFirst(e, "./", C_SHELL, false));
    else if (u.pathname.includes("/data/")) e.respondWith(networkFirst(e, u.origin + u.pathname, C_DATA, true));
    else if (SHELL.length) e.respondWith(shellFirst(e.request));
  } else if (TILE_HOSTS.test(u.hostname)) e.respondWith(cacheFirst(e, C_TILES, MAX_TILES));
  else if (FONT_HOSTS.test(u.hostname)) e.respondWith(cacheFirst(e, C_FONTS, MAX_FONTS));
});

async function shellFirst(req) {
  const cache = await caches.open(C_SHELL);
  return (await cache.match(req)) || fetch(req);
}
/* Red con tiempo límite: con cobertura mala es mejor la copia guardada que una pantalla en blanco. */
async function networkFirst(e, key, name, store) {
  const cache = await caches.open(name);
  const net = fetch(e.request).then(async r => {
    if (store && r.ok) await cache.put(key, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  const saved = await cache.match(key);
  if (!saved) return net;
  const late = new Promise(ok => setTimeout(ok, WAIT_MS));
  const r = await Promise.race([net, late]).catch(() => null);
  return r && r.ok ? r : saved;
}
async function cacheFirst(e, name, max) {
  const cache = await caches.open(name);
  const hit = await cache.match(e.request);
  if (hit) return hit;
  const r = await fetch(e.request);
  if (r.ok) e.waitUntil(cache.put(e.request, r.clone()).then(() => trim(cache, name, max)).catch(() => {}));
  return r;
}
/* Quita lo más antiguo. Contar es caro: se hace una vez de cada 50 guardados. */
const puts = {};
async function trim(cache, name, max) {
  puts[name] = (puts[name] || 0) + 1;
  if (puts[name] % 50 !== 1) return;
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map(k => cache.delete(k)));
}
