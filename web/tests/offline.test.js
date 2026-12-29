import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { createHash, webcrypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import vm from 'node:vm';
import { buildOffline } from '../scripts/offline-build.mjs';
import { keptFiles } from '../src/lib/kept-files.js';
import { cacheStorage } from './fixtures/cache-storage.js';

// The service worker as the build writes it, run in Node with a browser's
// names stood in for.
const template = await readFile(new URL('../src/offline/service-worker.js', import.meta.url), 'utf8');
const sha = body => createHash('sha256').update(body).digest('hex');
const base = 'https://test.invalid/schafkopf/', CACHE = 'schafkopf-offline-v1:/schafkopf/';
const bodies = { 'index.html': '<html>Game</html>', 'app.js': 'game', 'engine.wasm': 'the rules of the game' };
const inventory = files => Object.entries(files).map(([url, body]) => ({ url, hash: sha(body), bytes: Buffer.byteLength(body) }));
const address = body => `${base}__offline_content__/${sha(body)}`;
/** What a page that has networks keeps by itself, and its note of those that it uses. */
const RUNTIME = 'the runtime', A_NETWORK = 'a network', A_LARGE_ONE = 'a large network', NETWORK_CACHE = 'schafkopf-network-v1:/schafkopf/', NOTE = `${base}__network__/played`;
const networkOf = (body, large = A_LARGE_ONE, runtime = RUNTIME) => ({ 'network/runtime.wasm': runtime, [`network/network-${sha(body).slice(0, 12)}.bin`]: body, [`network/large-${sha(large).slice(0, 12)}.bin`]: large });
const networkAddress = body => `${base}__network__/${sha(body)}`;
const named = entries => entries.map(entry => ({ name: /^network\/(\w+)/.exec(entry.url)[1], ...entry }));

/** Time that passes only when a test moves it, for every timer of the worker. */
function testClock() {
  let now = 0, last = 0;
  const timers = new Map();
  const setTimeout = (fn, ms = 0) => { timers.set(++last, { at: now + ms, fn }); return last; };
  return { setTimeout, clearTimeout: id => { timers.delete(id); }, now: () => now,
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const [id, due] = [...timers].filter(([, timer]) => timer.at <= end).sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
        if (!due) break;
        timers.delete(id); now = due.at; due.fn();
      }
      now = end;
    } };
}
/** Settles work while the clock moves on a second at a time, for as long as it
 * takes, and says how it settled. */
async function overTime(clock, work, seconds = 600) {
  let outcome;
  work.then(value => { outcome = { value }; }, error => { outcome = { error }; });
  for (let second = 0; second < seconds && !outcome; second++) {
    for (let turn = 0; turn < 10 && !outcome; turn++) await setImmediate();
    if (!outcome) clock.advance(1000);
  }
  assert.ok(outcome, `still running after ${seconds} s`);
  return outcome;
}
/** A body that arrives `size` bytes at a time, every `every` ms of the clock,
 * and fails, as a real one does, when its request is aborted. */
function trickle(body, clock, signal, every = 10000, size = 1) {
  const bytes = new TextEncoder().encode(body);
  let sent = 0;
  return new Response(new ReadableStream({
    start(controller) { signal.addEventListener('abort', () => { try { controller.error(signal.reason); } catch { /* Closed. */ } }); },
    pull(controller) {
      return new Promise(resolve => clock.setTimeout(() => {
        try {
          controller.enqueue(bytes.slice(sent, sent += size));
          if (sent >= bytes.length) controller.close();
        } catch { /* Aborted meanwhile. */ }
        resolve();
      }, every));
    },
  }));
}
/** SHA-256 worked out at once: WebCrypto's own settles on the thread pool, in
 * real time, while the test's clock moves on. */
const crypto = { getRandomValues: array => webcrypto.getRandomValues(array), subtle: { async digest(algorithm, bytes) {
  assert.equal(algorithm, 'SHA-256');
  const hash = createHash('sha256').update(bytes).digest();
  return hash.buffer.slice(hash.byteOffset, hash.byteOffset + hash.byteLength);
} } };

/** `browser` is what the browser's own cache holds, by name: a request for that
 * cache alone is answered from it, or fails as fetch does, and is none the
 * server sees (`counts`). */
