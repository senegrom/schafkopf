/** The game on the device, for play without a connection: has the service
 * worker store it, says whether all of it is there and whether a new version
 * waits, and has that one take over at the player's word. */
import { deadline } from './awake.js';

const base = new URL('./', document.baseURI).href, script = new URL('sw.js', base).href;
const MINUTE = 60000;

let state = { saved: false, waits: false };
const listeners = new Set();
function update(change) {
  state = { ...state, ...change };
  for (const listener of listeners) listener(state);
}
export function watchOffline(listener) {
  listeners.add(listener);
  listener(state);
  return () => { listeners.delete(listener); };
}

/** Asks a service worker and waits for its answer. */
function ask(worker, type, ms = 3 * MINUTE, more = {}) {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const finish = settle => { clearInterval(timer); port1.close(); settle(); };
    const timer = deadline(ms, () => finish(() => reject(new Error('The service worker did not answer'))));
    port1.onmessage = ({ data }) => finish(() => (data.error ? reject(Object.assign(new Error(data.error), { storage: data.storage })) : resolve(data.value)));
    worker.postMessage({ type, ...more }, [port2]);
  });
}
/** The worker that serves this version, once its install is over, which takes
 * as long as the link needs. */
function activated(registration) {
  if (registration.active) return registration.active;
  const worker = registration.installing ?? registration.waiting;
  return new Promise((resolve, reject) => {
    const changed = () => {
      if (worker.state === 'activated') resolve(worker);
      else if (worker.state === 'redundant') reject(new Error('The game could not be stored'));
    };
    worker.addEventListener('statechange', changed);
    changed();
  });
}

let watched = null;
/** Says whether a new version waits, also one the browser was installing
 * before this page began to listen. */
function watchUpdates(registration) {
  if (watched === registration) return;
  watched = registration;
  const check = () => update({ waits: Boolean(registration.waiting) });
  const installing = () => registration.installing?.addEventListener('statechange', check);
  registration.addEventListener('updatefound', installing);
  installing();
  check();
}
let lookedAt = -Infinity;
/** Asks the site for a new version, every ten minutes at most: a page may stay
 * open for days, an installed app above all. */
async function lookForUpdate(registration) {
  if (!navigator.onLine || Date.now() - lookedAt < 10 * MINUTE) return;
  lookedAt = Date.now();
  await registration.update().catch(() => { lookedAt = -Infinity; });
}

/** What this player needs beyond the game itself. */
let also = [];

/** Stores what is missing of the game. The registration is the device's own: a
 * page that starts without a connection finds it all the same. One of another
 * scope is another app's at the same address. */
async function keep() {
  let registration = await navigator.serviceWorker.getRegistration(base);
  if (registration?.scope !== base) {
    update({ saved: false });
    registration = await navigator.serviceWorker.register(script, { scope: base, updateViaCache: 'none' });
  }
  const worker = await activated(registration);
  watchUpdates(registration);
  update({ saved: await ask(worker, 'SCHAFKOPF_SAVED') });
  if (!state.saved) update({ saved: await ask(worker, 'SCHAFKOPF_SAVE') });
  // Last, as these files may not come, and the worker of an earlier version does not know the question: nobody waits for a new version because of that.
  await lookForUpdate(registration);
  if (also.length) await ask(worker, 'SCHAFKOPF_KEEP', 3 * MINUTE, { files: also });
}

// A download that failed is tried again by itself after five seconds, then
// after twice as long each time, up to five minutes. Every attempt keeps the
// files it finished. Storage that refused the game would only have it
// downloaded for nothing: that is tried again when the player comes back.
const FIRST_WAIT = 5000, LONGEST_WAIT = 5 * MINUTE;
let wait = FIRST_WAIT, retry = null, refused = false, asked = false, running = false;
async function look() {
  clearTimeout(retry);
  refused = false;
  asked = true;
  if (running) return;
  running = true;
  // Asked while it was looking, it looks once more: what it saw may be past.
  while (asked) {
    asked = false;
    try {
      await keep();
      wait = FIRST_WAIT;
    } catch (error) {
      if (error.storage || refused || asked) continue;
      retry = setTimeout(() => { if (navigator.onLine) look(); }, wait);
      wait = Math.min(2 * wait, LONGEST_WAIT);
    }
  }
  running = false;
}

/** Has these files stored too, by their addresses, which only some players need: the pictures of the cards that are chosen. */
export function keepAlso(files) {
  if (files.join() === also.join()) return;
  also = files;
  if (started) look();
}

let started = false;
/** Stores the game now, and looks again whenever the player or the connection
 * comes back. To be called once the page has loaded all it needs, which the
 * service worker then takes from the browser's cache; or has failed to, as a
 * newer version may mend that. */
export function startOffline() {
  if (started || import.meta.env.DEV || !navigator.serviceWorker || !globalThis.caches || !isSecureContext) return;
  started = true;
  // An install says why it failed, before or after the page sees it end.
  navigator.serviceWorker.addEventListener('message', ({ data, source }) => {
    if (data?.type !== 'SCHAFKOPF_INSTALL_FAILED' || !data.storage || source?.scriptURL !== script) return;
    refused = true;
    clearTimeout(retry);
  });
  addEventListener('online', look);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); });
  look();
}

/** Has the version that waits take over and runs `loadAgain` once it has, or at
 * once where none waits. False where another window of the game is open, which
 * would lose its files. */
export async function takeUpdate(loadAgain) {
  const next = (await navigator.serviceWorker?.getRegistration(base).catch(() => null))?.waiting;
  if (!next) { loadAgain(); return true; }
  const changed = () => { if (next.state === 'activated') loadAgain(); };
  next.addEventListener('statechange', changed);
  try {
    if (await ask(next, 'SCHAFKOPF_TAKE_OVER', MINUTE / 4)) return true;
    next.removeEventListener('statechange', changed);
  } catch { /* No answer. Should it take over after all, the page still loads again. */ }
  return false;
}
