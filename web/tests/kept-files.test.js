import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { areKept, keptFiles, noteUsed } from '../src/lib/kept-files.js';
import { cacheStorage } from './fixtures/cache-storage.js';
import { clockFor, settled } from './fixtures/clock.js';

const base = 'https://test.invalid/schafkopf/', CACHE = 'schafkopf-network-v1:/schafkopf/';
const bytesOf = text => (typeof text === 'string' ? new TextEncoder().encode(text) : text);
const fileOf = (url, text) => ({ url, bytes: bytesOf(text).length, sha256: createHash('sha256').update(text).digest('hex') });
const RUNTIME = 'the runtime', NETWORK = 'the network, which is longer';
const files = [fileOf('network/runtime.wasm', RUNTIME), fileOf('network/network.bin', NETWORK)];
const keyOf = file => new URL(`__network__/${file.sha256}`, base).href;
const text = bytes => new TextDecoder().decode(bytes);

/** A browser with this room for what it keeps, and a server with these files, each sent in pieces of five bytes. It counts what it is asked for, and
 * `froms` notes from which byte on. `parts` is what it makes of a request for a part: it sends it, like the site's own; it knows none and sends the whole;
 * or it sends a part of the compressed file, or has none so far back. The connection breaks once after each number of bytes in `cuts`. */