function worker({ files = bodies, later = {}, played = networkOf(A_NETWORK), caches = cacheStorage(), network, clock, windows = [], browser = {}, installing = null } = {}) {
  const events = {}, counts = new Map(), told = [], state = { claimed: 0, skipped: 0 };
  const client = ({ id = 'page', url = base } = {}) => ({ id, url, postMessage: data => told.push([url, { ...data }]) });
  const self = { registration: { scope: base, installing, waiting: null }, addEventListener: (type, fn) => { events[type] = fn; },
    async skipWaiting() { state.skipped++; },
    clients: { async claim() { state.claimed++; }, async matchAll(options) {
      assert.deepEqual({ ...options }, { type: 'window', includeUncontrolled: true });
      return windows.map(client);
    } } };
  const all = { ...files, ...later, ...played }, lists = { OFFLINE_SITE: inventory(files), OFFLINE_LATER: inventory(later), OFFLINE_NETWORK: named(inventory(played)) };
  vm.runInNewContext(Object.entries(lists).reduce((text, [name, list]) => text.replace(`/* ${name} */ null`, JSON.stringify(list)), template), {
    self, URL, Request, Response, Map, Set, caches, crypto, AbortController, setTimeout: clock?.setTimeout ?? setTimeout, clearTimeout: clock?.clearTimeout ?? clearTimeout,
    fetch: async (url, init) => {
      const name = new URL(url.url ?? url).pathname.slice('/schafkopf/'.length);
      if (init?.cache === 'only-if-cached') {
        assert.equal(init.mode, 'same-origin', 'fetch refuses any other');
        if (!(name in browser)) throw new TypeError('Failed to fetch');
        return new Response(browser[name]);
      }
      counts.set(name, (counts.get(name) ?? 0) + 1);
      return network ? network(name, init) : new Response(all[name], { status: name in all ? 200 : 404 });
    },
  });
  const extended = async (type, event = {}) => { let work; events[type]({ ...event, waitUntil(p) { work = p; } }); await work; };
  const answered = request => { let response; events.fetch({ request, respondWith(p) { response = p; } }); return response; };
  return { caches, counts, events, told, state, windows,
    install: () => extended('install'),
    activate: () => extended('activate'),
    async message(type, source, files) {
      let reply;
      await extended('message', { origin: new URL(base).origin, source, data: { type, files }, ports: [{ postMessage(data) { reply = { ...data }; } }] });
      return reply;
    },
    get: (path, method = 'GET') => answered(new Request(new URL(path, base), { method })),
    /** The page itself loading: a Request that navigates only a browser can make. */
    navigate: path => answered({ method: 'GET', mode: 'navigate', url: new URL(path, base).href }),
  };
}
const saved = async w => (await w.message('SCHAFKOPF_SAVED')).value;

test('what only some need is stored once it is asked for, and stays: the game is whole without it, and a new version lets go of nothing that it still has', async () => {
  const later = { 'assets/whole-a.webp': 'the first cards', 'assets/whole-b.webp': 'other cards' }, w = worker({ later });
  await w.install();
  assert.deepEqual([w.counts.size, await saved(w)], [3, true]);
  assert.equal((await w.message('SCHAFKOPF_KEEP', undefined, [`${base}assets/whole-a.webp`, `${base}never-heard-of.webp`])).value, true);
  const cold = worker({ later, caches: w.caches, network() { throw new TypeError('Failed to fetch'); } });
  assert.equal(await (await cold.get('assets/whole-a.webp')).text(), later['assets/whole-a.webp']);
  assert.equal((await cold.get('assets/whole-b.webp')).status, 503);
  assert.match((await cold.message('SCHAFKOPF_KEEP', undefined, [`${base}assets/whole-b.webp`])).error, /whole-b/);
  // A page that only loads one has it stored too.
  await w.get('assets/whole-b.webp');
  const next = worker({ files: { ...bodies, 'app.js': 'a newer game' }, later: { 'assets/whole-a.webp': later['assets/whole-a.webp'] }, caches: w.caches });
  await next.install();
  await next.activate();
  assert.equal(next.counts.size, 1, 'only what is new');
  assert.equal(await (await worker({ later, caches: w.caches, network() { throw new TypeError('Failed to fetch'); } }).get('assets/whole-a.webp')).text(), later['assets/whole-a.webp']);
  const cache = await w.caches.open(CACHE);
  assert.equal(await cache.match(address(later['assets/whole-b.webp'])), undefined, 'it is on no list any more');
});

