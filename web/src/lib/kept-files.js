/** Large files that not every player needs: the networks and their runtime. They are fetched once, checked by their SHA-256, and kept in a cache of their
 * own, from which they come without a connection too. A file is kept piece by piece as it comes, so that a connection that breaks costs what has come no
 * second time. The service worker stores the rest of the game. These it brings only with a new version, where there are some already, and of the networks
 * only the one that was played with last; and it lets the old ones go once that version takes over (offline/service-worker.js). */
import { deadline } from './awake.js';

/** @typedef {{ url: string, bytes: number, travels?: number, sha256: string }} KeptFile `travels` are the bytes that the server sends for it, compressed. */

// The projects of GitHub Pages share an origin, and so their caches.
/** @param {string} base */
const cacheOf = base => `schafkopf-network-v1:${new URL(base).pathname}`;
/** Where a file is kept: its first piece here, which may be all of it, and every other one with the byte at which it begins behind that address. The service
 * worker keeps what it brings in the same way.
 * @param {KeptFile} file @param {string} base */
const keyOf = (file, base) => new URL(`__network__/${file.sha256}`, base).href;
/** @param {string} key @param {number} from */
const pieceOf = (key, from) => (from ? `${key}/${from}` : key);
/** A piece is kept as soon as it is so large. */
const PIECE = 2 ** 20;
/** Where the browser has no room for a whole file, it keeps so much less of it that another version of the game fits as well, which needs five megabytes. */
const ROOM = 8 * PIECE;
/** A download that is silent for so long has stalled. */
const SILENCE = 60000;

/** The contents of these files, in their order. `onProgress` hears which part of all their bytes is there. `current` are all files of this version, where no
 * service worker lets go of what an earlier one has kept, so that it has to be done here. `toCome` hears once, before anything is fetched, how many bytes
 * have to come over the line.
 * @param {KeptFile[]} files @param {string} base the folder of the page @param {(part: number) => void} onProgress @param {KeptFile[] | null} current
 * @param {(bytes: number) => void} toCome @returns {Promise<Uint8Array[]>} */
export async function keptFiles(files, base, onProgress, current = null, toCome = () => {}) {
  let hasBegun = false;
  const load = () => { hasBegun = true; return loadAll(files, base, onProgress, current, toCome); };
  try {
    // Another window of the game may be loading the same files: it goes first, and this one finds them kept.
    if (globalThis.navigator?.locks) return await navigator.locks.request(cacheOf(base), load);
  } catch (error) {
    // A browser that may store nothing for the page refuses the lock as well. The files come all the same.
    if (hasBegun) throw error;
  }
  return load();
}

/** How many megabytes of these files still have to come over the line, 0 where all of them are on the device. Nothing is fetched for that.
 * @param {KeptFile[]} files @param {string} base */
export async function stillToCome(files, base) {
  const cache = await open(base);
  let bytes = 0;
  for (const file of files) bytes += left(file, await restored(cache, keyOf(file, base), new Uint8Array(file.bytes)));
  return Math.ceil(bytes / 1e6);
}

/** Notes beside the files which network has played here last, by its name in network/files.js. The service worker reads it.
 * @param {string} name @param {string} base */
export async function notePlayed(name, base) {
  const cache = await open(base);
  await cache?.put(new URL('__network__/played', base).href, new Response(name)).catch(() => {});
}

/** @param {KeptFile[]} files @param {string} base @param {(part: number) => void} onProgress @param {KeptFile[] | null} current @param {(bytes: number) => void} toCome */
async function loadAll(files, base, onProgress, current, toCome) {
  const cache = await open(base), keys = files.map(file => keyOf(file, base)), all = files.reduce((sum, { bytes }) => sum + bytes, 0);
  const contents = files.map(({ bytes }) => new Uint8Array(bytes)), kept = [];
  for (const [index, bytes] of contents.entries()) kept.push(await restored(cache, keys[index], bytes));
  toCome(files.reduce((sum, file, index) => sum + left(file, kept[index]), 0));
  let before = 0;
  for (const [index, file] of files.entries()) {
    await complete(contents[index], kept[index], file, base, cache, keys[index], at => onProgress((before + at) / all));
    before += file.bytes;
  }
  if (current) await forget(cache, url => !current.some(file => url.startsWith(keyOf(file, base))));
  return contents;
}

/** How many bytes the server sends for a file of which so many are kept. @param {KeptFile} file @param {number} kept */
const left = ({ bytes, travels = bytes }, kept) => travels * (1 - kept / bytes);

