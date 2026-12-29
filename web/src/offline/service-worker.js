/** Keeps the whole game on the device and serves it from there, so that it
 * starts without a connection. The build puts the inventory of the site, each
 * file with its SHA-256, in the place of null (scripts/offline-build.mjs). */
const FILES = /* OFFLINE_SITE */ null;
// Those that only some players need, the pictures of each set of cards. They
// are stored once a page asks for them, and stay.
const LATER = /* OFFLINE_LATER */ null;
/** The networks that play against you or give you tips, and their runtime. Only
 * a page that needs them asks for them, and keeps them (lib/kept-files.js). */
const NETWORK = /* OFFLINE_NETWORK */ null;
const scope = new URL(self.registration.scope);
// GitHub Pages projects share an origin. Never touch another app's caches.
const CACHE = `schafkopf-offline-v1:${scope.pathname}`, NETWORK_CACHE = `schafkopf-network-v1:${scope.pathname}`;
// Stored under the hash of its content, once that has been checked: a new
// version fetches only the files that have changed.
const keyFor = entry => new URL(`__offline_content__/${entry.hash}`, scope).href;
const networkKey = entry => new URL(`__network__/${entry.hash}`, scope).href;
// A file of the network may be kept in pieces, whose addresses begin alike.
const isOfNetwork = url => NETWORK.some(entry => url.startsWith(networkKey(entry)));
// Beside them the page notes which networks this device uses, by their names
// with a blank between them. Before there could be two at once it was one name.
const USED = new URL('__network__/played', scope).href;
const entries = new Map([...FILES, ...LATER].map(entry => [new URL(entry.url, scope).pathname, entry]));
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp',
  ico: 'image/x-icon', txt: 'text/plain; charset=utf-8', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };

/** Whether every file of this version is on the device. */
async function saved() {
  try {
    const cache = await caches.open(CACHE);
    for (const entry of FILES) if (!await cache.match(keyFor(entry))) return false;
    return true;
  } catch { return false; }
}

// No fixed cap on a file, which on a slow link would be lost whole at every
// attempt: one that keeps arriving goes on, one silent for a minute has stalled.
const IDLE_MS = 60000;
/** The bytes of a file, only if they are this version's. `arrived` hears how
 * many of them are there, and can end it. */
async function download(entry, options, arrived = () => {}) {
  const abort = new AbortController();
  let timer;
  const arriving = () => { clearTimeout(timer); timer = setTimeout(() => abort.abort(new Error('silent for a minute')), IDLE_MS); };
  try {
    arriving();
    const response = await fetch(new URL(entry.url, scope), { ...options, signal: abort.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(entry.bytes), reader = response.body.getReader();
    let seen = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      if (seen + part.value.length > bytes.length) throw new Error('too long');
      bytes.set(part.value, seen);
      seen += part.value.length;
      arriving();
      await arrived(bytes, seen);
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (seen < bytes.length || Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== entry.hash) throw new Error('another version, or incomplete');
    return bytes;
  } catch (error) {
    throw new Error(`${entry.url} was not loaded: ${error.message}`, { cause: error });
  } finally { clearTimeout(timer); abort.abort(); }
}
const refused = cause => Object.assign(new Error(`The browser's storage refused the game: ${cause.message}`), { storage: true });
/** A file out of the browser's own cache, where a page that has just loaded
 * left most of the game, or from the server past that cache; then stored. */
async function fetched(entry, cache) {
  const bytes = await download(entry, { cache: 'only-if-cached', mode: 'same-origin' }).catch(() => download(entry, { cache: 'no-store' }));
  const type = TYPES[entry.url.split('.').pop()] ?? 'application/octet-stream';
  const response = new Response(bytes, { headers: { 'Content-Type': type, 'Content-Length': String(entry.bytes), 'X-Content-Type-Options': 'nosniff' } });
  try { await cache.put(keyFor(entry), response.clone()); return { response }; } catch (error) { return { response, refusal: refused(error) }; }
}
const downloads = new Map();
/** A file of this version. The page gets it also where storage refuses it;
 * `durable` asks that it be stored. */
async function ensure(entry, durable) {
  let cache, hit;
  try { cache = await caches.open(CACHE); hit = await cache.match(keyFor(entry)); } catch (error) { if (durable) throw refused(error); }
  if (hit) return hit;
  if (!downloads.has(entry.hash)) downloads.set(entry.hash, fetched(entry, cache).finally(() => downloads.delete(entry.hash)));
  const { response, refusal } = await downloads.get(entry.hash);
  if (durable && refusal) throw refusal;
  return response.clone();
}
let preparing = null;
/** Stores what is missing, four files at a time. A lane that fails stops and
 * the others go on, so that the next attempt fetches only the rest. */
function prepare() {
  preparing ??= (async () => {
    const files = [...new Map(FILES.map(entry => [entry.hash, entry])).values()];
    const lanes = await Promise.allSettled(Array.from({ length: 4 }, async () => { while (files.length) await ensure(files.shift(), true); }));
    const failed = lanes.find(lane => lane.status === 'rejected');
    if (failed) throw failed.reason;
  })().finally(() => { preparing = null; });
  return preparing;
}
// A piece is kept as soon as it is so large.
const PIECE = 2 ** 20;
/** Brings this version's network along where another one is kept: else the
 * first start after the update would be without any if it has no connection.
 * Of several only those that are used, against you or for your tips, and none
 * where the note is empty; the first versions had the small one alone, and noted
 * nothing at all. It is kept in pieces, at the addresses where the page looks
 * for them (lib/kept-files.js). The page checks the whole, and fetches the rest
 * of one that `isOver` or a lost connection has cut off. */
async function bring(isOver) {
  const cache = await caches.open(NETWORK_CACHE);
  if ((await cache.keys()).every(({ url }) => url === USED || isOfNetwork(url))) return;
  const used = (await (await cache.match(USED))?.text() ?? 'network').split(' ').filter(Boolean);
  if (!used.length) return;
  for (const entry of NETWORK.filter(({ name }) => name === 'runtime' || used.includes(name))) {
    const key = networkKey(entry);
    if (isOver()) return;
    if (await cache.match(key)) continue;
    let kept = 0;
    await download(entry, { cache: 'no-store' }, async (bytes, seen) => {
      if (isOver()) throw new Error('the install has to end');
      if (seen - kept < PIECE && seen < bytes.length) return;
      await cache.put(kept ? `${key}/${kept}` : key, new Response(bytes.slice(kept, seen)));
      kept = seen;
    });
  }
}
// Firefox ends an install after a minute, and the update with it. On many a
// link the large network takes longer.
const BRING_MS = 45000;
/** That it does not come, or not before `time` is up, is no reason to do
 * without the update. */
async function bringNetwork(time) {
  let isOver = false;
  await Promise.race([bring(() => isOver).catch(() => {}), time.then(() => { isOver = true; })]);
}

/** This installation's windows, controlled or not; other projects' pages on
 * the same origin are none of them. */
const windows = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(client => client.url.startsWith(scope.href));
/** The player's word that this version replace the one that runs. Refused
 * while another window is open: the files it was built with would go. */
async function takeOver(asking) {
  if ((await windows()).some(client => client.id !== asking?.id)) return false;
  void self.skipWaiting();
  return true;
}
/** Lets go of the files of earlier versions, but while a newer one arrives or
 * waits: it has counted its files as stored, and never looks again. */
async function prune() {
  const files = new Set([USED, ...[...FILES, ...LATER].map(keyFor)]);
  for (const name of [CACHE, NETWORK_CACHE]) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      if (self.registration.installing || self.registration.waiting) return;
      if (!files.has(request.url) && !isOfNetwork(request.url)) await cache.delete(request);
    }
  }
}