test('an install stores the whole site, and the page then starts without any network, whatever its address asks', async () => {
  const w = worker(); await w.install();
  assert.deepEqual(Object.fromEntries(w.counts), { 'index.html': 1, 'app.js': 1, 'engine.wasm': 1 });
  assert.equal(await saved(w), true);
  const cold = worker({ caches: w.caches, network() { throw new TypeError('Failed to fetch'); } });
  assert.equal(await saved(cold), true);
  for (const [path, body] of Object.entries(bodies)) assert.equal(await (await cold.get(path)).text(), body);
  for (const path of ['', '?from=home-screen']) assert.equal(await (await cold.navigate(path)).text(), bodies['index.html']);
  assert.equal((await cold.get('engine.wasm')).headers.get('Content-Type'), 'application/wasm', 'or the browser compiles it slowly');
  assert.equal(await (await cold.get('engine.wasm', 'HEAD')).text(), '');
  assert.equal(cold.counts.size, 0);
});

test('an install takes what the page has just loaded from the browser\'s own cache, and asks the server past it for the rest and for what is another version\'s', async () => {
  const w = worker({ browser: { 'app.js': bodies['app.js'], 'index.html': '<html>Older game</html>' },
    network(name, init) { assert.equal(init.cache, 'no-store'); return new Response(bodies[name]); } });
  await w.install();
  assert.deepEqual(Object.fromEntries(w.counts), { 'index.html': 1, 'engine.wasm': 1 });
  for (const [name, body] of Object.entries(bodies)) assert.equal(await (await w.get(name)).text(), body);
});

test('a file cut short, too long or another\'s is not stored, costs the attempt no other file, and the next attempt fetches it alone', async () => {
  for (const bad of ['', 'the rules', 'the rules of another!', `${bodies['engine.wasm']} and more`]) {
    let broken = true;
    const w = worker({ network: name => new Response(broken && name === 'engine.wasm' ? bad : bodies[name]) });
    await assert.rejects(w.install(), /engine\.wasm was not loaded/, bad);
    assert.equal(await saved(w), false);
    broken = false;
    await w.install();
    assert.equal(await saved(w), true);
    assert.deepEqual(Object.fromEntries(w.counts), { 'index.html': 1, 'app.js': 1, 'engine.wasm': 2 });
  }
});

test('a file that keeps arriving is stored however long it takes; one that stops for a minute ends', async () => {
  const clock = testClock(), slow = 'engine.wasm';
  const w = worker({ clock, network: (name, init) => (name === slow ? trickle(bodies[name], clock, init.signal) : new Response(bodies[name])) });
  assert.equal((await overTime(clock, w.install())).error, undefined);
  assert.ok(clock.now() >= 200000);
  assert.equal(await (await w.get(slow)).text(), bodies[slow]);
  const stalls = testClock();
  const stalled = worker({ clock: stalls, network: (name, init) => (name !== slow ? new Response(bodies[name]) : new Response(new ReadableStream({ start(controller) {
    controller.enqueue(new TextEncoder().encode('the '));
    init.signal.addEventListener('abort', () => controller.error(init.signal.reason));
  } }))) });
  assert.match((await overTime(stalls, stalled.install())).error?.message ?? '', /engine\.wasm was not loaded: silent for a minute/);
  assert.ok(stalls.now() >= 60000 && stalls.now() <= 62000, `ended at ${stalls.now()} ms`);
});

test('a page gets a file that is not stored yet from the network, once for all who ask, and it is stored then', async () => {
  const w = worker();
  const answers = await Promise.all([w.get('engine.wasm'), w.get('engine.wasm'), w.get('engine.wasm')]);
  for (const answer of answers) assert.equal(await answer.text(), bodies['engine.wasm']);
  assert.equal(w.counts.get('engine.wasm'), 1);
  assert.deepEqual(w.caches.held(CACHE), [address(bodies['engine.wasm'])]);
});

test('a new version fetches only what has changed, leaves the running one its files, and lets go of them once it takes over', async () => {
  const old = worker(); await old.install();
  const files = { ...bodies, 'app.js': 'new game' };
  const next = worker({ files, caches: old.caches }); await next.install();
  assert.deepEqual(Object.fromEntries(next.counts), { 'app.js': 1 });
  assert.equal(await (await old.get('app.js')).text(), bodies['app.js']);
  await next.activate();
  assert.deepEqual(next.caches.held(CACHE).sort(), Object.values(files).map(address).sort());
  assert.equal(next.state.claimed, 1);
  assert.equal(await saved(next), true);
});

