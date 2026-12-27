/** Large files that not every player needs: the network and its runtime. They are fetched once, checked by their SHA-256, and kept in a cache of their
 * own, from which they come without a connection too. The service worker stores the rest of the game, and leaves these alone. */
import { deadline } from './awake.js';

/** @typedef {{ url: string, bytes: number, sha256: string }} KeptFile */

// The projects of GitHub Pages share an origin, and so their caches.
/** @param {string} base */
const cacheOf = base => `schafkopf-network-v1:${new URL(base).pathname}`;
/** @param {KeptFile} file @param {string} base */
const keyOf = (file, base) => new URL(`__network__/${file.sha256}`, base).href;
/** A download that is silent for so long has stalled. */
const SILENCE = 60000;

/** The contents of these files, in their order. `onProgress` hears which part of all their bytes is there.
 * @param {KeptFile[]} files @param {string} base the folder of the page @param {(part: number) => void} onProgress @returns {Promise<Uint8Array[]>} */
export async function keptFiles(files, base, onProgress) {
  const load = () => loadAll(files, base, onProgress);
  // Another window of the game may be loading the same files: it goes first, and this one finds them kept.
  return globalThis.navigator?.locks ? navigator.locks.request(cacheOf(base), load) : load();
}

/** @param {KeptFile[]} files @param {string} base @param {(part: number) => void} onProgress */
async function loadAll(files, base, onProgress) {
  const cache = await open(base), keys = files.map(file => keyOf(file, base)), all = files.reduce((sum, { bytes }) => sum + bytes, 0);
  const contents = [];
  let there = 0;
  /** @param {number} bytes */
  const arrived = bytes => onProgress((there += bytes) / all);
  for (const [index, file] of files.entries()) {
    let bytes = await kept(cache, keys[index], file);
    if (bytes) arrived(bytes.length);
    else {
      bytes = await fetched(file, base, arrived);
      // Where the browser refuses the room for it, it is fetched again the next time.
      await cache?.put(keys[index], new Response(bytes)).catch(() => {});
    }
    contents.push(bytes);
  }
  await forgetOthers(cache, keys);
  return contents;
}

/** @param {string} base @returns {Promise<Cache | null>} null where the browser keeps nothing, as in a private window or over http */
async function open(base) {
  try {
    return await caches.open(cacheOf(base));
  } catch {
    return null;
  }
}

/** @param {Cache | null} cache @param {string} key @param {KeptFile} file */
async function kept(cache, key, file) {
  const response = await cache?.match(key).catch(() => undefined);
  if (!response) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  return await isWhole(bytes, file) ? bytes : null;
}

/** What an earlier version of the page has kept goes.
 * @param {Cache | null} cache @param {string[]} keys */
async function forgetOthers(cache, keys) {
  const requests = await cache?.keys().catch(() => []) ?? [];
  for (const request of requests) if (!keys.includes(request.url)) await cache?.delete(request).catch(() => {});
}

/** @param {KeptFile} file @param {string} base @param {(bytes: number) => void} arrived */
async function fetched(file, base, arrived) {
  const abort = new AbortController();
  let silence = deadline(SILENCE, () => abort.abort());
  try {
    // The cards and the engine come first, if they are on their way at the same time.
    const response = await fetch(new URL(file.url, base), { signal: abort.signal, priority: 'low' });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(file.bytes), reader = response.body.getReader();
    let at = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      if (at + part.value.length > bytes.length) throw new Error('it is too long');
      bytes.set(part.value, at);
      at += part.value.length;
      arrived(part.value.length);
      clearInterval(silence);
      silence = deadline(SILENCE, () => abort.abort());
    }
    if (at < bytes.length || !await isWhole(bytes, file)) throw new Error('it is incomplete, or another file');
    return bytes;
  } catch (error) {
    throw new Error(`${file.url} was not loaded: ${error instanceof Error ? error.message : error}`, { cause: error });
  } finally {
    clearInterval(silence);
    abort.abort();
  }
}

/** Whether these are the bytes of the file. Over http, as while the page is worked on, the browser cannot compute the SHA-256.
 * @param {Uint8Array} bytes @param {KeptFile} file */
async function isWhole(bytes, file) {
  if (bytes.length !== file.bytes) return false;
  if (!globalThis.crypto?.subtle) return true;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') === file.sha256;
}
