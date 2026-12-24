// One complete release per cache. Bump RELEASE when any shipped asset changes.
// A new worker waits for current windows to close rather than replacing a running session.
const RELEASE = 'cutaway-01';
const ROOT = new URL(self.registration.scope);
const PREFIX = 'holdtrace:' + ROOT.pathname + ':';
const CACHE = PREFIX + RELEASE;
const PAGE = new URL('index.html', ROOT).href;
const paths = (folder, names, ext = '') =>
  names.trim().split(/\s+/).map(name => folder + name + ext);

// Only public, static files are fetched. No journal entries, URL queries or request history.
const ASSETS = [
  'index.html', 'manifest.webmanifest', 'field.css', 'journal.css', 'js/kit.css',
  'club.css', 'radio.css', 'locker.css', 'thumb.css', 'rangeday.css',
  ...paths('art/', 'lane07 desk storm night', '.jpg'),
  ...paths('studio/', 'sight_red_dot sight_4x sight_irons metal_knurled_aluminum brass_sooty brass_dull switch_sear_v3 paper_holes weather_dial_v2 metal_dark_painted ride_sky ride_dust ride_rain ride_bucket', '.webp'),
  ...paths('art/icon-', '192 512 180', '.png'),
  ...paths('art/Barlow-', 'Regular Medium SemiBold Bold', '.ttf'),
  ...paths('art/BarlowCondensed-', 'Medium SemiBold Bold ExtraBold', '.ttf'),
  ...paths('js/', 'main field journal scene audio card coachui labui sky whycam fpv news turret rangeday fpmodel opticdial brasspile zerolane paperwalk rideout cutaway snap weatherdial club clubradio locker ambient desert install thumb thumb-panel panorama swipe-test pulse', '.js'),
  ...paths('../../js/engine/', 'index assembly_graph body catalog coach cycle daily lab press pulse qual range seating shooter stats tape trajectory util voice weapon zero', '.js'),
  ...paths('../../assets/img/holdtrace/plate_', 'dawn dusk midday overcast', '.jpg'),
  ...paths('../../assets/audio/foley/', 'ar15_556_shot_1 ar15_556_shot_2', '.wav'),
  ...paths('../../assets/audio/foley/', 'ar15_556_shot_far ar15_556_shot_side ar15_bolt_drop ar15_bolt_pull_back ar15_dry_fire ar15_full_rack ar15_mag_detach ar15_mag_insert ar15_safety ar15_trigger_reset bolt_lug_lockup brass_eject_clink mag_seat_click sear_hammer_snap', '.mp3')
].map(path => new URL(path, ROOT).href);
const FILES = new Set(ASSETS);

async function fill() {
  const cache = await caches.open(CACHE);
  // addAll commits atomically. A partial fetch cannot replace the previous working set.
  await cache.addAll(ASSETS.map(url => new Request(url, {
    mode:'same-origin', credentials:'omit', cache:'reload', redirect:'error'
  })));
}
self.addEventListener('install', event => event.waitUntil(fill()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Range')) return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin) return;
  // Launches with deep-link parameters use the same local document. The URL stays intact.
  const file = request.mode === 'navigate' &&
    (url.pathname === ROOT.pathname || url.pathname === ROOT.pathname + 'index.html')
    ? PAGE : url.href;
  if (!FILES.has(file)) return;
  event.respondWith((async () => {
    let hit;
    try { hit = await caches.match(file, { cacheName: CACHE }); } catch { /* Network fallback. */ }
    return hit || fetch(request);
  })());
});
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port || event.data !== 'offline-status') return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      const keys = new Set((await cache.keys()).map(r => r.url));
      port.postMessage({ready: ASSETS.every(url => keys.has(url))});
    } catch { port.postMessage({ready:false}); }
  })());
});