test('a version that takes over while a newer one arrives lets go of nothing: the newer has counted its files', async () => {
  const old = worker(); await old.install();
  const next = worker({ files: { ...bodies, 'app.js': 'new game' }, caches: old.caches, installing: {} });
  await (await old.caches.open(NETWORK_CACHE)).put(networkAddress('the newest network'), new Response('the newest network'));
  await next.install(); await next.activate();
  assert.deepEqual([next.caches.held(CACHE).length, next.caches.held(NETWORK_CACHE)[0]], [4, networkAddress('the newest network')]);
});

/** The caches of a device with this version, on which somebody has played against its networks, each of which came in two pieces. Without a note it is one of
 * an earlier version, which had the small one alone. */
async function playedOn(note = null) {
  const old = worker(), cache = await old.caches.open(NETWORK_CACHE);
  await old.install();
  assert.deepEqual([...old.counts.keys()].filter(name => name.startsWith('network/')), [], 'whoever has not asked for it is spared it');
  const pieces = (note ? [A_NETWORK, A_LARGE_ONE] : [A_NETWORK]).flatMap(body => [[networkAddress(body), body.slice(0, 4)], [`${networkAddress(body)}/4`, body.slice(4)]]);
  for (const [key, piece] of [[networkAddress(RUNTIME), RUNTIME], ...pieces, ...(note ? [[NOTE, note]] : [])]) await cache.put(key, new Response(piece));
  return { old, held: () => old.caches.held(NETWORK_CACHE) };
}

test('a new version brings another network along where one is kept, for a first start without a connection, and lets the old one go once it takes over', async () => {
  const { old, held } = await playedOn(), before = held(), better = 'a better network';
  const next = worker({ files: { ...bodies, 'app.js': 'new game' }, played: networkOf(better), caches: old.caches });
  await next.install();
  assert.deepEqual(Object.fromEntries(next.counts), { 'app.js': 1, [Object.keys(networkOf(better))[1]]: 1 }, 'the runtime is the same');
  assert.deepEqual(held(), [...before, networkAddress(better)], 'the running version still has its own');
  assert.equal(await (await (await next.caches.open(NETWORK_CACHE)).match(networkAddress(better))).text(), better);
  await next.activate();
  assert.deepEqual(held(), [networkAddress(RUNTIME), networkAddress(better)]);
  // The same network again is not fetched, nor does it lose a piece.
  const again = await playedOn(), same = worker({ files: { ...bodies, 'app.js': 'new game' }, caches: again.old.caches });
  await same.install(); await same.activate();
  assert.deepEqual([Object.fromEntries(same.counts), again.held()], [{ 'app.js': 1 }, before]);
});

test('of the networks a new version brings those that this device uses, one or both, with their runtime, and says so to the next version', async () => {
  const newer = 'a newer runtime', better = networkOf('a better network', 'a better large one', newer), [runtime, small, large] = Object.keys(better);
  // One name alone is also what the version before two could be used at once has noted.
  for (const [note, urls] of [['network', [small]], ['large', [large]], ['network large', [small, large]]]) {
    const { old, held } = await playedOn(note), before = held(), next = worker({ files: { ...bodies, 'app.js': 'new game' }, played: better, caches: old.caches }), come = urls.map(url => networkAddress(better[url]));
    await next.install();
    assert.deepEqual(Object.fromEntries(next.counts), { 'app.js': 1, [runtime]: 1, ...Object.fromEntries(urls.map(url => [url, 1])) }, note);
    assert.deepEqual(new Set(held()), new Set([...before, networkAddress(newer), ...come]), note);
    await next.activate();
    assert.deepEqual(new Set(held()), new Set([NOTE, networkAddress(newer), ...come]), note);
    assert.equal(await (await (await next.caches.open(NETWORK_CACHE)).match(NOTE)).text(), note);
  }
});

