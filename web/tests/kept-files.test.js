import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { keptFiles } from '../src/lib/kept-files.js';
import { cacheStorage } from './fixtures/cache-storage.js';
import { clockFor, settled } from './fixtures/clock.js';

const base = 'https://test.invalid/schafkopf/', CACHE = 'schafkopf-network-v1:/schafkopf/';
const bytesOf = text => new TextEncoder().encode(text);
const fileOf = (url, text) => ({ url, bytes: bytesOf(text).length, sha256: createHash('sha256').update(text).digest('hex') });
const RUNTIME = 'the runtime', NETWORK = 'the network, which is longer';
const files = [fileOf('network/runtime.wasm', RUNTIME), fileOf('network/network.bin', NETWORK)];
const keyOf = file => new URL(`__network__/${file.sha256}`, base).href;
const text = bytes => new TextDecoder().decode(bytes);

/** A browser with this room for what it keeps, and a server with these files, each sent in pieces of five bytes. It counts what it is asked for. */
function browser(t, { room, has = { 'network/runtime.wasm': RUNTIME, 'network/network.bin': NETWORK }, keeps = true } = {}) {
  const count = {}, caches = cacheStorage({ room });
  if (keeps) globalThis.caches = caches;
  t.after(() => { delete globalThis.caches; });
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    const name = String(url).slice(base.length);
    count[name] = (count[name] ?? 0) + 1;
    if (!(name in has)) return new Response(null, { status: 404 });
    if (has[name] === null) return new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason)); });
    const body = bytesOf(has[name]), pieces = Array.from({ length: Math.ceil(body.length / 5) }, (_, at) => body.slice(5 * at, 5 * at + 5));
    return new Response(new ReadableStream({ pull(stream) { if (pieces.length) stream.enqueue(pieces.shift()); else stream.close(); } }));
  });
  return { count, caches, has };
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

test('what an earlier version kept goes once the new files are there', async t => {
  const { count, caches, has } = browser(t);
  await keptFiles(files, base, () => {});
  has['network/better.bin'] = 'a better network';
  const newer = [files[0], fileOf('network/better.bin', 'a better network')];
  await keptFiles(newer, base, () => {});
  assert.deepEqual(caches.held(CACHE).toSorted(), newer.map(keyOf).toSorted());
  assert.equal(count['network/runtime.wasm'], 1);
});

test('a file that is not the one named is refused and not kept, and what came before it stays', async t => {
  for (const wrong of ['the network, which is another', 'the network, which is longer?', 'the network']) {
    const { count, caches } = browser(t, { has: { 'network/runtime.wasm': RUNTIME, 'network/network.bin': wrong } });
    await assert.rejects(keptFiles(files, base, () => {}), /network\/network\.bin was not loaded/);
    assert.deepEqual(caches.held(CACHE), [keyOf(files[0])]);
    assert.equal(count['network/runtime.wasm'], 1);
  }
});

test('a kept file that has changed on the device is fetched again', async t => {
  const { count } = browser(t);
  await keptFiles(files, base, () => {});
  await (await caches.open(CACHE)).put(keyOf(files[1]), new Response('spoilt on the device, as long'));
  assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
  assert.deepEqual(count, { 'network/runtime.wasm': 1, 'network/network.bin': 2 });
});

test('a browser that keeps nothing, or has no room for it, still gets the files', async t => {
  for (const options of [{ keeps: false }, { room: 20 }]) {
    const { caches } = browser(t, options);
    assert.deepEqual((await keptFiles(files, base, () => {})).map(text), [RUNTIME, NETWORK]);
    if (options.room) assert.deepEqual(caches.held(CACHE), [keyOf(files[0])]);
    delete globalThis.caches;
  }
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