function browser(t, { room, has = { 'network/runtime.wasm': RUNTIME, 'network/network.bin': NETWORK }, keeps = true, parts = 'sent', cuts = [], size = 5 } = {}) {
  const count = {}, froms = [], caches = cacheStorage({ room });
  if (keeps) globalThis.caches = caches;
  t.after(() => { delete globalThis.caches; });
  t.mock.method(globalThis, 'fetch', async (url, { signal, headers = {}, cache = 'default' }) => {
    // What the browser's own cache makes of a part of a broken, compressed download is nothing to rely on.
    assert.equal(cache, headers.Range ? 'no-store' : 'default');
    const name = String(url).slice(base.length), asked = headers.Range ? Number(/^bytes=(\d+)-$/.exec(headers.Range)[1]) : 0;
    count[name] = (count[name] ?? 0) + 1;
    froms.push(asked);
    if (!(name in has)) return new Response(null, { status: 404 });
    if (has[name] === null) return new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });
    const all = bytesOf(has[name]), from = parts === 'unknown' ? 0 : asked, { length } = parts === 'compressed' && asked ? all.slice(3) : all;
    if (asked && parts === 'beyond') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${length}` } });
    const body = all.subarray(from), cut = cuts.shift() ?? Infinity;
    let at = 0;
    const stream = new ReadableStream({ pull(stream) {
      if (at >= cut) stream.error(new TypeError('network error'));
      else if (at >= body.length) stream.close();
      else stream.enqueue(body.slice(at, at += size));
    } }, { highWaterMark: 0 });
    return new Response(stream, from ? { status: 206, headers: { 'Content-Range': `bytes ${from}-${length - 1}/${length}` } } : {});
  });
  return { count, froms, caches, has };
}

test('each file is fetched once and kept by its content, and the progress runs over all of them', async t => {
  const { count, caches } = browser(t), parts = [];
  const first = await keptFiles(files, base, part => parts.push(part));
  assert.deepEqual(first.map(text), [RUNTIME, NETWORK]);
  assert.ok(parts.length > 6 && parts.every((part, at) => !at || part > parts[at - 1]));
  assert.equal(parts.at(-1), 1);
  assert.deepEqual(caches.held(CACHE), files.map(keyOf));
  const again = [];
  assert.deepEqual((await keptFiles(files, base, part => again.push(part))).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual([again.at(-1), count], [1, { 'network/runtime.wasm': 1, 'network/network.bin': 1 }]);
});

test('what another version keeps stays, since that one may be waiting, and goes only where no service worker sees to it', async t => {
  const { count, caches, has } = browser(t);
  await keptFiles(files, base, () => {});
  has['network/better.bin'] = 'a better network';
  const newer = [files[0], fileOf('network/better.bin', 'a better network')];
  await keptFiles(newer, base, () => {});
  assert.deepEqual(caches.held(CACHE), [...files, newer[1]].map(keyOf));
  await keptFiles(files, base, () => {});
  assert.deepEqual(count, { 'network/runtime.wasm': 1, 'network/network.bin': 1, 'network/better.bin': 1 });
  // The other network of this version is no earlier one's.
  const other = fileOf('network/large.bin', 'a large network');
  has[other.url] = 'a large network';
  await keptFiles([files[0], other], base, () => {});
  await keptFiles(newer, base, () => {}, [...newer, other]);
  assert.deepEqual(caches.held(CACHE), [...newer, other].map(keyOf));
});

test('which networks are used here is noted beside the files, at an address of its own', async t => {
  const { caches } = browser(t), note = `${base}__network__/played`, noted = async () => (await (await caches.open(CACHE)).match(note))?.text();
  await keptFiles(files, base, () => {});
  // The ones that are needed, and of these the ones that are there.
  for (const [needed, there, wanted] of [
    [['network'], ['network'], 'network'], [['network', 'large'], ['network'], 'network'], [['network', 'large'], ['network', 'large'], 'network large'],
    // At the next start neither is there yet, and what was noted before still holds; but not for one that nobody needs any more.
    [['network', 'large'], [], 'network large'], [['large'], [], 'large'], [['network', 'large'], [], 'large'], [['network', 'large'], ['network'], 'network large'], [['network'], [], 'network'],
    // Of one that is chosen and has not come yet nothing was noted: until then the small one is brought along, as ever.
    [['large'], [], 'network'],
    // Whoever has chosen neither is sent neither, and that is noted as well, or it would be as on a device of the first versions. Then it begins anew.
    [[], [], ''], [['network'], [], 'network'], [[], ['large'], ''], [['large'], ['large'], 'large'],
  ]) {
    await noteUsed(needed, there, base);
    assert.equal(await noted(), wanted, JSON.stringify([needed, there]));
  }
  // The version before this one knew one at a time.
  for (const [before, wanted] of [['large', 'large'], ['network', 'network']]) {
    await (await caches.open(CACHE)).put(note, new Response(before));
    await noteUsed(['network', 'large'], [], base);
    assert.equal(await noted(), wanted);
  }
  assert.deepEqual(caches.held(CACHE), [...files.map(keyOf), note]);
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  // Where the browser has no room for it, or keeps nothing at all, there is none, and nothing breaks.
  const full = browser(t, { room: 3 });
  await noteUsed(['large'], ['large'], base);
  assert.deepEqual(full.caches.held(CACHE), []);
  delete globalThis.caches;
  await noteUsed(['large'], ['large'], base);
});

test('a connection that breaks costs what has come no second time: only the rest is asked for, and the progress goes on from there', async t => {
  const { count, froms, caches } = browser(t, { cuts: [Infinity, 10, 5] }), parts = [], network = keyOf(files[1]);
  for (const kept of [[network], [network, `${network}/10`]]) {
    await assert.rejects(keptFiles(files, base, () => {}), /network\/network\.bin was not loaded: network error/);
    assert.deepEqual(caches.held(CACHE), [keyOf(files[0]), ...kept]);
  }
  assert.deepEqual((await keptFiles(files, base, part => parts.push(part))).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual([froms, count], [[0, 0, 10, 15], { 'network/runtime.wasm': 1, 'network/network.bin': 3 }]);
  assert.deepEqual([parts[1], parts.at(-1)], [(files[0].bytes + 15) / (files[0].bytes + files[1].bytes), 1]);
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  assert.equal(count['network/network.bin'], 3, 'and is kept in its pieces');
});

test('whether files are on the device is told without fetching anything: all of each, in however many pieces', async t => {
  const { count, caches, froms } = browser(t, { cuts: [Infinity, 10] });
  assert.deepEqual([await areKept(files, base), froms, caches.held(CACHE)], [false, [], []]);
  await assert.rejects(keptFiles(files, base, () => {}));
  assert.deepEqual([await areKept([files[0]], base), await areKept(files, base)], [true, false], 'the second has only begun');
  await keptFiles(files, base, () => {});
  const before = { ...count };
  assert.deepEqual([await areKept(files, base), count], [true, before]);
  // Nor is one of which the last bit is missing, or a piece is empty.
  const cache = await caches.open(CACHE), key = keyOf(files[0]);
  for (const length of [files[0].bytes - 1, 0]) {
    for (const { url } of await cache.keys()) if (url.startsWith(key)) await cache.delete(url);
    await cache.put(key, new Response(new Uint8Array(length)));
    assert.equal(await areKept([files[0]], base), false, `${length} bytes of ${files[0].bytes}`);
  }
  await keptFiles(files, base, () => {});
  // Another version of a file is not there because the last one is.
  assert.equal(await areKept([files[0], { ...files[1], sha256: '0'.repeat(64) }], base), false);
  // Where the browser keeps nothing all of it comes every time.
  delete globalThis.caches;
  assert.equal(await areKept(files, base), false);
});

test('a large file is kept piece by piece while it comes, so that a page that is closed loses little of it', async t => {
  const large = Uint8Array.from({ length: 2.5 * 2 ** 20 }, (_, at) => at * at % 251), file = fileOf('network/large.bin', large), key = keyOf(file);
  const { caches, froms } = browser(t, { has: { 'network/large.bin': large }, size: 2 ** 16 });
  let held = [];
  await keptFiles([file], base, part => { if (part < .95) held = caches.held(CACHE); });
  assert.deepEqual(held, [key, `${key}/${2 ** 20}`], 'before the end');
  assert.deepEqual(caches.held(CACHE), [key, `${key}/${2 ** 20}`, `${key}/${2 ** 21}`]);
  const [again] = await keptFiles([file], base, () => {});
  assert.deepEqual([Buffer.compare(again, large), froms], [0, [0]]);
});

test('a server that does not send the part that is asked for sends the whole, at once', async t => {
  for (const [parts, asked] of [['unknown', [0, 0, 15]], ['compressed', [0, 0, 15, 0]], ['beyond', [0, 0, 15, 0]]]) {
    const { froms, caches } = browser(t, { parts, cuts: [Infinity, 10] });
    await assert.rejects(keptFiles(files, base, () => {}));
    await (await caches.open(CACHE)).put(`${keyOf(files[1])}/10`, new Response(NETWORK.slice(10, 15)));
    assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK], parts);
    assert.deepEqual([froms, caches.held(CACHE)], [asked, files.map(keyOf)], parts);
  }
});

test('a beginning that has changed on the device is noticed at the end, and then all of it is fetched', async t => {
  const { froms } = browser(t, { cuts: [Infinity, 10] });
  await assert.rejects(keptFiles(files, base, () => {}));
  await (await caches.open(CACHE)).put(keyOf(files[1]), new Response('spoilt!!!!'));
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual(froms, [0, 0, 10, 0]);
});

test('a file that is not the one named is refused and not kept, and what came before it stays', async t => {
  for (const wrong of ['the network, which is another', 'the network, which is longer?', 'the network']) {
    const { count, caches } = browser(t, { has: { 'network/runtime.wasm': RUNTIME, 'network/network.bin': wrong } });
    await assert.rejects(keptFiles(files, base, () => {}), /network\/network\.bin was not loaded/);
    assert.deepEqual(caches.held(CACHE), [keyOf(files[0])]);
    assert.equal(count['network/runtime.wasm'], 1);
  }
});

test('over http, where a browser computes no SHA-256, a file has to have the right length at least', async t => {
  const { crypto } = globalThis;
  Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
  t.after(() => { Object.defineProperty(globalThis, 'crypto', { value: crypto, configurable: true }); });
  browser(t, { has: { 'network/runtime.wasm': RUNTIME, 'network/network.bin': NETWORK.slice(1) } });
  await assert.rejects(keptFiles(files, base, () => {}), /network\/network\.bin was not loaded: it is incomplete/);
  browser(t);
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
});

test('a kept file that has changed on the device is fetched again', async t => {
  const { count } = browser(t);
  await keptFiles(files, base, () => {});
  await (await caches.open(CACHE)).put(keyOf(files[1]), new Response('spoilt on the device, as long'));
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual(count, { 'network/runtime.wasm': 1, 'network/network.bin': 2 });
});

test('a kept file that cannot be read any more is fetched again and written over', async t => {
  const { count, caches } = browser(t), { open } = caches;
  await keptFiles(files, base, () => {});
  let isBroken = true;
  caches.open = async name => {
    const cache = await open(name);
    return { ...cache, match: async key => (isBroken && key === keyOf(files[1]) ? { arrayBuffer: () => Promise.reject(new DOMException('The file could not be read.', 'NotReadableError')) } : cache.match(key)) };
  };
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  isBroken = false;
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual(count, { 'network/runtime.wasm': 1, 'network/network.bin': 2 });
});

/** The locks of a browser: whoever asks for one that another has waits until it is free. `names` holds every name that was asked for. */
function locks(t) {
  const names = [], held = new Map(), locks = { request(name, load) {
    names.push(name);
    const mine = (held.get(name) ?? Promise.resolve()).then(load);
    held.set(name, mine.catch(() => {}));
    return mine;
  } };
  Object.defineProperty(globalThis.navigator, 'locks', { value: locks, configurable: true });
  t.after(() => { delete globalThis.navigator.locks; });
  return { names, locks };
}

test('two windows with the same network share one download, each file by itself', async t => {
  const { names } = locks(t), { count } = browser(t), all = await Promise.all([1, 2].map(() => keptFiles(files, base, () => {})));
  assert.deepEqual([all.map(some => some.map(text)), count], [[[RUNTIME, NETWORK], [RUNTIME, NETWORK]], { 'network/runtime.wasm': 1, 'network/network.bin': 1 }]);
  assert.deepEqual(new Set(names), new Set(files.map(keyOf)));
});

test('a network that comes slowly keeps no other one waiting that needs the same runtime', async t => {
  locks(t);
  const { count, has } = browser(t), large = fileOf('network/large.bin', 'the large one'), clock = clockFor(t);
  // Its server falls silent.
  has['network/large.bin'] = null;
  const slow = keptFiles([files[0], large], base, () => {}), quick = keptFiles(files, base, () => {});
  slow.catch(() => {});
  // If it had to wait for the other one, this would never come.
  assert.deepEqual([(await quick).map(text), count], [[RUNTIME, NETWORK], { 'network/runtime.wasm': 1, 'network/network.bin': 1, 'network/large.bin': 1 }]);
  clock.pass(61000);
  await assert.rejects(slow, /network\/large\.bin was not loaded/);
});

test('where the browser refuses the lock the files come all the same', async t => {
  const { names, locks: all } = locks(t), { count, has } = browser(t);
  // As Chrome does where the player lets the site keep nothing.
  all.request = async name => { names.push(name); throw new DOMException('Access to the Locks API is denied in this context.', 'SecurityError'); };
  delete globalThis.caches;
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual([names, count], [files.map(keyOf), { 'network/runtime.wasm': 1, 'network/network.bin': 1 }]);
  // What fails under the lock is not done a second time without it.
  all.request = (_, load) => load();
  delete has['network/runtime.wasm'];
  await assert.rejects(keptFiles(files, base, () => {}), /HTTP 404/);
  assert.equal(count['network/runtime.wasm'], 2);
});

test('a browser that keeps nothing, or has no room for it, still gets the files', async t => {
  for (const options of [{ keeps: false }, { room: 20 }]) {
    const { caches } = browser(t, options);
    assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
    if (options.room) assert.deepEqual(caches.held(CACHE), [keyOf(files[0])]);
    delete globalThis.caches;
  }
});

test('where only a part of a file has room, so much is let go of that another version of the game fits, and the next start goes on from what stays', async t => {
  const MIB = 2 ** 20, large = new Uint8Array(12.5 * MIB).map((_, at) => at * at % 251), file = fileOf('network/large.bin', large), key = keyOf(file);
  const { caches, froms } = browser(t, { has: { 'network/large.bin': large }, size: MIB / 4, room: 10.5 * MIB });
  for (const from of [0, 2 * MIB]) {
    const [whole] = await keptFiles([file], base, () => {});
    assert.deepEqual([Buffer.compare(whole, large), froms.splice(0)], [0, [from]]);
    assert.deepEqual(caches.held(CACHE), [key, `${key}/${MIB}`]);
  }
  const game = await caches.open('schafkopf-offline-v1:/schafkopf/');
  await game.put(`${base}game`, new Response(large.subarray(0, 5 * MIB)));
});

test('a server without the file, and one that falls silent for a minute, are given up', async t => {
  browser(t, { has: {} });
  await assert.rejects(keptFiles(files, base, () => {}), /network\/runtime\.wasm was not loaded: HTTP 404/);
  browser(t, { has: { 'network/runtime.wasm': null } });
  const clock = clockFor(t), given = keptFiles(files, base, () => {});
  let end = null;
  given.catch(error => { end = error; });
  await settled();
  clock.pass(59000);
  await settled();
  assert.equal(end, null);
  clock.pass(2000);
  await settled();
  await assert.rejects(given, /network\/runtime\.wasm was not loaded/);
});