test('whoever tried the large network and went back is not sent the next one, and the old one goes; what a device keeps today stays where it is', async () => {
  const files = { ...bodies, 'app.js': 'new game' }, tried = await playedOn('network'), next = worker({ files, played: networkOf(A_NETWORK, 'a better large one'), caches: tried.old.caches });
  await next.install();
  assert.deepEqual(Object.fromEntries(next.counts), { 'app.js': 1 });
  await next.activate();
  assert.deepEqual(tried.held(), [networkAddress(RUNTIME), networkAddress(A_NETWORK), `${networkAddress(A_NETWORK)}/4`, NOTE]);
  // One that is still the same is let go of by nobody, whichever is used.
  for (const note of ['network', 'large', 'network large']) {
    const { old, held } = await playedOn(note), before = held(), same = worker({ files, caches: old.caches });
    await same.install(); await same.activate();
    assert.deepEqual([Object.fromEntries(same.counts), held()], [{ 'app.js': 1 }, before], note);
  }
  // Nor is one that the browser had no room for sent again with every version.
  const { old } = await playedOn('large'), cache = await old.caches.open(NETWORK_CACHE), full = worker({ files, caches: old.caches });
  for (const key of [networkAddress(A_LARGE_ONE), `${networkAddress(A_LARGE_ONE)}/4`]) await cache.delete(key);
  await full.install();
  assert.deepEqual(Object.fromEntries(full.counts), { 'app.js': 1 });
  // Whoever has chosen neither, and has one from before or for a deal that he looked back at, is sent none.
  const neither = await playedOn('large'), empty = worker({ files, played: networkOf('a better network', 'a better large one', 'a newer runtime'), caches: neither.old.caches });
  await (await neither.old.caches.open(NETWORK_CACHE)).put(NOTE, new Response(''));
  await empty.install();
  assert.deepEqual(Object.fromEntries(empty.counts), { 'app.js': 1 });
  await empty.activate();
  assert.deepEqual(neither.held(), [NOTE], 'and what was for the version before goes with it');
  // And whoever plays against the simple ones alone has the note, and is sent none.
  const simple = worker();
  await simple.install();
  await (await simple.caches.open(NETWORK_CACHE)).put(NOTE, new Response('network'));
  const later = worker({ files, played: networkOf('a better network', 'a better large one'), caches: simple.caches });
  await later.install(); await later.activate();
  assert.deepEqual([Object.fromEntries(later.counts), later.caches.held(NETWORK_CACHE)], [{ 'app.js': 1 }, [NOTE]]);
});

test('a network that does not come, or for which there is no room, stops no update', async () => {
  const files = { ...bodies, 'app.js': 'new game' }, played = networkOf('a better network');
  for (const refuses of [{ network: name => (name.startsWith('network/') ? new Response(null, { status: 404 }) : new Response(files[name])) }, { room: true }]) {
    const { old, held } = await playedOn(), open = old.caches.open.bind(old.caches);
    if (refuses.room) old.caches.open = async name => ({ ...await open(name), ...(name === NETWORK_CACHE ? { async put() { throw new DOMException('Quota exceeded.', 'QuotaExceededError'); } } : {}) });
    const next = worker({ files, played, caches: old.caches, network: refuses.network });
    await next.install();
    assert.deepEqual([await saved(next), held().length], [true, 3]);
    await next.activate();
    assert.deepEqual(held(), [networkAddress(RUNTIME)]);
  }
});