self.addEventListener('install', event => {
  let timer;
  const time = new Promise(done => { timer = setTimeout(done, BRING_MS); });
  // The page is told why before this worker is gone: storage that refused the
  // game refuses it again, and is not asked every few minutes (offline.js).
  event.waitUntil(prepare().then(() => bringNetwork(time), async error => {
    for (const client of await windows()) client.postMessage({ type: 'SCHAFKOPF_INSTALL_FAILED', storage: Boolean(error.storage) });
    throw error;
  }).finally(() => clearTimeout(timer)));
});
self.addEventListener('activate', event => { event.waitUntil(prune().finally(() => self.clients.claim())); });
const QUESTIONS = ['SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVE', 'SCHAFKOPF_KEEP', 'SCHAFKOPF_TAKE_OVER'];
/** What a page is answered (offline.js). */
async function answer(question, asking, files) {
  if (question === 'SCHAFKOPF_KEEP') {
    const asked = files.map(url => entries.get(new URL(url, scope).pathname)).filter(Boolean);
    await Promise.all(asked.map(entry => ensure(entry, true)));
    return true;
  }
  if (question === 'SCHAFKOPF_SAVE') await prepare();
  return question === 'SCHAFKOPF_TAKE_OVER' ? takeOver(asking) : saved();
}
self.addEventListener('message', event => {
  const question = event.data?.type, port = event.ports[0];
  if (event.origin !== scope.origin || !port || !QUESTIONS.includes(question)) return;
  event.waitUntil(answer(question, event.source, event.data.files).then(value => port.postMessage({ value }), error => port.postMessage({ error: error.message, storage: Boolean(error.storage) })));
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (!['GET', 'HEAD'].includes(request.method) || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const entry = entries.get(url.pathname === scope.pathname ? new URL('index.html', scope).pathname : url.pathname);
  if (!entry) return; // Unknown addresses never receive HTML disguised as something else.
  event.respondWith(ensure(entry, false).then(response => (request.method === 'HEAD' ? new Response(null, { headers: response.headers }) : response))
    // A page whose stored copy is lost once a newer version is published is
    // that version's, whose files are all at the server.
    .catch(error => { if (request.mode !== 'navigate') throw error; return fetch(request); })
    .catch(() => new Response(null, { status: 503 })));
});