/** @param {string} base @returns {Promise<Cache | null>} null where the browser keeps nothing, as in a private window or over http */
async function open(base) {
  try {
    return await caches.open(cacheOf(base));
  } catch {
    return null;
  }
}

/** Lets go of what is kept under these addresses.
 * @param {Cache | null} cache @param {(url: string) => boolean} isMeant */
async function forget(cache, isMeant) {
  const requests = await cache?.keys().catch(() => []) ?? [];
  for (const request of requests) if (isMeant(request.url)) await cache?.delete(request).catch(() => {});
}

/** A file of which so many bytes were kept: the rest comes from the server. `arrived` hears how many of its bytes are there.
 * @param {Uint8Array} bytes @param {number} kept @param {KeptFile} file @param {string} base @param {Cache | null} cache @param {string} key @param {(bytes: number) => void} arrived */
async function complete(bytes, kept, file, base, cache, key, arrived) {
  const url = new URL(file.url, base);
  try {
    for (let from = kept; ; from = 0) {
      if (from) arrived(from);
      if (await fetched(url, cache, key, bytes, from, arrived) && await isRight(bytes, file)) return;
      await forget(cache, address => address.startsWith(key));
      // Spoilt on the device it is fetched once more, all of it. Otherwise the server has another file.
      if (!from) throw new Error('it is incomplete, or another file');
    }
  } catch (error) {
    throw new Error(`${file.url} was not loaded: ${error instanceof Error ? error.message : error}`, { cause: error });
  }
}

/** Puts together what is kept of a file, and says how many bytes that are.
 * @param {Cache | null} cache @param {string} key @param {Uint8Array} bytes */
async function restored(cache, key, bytes) {
  let from = 0;
  while (from < bytes.length) {
    // A piece that cannot be read is as good as none: it is fetched again and written over.
    const piece = await cache?.match(pieceOf(key, from)).then(response => response?.arrayBuffer()).catch(() => undefined);
    if (!piece?.byteLength || from + piece.byteLength > bytes.length) break;
    bytes.set(new Uint8Array(piece), from);
    from += piece.byteLength;
  }
  return from;
}

/** Fetches a file from this byte on and keeps what comes, also if the rest does not. False if the server sends too much or too little.
 * @param {URL} url @param {Cache | null} cache @param {string} key @param {Uint8Array} bytes @param {number} from @param {(bytes: number) => void} arrived */
async function fetched(url, cache, key, bytes, from, arrived) {
  if (from === bytes.length) return true;
  const abort = new AbortController();
  let silence = deadline(SILENCE, () => abort.abort()), at = from, kept = from, hasRoom = true;
  const keep = async () => {
    const [start, piece] = [kept, bytes.slice(kept, at)];
    kept = at;
    if (!piece.length || !hasRoom) return;
    // Where the browser refuses the room for it, the last of the file goes too, and is fetched again the next time.
    await cache?.put(pieceOf(key, start), new Response(piece)).catch(() => {
      hasRoom = false;
      return forget(cache, address => address.startsWith(key) && Number(address.slice(key.length + 1)) >= start - ROOM);
    });
  };
  try {
    // The cards and the engine come first, if they are on their way at the same time.
    const ask = (/** @type {RequestInit} */ how = {}) => fetch(url, { signal: abort.signal, priority: 'low', ...how });
    let response = await ask(from ? { headers: { Range: `bytes=${from}-` }, cache: 'no-store' } : {});
    if (from && [200, 206, 416].includes(response.status) && response.headers.get('Content-Range') !== `bytes ${from}-${bytes.length - 1}/${bytes.length}`) {
      // The server knows no parts and sends the whole, or this is a part of something else, as of the compressed file. So it begins again.
      await forget(cache, address => address.startsWith(key));
      at = kept = 0;
      if (response.status !== 200) response = await ask();
    }
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const reader = response.body.getReader();
    try {
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        if (at + part.value.length > bytes.length) return false;
        bytes.set(part.value, at);
        at += part.value.length;
        arrived(at);
        clearInterval(silence);
        silence = deadline(SILENCE, () => abort.abort());
        if (at - kept >= PIECE) await keep();
      }
    } finally {
      await keep();
    }
    return at === bytes.length;
  } finally {
    clearInterval(silence);
    abort.abort();
  }
}

/** Whether these are the bytes of the file. Over http, as while the page is worked on, the browser cannot compute the SHA-256.
 * @param {Uint8Array} bytes @param {KeptFile} file */
async function isRight(bytes, file) {
  if (!globalThis.crypto?.subtle) return true;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') === file.sha256;
}