test('an install is over before Firefox would end it after a minute, and of a network that takes longer the page fetches only the rest', async t => {
  const MIB = 2 ** 20, files = { ...bodies, 'app.js': 'new game' }, better = Array.from({ length: 2.5 * MIB / 8 }, (_, at) => String(at).padStart(8)).join('');
  t.after(() => { delete globalThis.caches; });
  // It comes in ten parts, and is kept in pieces of four.
  for (const [every, pieces] of [[3000, ['', `/${MIB}`, `/${2 * MIB}`]], [6000, ['']]]) {
    const { old, held } = await playedOn(), before = held(), clock = testClock(), version = { files, played: networkOf(better), caches: old.caches };
    const next = worker({ ...version, clock, network: (name, init) => (name.startsWith('network/') ? trickle(better, clock, init.signal, every, MIB / 4) : new Response(files[name])) });
    assert.deepEqual(await overTime(clock, next.install()), { value: undefined });
    assert.ok(clock.now() >= (pieces.length > 1 ? 30000 : 45000) && clock.now() < 50000, `it took ${clock.now()} ms`);
    // And then it is over, or the page would load the same beside it.
    await overTime(clock, new Promise(done => { clock.setTimeout(done, 30000); }));
    assert.deepEqual([await saved(next), held()], [true, [...before, ...pieces.map(from => networkAddress(better) + from)]]);
    // An install that is begun once more leaves it to the page as well.
    const again = worker(version), asked = [];
    await again.install(); await again.activate();
    assert.equal(again.counts.size, 0);
    globalThis.caches = old.caches;
    t.mock.method(globalThis, 'fetch', async (_, { headers }) => {
      asked.push(headers.Range);
      return new Response(better.slice(MIB), { status: 206, headers: { 'Content-Range': `bytes ${MIB}-${better.length - 1}/${better.length}` } });
    });
    const [whole] = await keptFiles([{ url: 'network/better.bin', bytes: better.length, sha256: sha(better) }], base, () => {});
    assert.ok(Buffer.from(whole).equals(Buffer.from(better)));
    assert.deepEqual(asked, pieces.length > 1 ? [] : [`bytes=${MIB}-`]);
  }
  // Where the game alone takes so long, no network is begun.
  const { old, held } = await playedOn(), before = held(), clock = testClock();
  const slow = worker({ files, played: networkOf('a better network'), caches: old.caches, clock, network: (name, init) => trickle(files[name], clock, init.signal) });
  assert.deepEqual(await overTime(clock, slow.install()), { value: undefined });
  assert.deepEqual([Object.fromEntries(slow.counts), held()], [{ 'app.js': 1 }, before]);
});

test('files the browser has let go of are noticed and stored again, and nothing of another app or an unknown address is touched', async () => {
  const w = worker(); await w.install();
  const other = await w.caches.open('mahjong-offline-v1:/mahjong/'); await other.put(`${base}sentinel`, new Response('keep'));
  await (await w.caches.open(CACHE)).delete(address(bodies['app.js']));
  assert.equal(await saved(w), false);
  assert.deepEqual(await w.message('SCHAFKOPF_SAVE'), { value: true });
  assert.deepEqual(Object.fromEntries(w.counts), { 'index.html': 1, 'app.js': 2, 'engine.wasm': 1 });
  await w.activate();
  assert.equal(await (await other.match(`${base}sentinel`)).text(), 'keep');
  assert.equal(w.get('../mahjong/'), undefined);
  assert.equal(w.get('missing.wasm'), undefined);
  assert.equal(w.get('app.js', 'POST'), undefined);
});

test('a page whose stored copy is lost is the one the server holds, a newer version\'s too; no other file is', async () => {
  let site = bodies;
  const w = worker({ network(name) { if (!site) throw new TypeError('Failed to fetch'); return new Response(site[name || 'index.html'], { status: (name || 'index.html') in site ? 200 : 404 }); } });
  await w.install();
  site = { 'index.html': '<html>Newer game</html>', 'app.js': 'another' };
  assert.equal(await (await w.navigate('')).text(), bodies['index.html'], 'stored, it is this version\'s');
  const cache = await w.caches.open(CACHE);
  await cache.delete(address(bodies['index.html'])); await cache.delete(address(bodies['app.js']));
  for (const path of ['', '?from=home-screen', 'index.html']) assert.equal(await (await w.navigate(path)).text(), site['index.html'], path);
  assert.equal((await w.get('app.js')).status, 503, 'a file of this version is never another\'s');
  site = null;
  assert.equal((await w.navigate('')).status, 503);
});

test('storage that refuses the game is not taken for a download that failed: the site\'s own pages are told which it was, and still get their files', async () => {
  const windows = [{}, { url: `${base}?from=home-screen` }, { url: 'https://test.invalid/mahjong/' }];
  const full = worker({ caches: cacheStorage({ room: 10 }), windows });
  await assert.rejects(full.install(), /storage refused the game: Quota exceeded/);
  assert.deepEqual(full.told, [[base, { type: 'SCHAFKOPF_INSTALL_FAILED', storage: true }], [`${base}?from=home-screen`, { type: 'SCHAFKOPF_INSTALL_FAILED', storage: true }]]);
  assert.equal(await saved(full), false);
  assert.equal((await full.message('SCHAFKOPF_SAVE')).storage, true);
  assert.equal(await (await full.get('engine.wasm')).text(), bodies['engine.wasm']);
  // A browser told to keep nothing for the site refuses to open the cache at all.
  const denied = worker({ caches: { async open() { throw new DOMException('Denied.', 'SecurityError'); } } });
  await assert.rejects(denied.install(), /storage refused the game: Denied/);
  assert.equal(await (await denied.get('app.js')).text(), bodies['app.js']);
  const cut = worker({ windows: [{}], network(name) { if (name === 'app.js') throw new TypeError('Failed to fetch'); return new Response(bodies[name]); } });
  await assert.rejects(cut.install(), /app\.js was not loaded: Failed to fetch/);
  assert.deepEqual(cut.told, [[base, { type: 'SCHAFKOPF_INSTALL_FAILED', storage: false }]]);
  const fine = worker({ windows }); await fine.install();
  assert.deepEqual(fine.told, []);
});

test('a version that waits takes over only for a page that is the game\'s one window, and never by itself', async () => {
  const mine = { id: 'mine', url: base }, w = worker({ windows: [mine, { id: 'second', url: `${base}?from=home-screen` }] });
  await w.install();
  assert.deepEqual(await w.message('SCHAFKOPF_TAKE_OVER', mine), { value: false });
  assert.equal(w.state.skipped, 0);
  // Another project's page on the same origin is no window of this one.
  w.windows.splice(1, 1, { id: 'elsewhere', url: 'https://test.invalid/mahjong/' });
  assert.deepEqual(await w.message('SCHAFKOPF_TAKE_OVER', mine), { value: true });
  assert.equal(w.state.skipped, 1);
});

test('a message from elsewhere, of another kind or without a way to answer changes nothing', async () => {
  const w = worker(), answers = [];
  const event = { origin: new URL(base).origin, data: { type: 'SCHAFKOPF_SAVE' }, ports: [{ postMessage: data => answers.push(data) }], waitUntil: work => answers.push(work) };
  for (const change of [{ origin: 'https://elsewhere.invalid' }, { data: { type: 'toString' } }, { data: null }, { ports: [] }]) w.events.message({ ...event, ...change });
  await setImmediate();
  assert.deepEqual([answers, w.counts.size], [[], 0]);
});

test('the build writes every file it made into the worker, by its content, and refuses a site without its page or its engine', async t => {
  const root = await mkdtemp(join(tmpdir(), 'schafkopf-offline-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const files = { 'index.html': 'game', 'assets/index-hash.js': 'script', 'assets/schafkopf_bg-hash.wasm': 'engine', 'LICENSE.txt': 'licence', 'icons/schafkopf-192.png': 'acorn' };
  for (const [path, body] of Object.entries(files)) { await mkdir(join(root, path, '..'), { recursive: true }); await writeFile(join(root, path), body); }
  const cards = { 'assets/figures-hash.webp': 'heads', 'assets/signs-hash.webp': 'signs', 'assets/whole-hash.webp': 'cards' }, preview = { 'assets/preview-hash.webp': 'three cards' };
  const network = { network: { url: 'network/network-1.bin', bytes: 9, sha256: sha('a network'), planes: 205 }, runtime: { url: 'https://elsewhere.invalid/runtime.wasm', bytes: 1, sha256: '00' } };
  await mkdir(join(root, 'network'));
  for (const [path, body] of Object.entries({ ...cards, ...preview, 'network/network-1.bin': 'a network' })) await writeFile(join(root, path), body);
  const first = await buildOffline(root, network), sorted = entries => entries.toSorted((a, b) => (a.url < b.url ? -1 : 1));
  assert.deepEqual(first, { always: sorted(inventory({ ...files, ...preview })), later: sorted(inventory(cards)) }, 'the pictures of a set of cards are for whoever chooses it');
  assert.deepEqual(await buildOffline(root, network), first, 'its own worker is not on the list, nor is the network');
  const written = await readFile(join(root, 'sw.js'), 'utf8'), played = [{ name: 'network', url: 'network/network-1.bin', hash: sha('a network'), bytes: 9 }, { name: 'runtime', url: 'https://elsewhere.invalid/runtime.wasm', hash: '00', bytes: 1 }];
  for (const [list, entries] of [['FILES', first.always], ['LATER', first.later], ['NETWORK', played]]) assert.ok(written.includes(`const ${list} = ${JSON.stringify(entries)};`), list);
  for (const [lost, said] of [['assets/schafkopf_bg-hash.wasm', /has no file .*wasm/], ['index.html', /has no file .*index/]]) {
    await rm(join(root, lost));
    await assert.rejects(buildOffline(root), said);
    await writeFile(join(root, lost), files[lost]);
  }
});
