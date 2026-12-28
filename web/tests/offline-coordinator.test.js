import test from 'node:test';
import assert from 'node:assert/strict';
import { MessageChannel } from 'node:worker_threads';
import { setImmediate } from 'node:timers/promises';
import { loadModule } from './fixtures/load-module.js';

const base = 'https://test.invalid/schafkopf/', script = `${base}sw.js`, MINUTE = 60000;
const settle = async () => { for (let turn = 0; turn < 20; turn++) await setImmediate(); };

/** offline.js on a page with a service worker that keeps to the real one's
 * messages. `stored` says whether the game is on the device, `active` whether
 * a worker is there from an earlier visit. */
function page({ stored = false, active = true, online = true, waiting = null, supported = true, dev = false, scope = base } = {}) {
  const calls = [], kept = [], heard = new EventTarget(), seen = new EventTarget(), timers = new Map(), faults = { register: null, save: null, keep: null, update: null, slow: null };
  let now = 0, last = 0, registered = active, registrations = 0, looks = 0, state;
  const device = { stored };
  const worker = (state, answers) => Object.assign(new EventTarget(), { state, scriptURL: script, postMessage({ type, files }, [port]) {
    calls.push(type);
    if (files) kept.push([...files]);
    const answer = answers[type]?.();
    if (answer) port.postMessage(answer);
  } });
  const own = state => worker(state, { SCHAFKOPF_SAVED: () => ({ value: device.stored }),
    SCHAFKOPF_SAVE: () => { if (faults.save) return faults.save; device.stored = true; return { value: true }; },
    SCHAFKOPF_KEEP: () => faults.keep === 'unknown' ? null : faults.keep ?? { value: true } });
  const next = takes => worker('installed', { SCHAFKOPF_TAKE_OVER: () => takes === undefined ? null : { value: takes } });
  const registration = Object.assign(new EventTarget(), { scope, active: active ? own('activated') : null, installing: null, waiting: waiting && next(waiting.takes),
    async update() { looks++; await faults.slow; if (faults.update) throw faults.update; } });
  const move = (worker, state) => { worker.state = state; worker.dispatchEvent(new Event('statechange')); };
  const container = Object.assign(new EventTarget(), {
    async getRegistration() { return registered ? registration : undefined; },
    async register(address, options) {
      registrations++;
      assert.deepEqual([address, { ...options }], [script, { scope: base, updateViaCache: 'none' }]);
      if (faults.register) throw faults.register;
      registered = true;
      if (registration.scope !== base) Object.assign(registration, { scope: base, active: null });
      if (!registration.active) registration.installing ??= own('installing');
      return registration;
    },
  });
  const later = (fn, ms) => { timers.set(++last, { at: now + ms, fn, ms }); return last; }, clear = id => { timers.delete(id); };
  const document = Object.assign(seen, { baseURI: base, visibilityState: 'visible' }), navigator = { onLine: online, serviceWorker: supported ? container : undefined };
  const api = loadModule('offline.js', { document, navigator, URL, MessageChannel, Date: { now: () => now }, setTimeout: later, clearTimeout: clear, clearInterval: clear,
    deadline: (ms, fn) => later(fn, ms), addEventListener: (type, fn) => heard.addEventListener(type, fn), caches: {}, isSecureContext: true },
  ['startOffline', 'watchOffline', 'takeUpdate', 'keepAlso'], { 'import.meta.env.DEV': String(dev) });
  const stop = api.watchOffline(value => { state = { ...value }; });
  return { api, calls, kept, device, faults, registration, stop, state: () => state, registrations: () => registrations, looks: () => looks,
    retries: () => [...timers.values()].map(timer => timer.ms).filter(ms => ms !== 3 * MINUTE),
    async start() { api.startOffline(); await settle(); },
    async pass(ms) { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); } await settle(); },
    async back() { seen.dispatchEvent(new Event('visibilitychange')); await settle(); },
    async connected(value) { navigator.onLine = value; if (value) heard.dispatchEvent(new Event('online')); await settle(); },
    leave() { document.visibilityState = 'hidden'; }, comeBack() { document.visibilityState = 'visible'; },
    /** The first install ends well, or fails: no registration is left then, as in a browser. */
    async finishInstall(end = 'activated') {
      const worker = registration.installing;
      registration.installing = null;
      if (end === 'activated') registration.active = worker; else registered = false;
      move(worker, end); await settle();
    },
    async installFailed(storage, scriptURL = script) {
      container.dispatchEvent(Object.assign(new Event('message'), { data: { type: 'SCHAFKOPF_INSTALL_FAILED', storage }, source: { scriptURL } })); await settle();
    },
    /** A new version the browser has found, and its install that ends. */
    updateFound() { registration.installing = next(true); registration.installing.state = 'installing'; registration.dispatchEvent(new Event('updatefound')); },
    async updateInstalled() { registration.waiting = registration.installing; registration.installing = null; move(registration.waiting, 'installed'); await settle(); },
    /** The version that waits takes over, as far as `state`. */
    takeOver(state) { const worker = registration.waiting ?? registration.active; if (state === 'activating') { registration.waiting = null; registration.active = worker; } move(worker, state); },
    async deleteData() { registered = false; device.stored = false; registration.active.state = 'redundant'; registration.active = null; } };
}

test('a game that is all on the device is said to be so, and nothing is fetched', async () => {
  const p = page({ stored: true });
  assert.deepEqual(p.state(), { saved: false, waits: false }, 'said at once, before anything is known');
  await p.start();
  assert.deepEqual(p.state(), { saved: true, waits: false });
  assert.deepEqual([p.calls, p.registrations()], [['SCHAFKOPF_SAVED'], 0]);
});

test('the cards that are chosen are stored after the game, asked for once, and others as soon as they are chosen; what fails is tried again', async () => {
  const p = page();
  p.api.keepAlso(['a', 'b']);
  assert.deepEqual(p.calls, [], 'the page may still need its connection');
  await p.start();
  assert.deepEqual([p.calls, p.kept], [['SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVE', 'SCHAFKOPF_KEEP'], [['a', 'b']]]);
  p.api.keepAlso(['a', 'b']);
  await settle();
  assert.equal(p.kept.length, 1);
  p.faults.keep = { error: 'c was not loaded' };
  p.api.keepAlso(['c']);
  await settle();
  assert.deepEqual([p.kept.at(-1), p.retries()], [['c'], [5000]]);
  p.faults.keep = null;
  await p.pass(5000);
  assert.deepEqual([p.kept.length, p.retries()], [3, []]);
  p.api.keepAlso([]);
  await settle();
  assert.equal(p.kept.length, 3, 'the drawn cards need nothing');
});

test('an earlier version\'s worker, which does not know that question, keeps nobody from a newer version', async () => {
  const p = page({ stored: true });
  p.faults.keep = 'unknown';
  p.api.keepAlso(['a']);
  await p.start();
  assert.deepEqual([p.state().saved, p.looks(), p.kept], [true, 1, [['a']]]);
  await p.pass(3 * MINUTE);
  assert.deepEqual(p.retries(), [5000], 'and it is asked again, as it may be the new one by then');
});

test('a page that starts without a connection finds the game that is on the device', async () => {
  const p = page({ stored: true, online: false });
  p.faults.register = new TypeError('Failed to fetch');
  await p.start();
  assert.deepEqual([p.state().saved, p.looks()], [true, 0]);
});

test('a first visit has the game stored, says so only once it is, and waits as long as the link needs', async () => {
  const p = page({ stored: true, active: false });
  await p.start();
  await p.pass(60 * MINUTE);
  assert.deepEqual([p.state().saved, p.registrations(), p.calls], [false, 1, []]);
  await p.finishInstall();
  assert.equal(p.state().saved, true);
});

test('a first visit whose install fails or whose worker never came is tried again by itself: after five seconds, then twice as long, up to five minutes', async () => {
  const p = page({ active: false }), waited = [];
  await p.start();
  for (let attempt = 1; attempt <= 8; attempt++) {
    if (attempt % 2) await p.finishInstall('redundant');
    assert.equal(p.retries().length, 1, `attempt ${attempt}`);
    waited.push(...p.retries());
    p.faults.register = attempt % 2 ? new TypeError('Failed to fetch') : null;
    await p.pass(waited.at(-1));
  }
  assert.deepEqual(waited, [5000, 10000, 20000, 40000, 80000, 160000, 300000, 300000]);
  await p.finishInstall();
  assert.deepEqual([p.state().saved, p.retries()], [true, []]);
  // What fails after that waits five seconds again.
  p.device.stored = false;
  p.faults.save = { error: 'app.js was not loaded', storage: false };
  await p.back();
  assert.deepEqual([p.state().saved, p.retries()], [false, [5000]]);
});

test('without a connection nothing is tried, and at its return at once', async () => {
  const p = page();
  p.faults.save = { error: 'app.js was not loaded', storage: false };
  await p.start();
  await p.connected(false);
  await p.pass(5000);
  assert.deepEqual([p.calls.filter(call => call === 'SCHAFKOPF_SAVE').length, p.retries()], [1, []]);
  p.faults.save = null;
  await p.connected(true);
  assert.equal(p.state().saved, true);
});

test('storage that refuses the game is not tried again by itself, only when the player comes back', async () => {
  // The worker's word and its end reach the page in either order.
  for (const order of ['said first', 'gone first']) {
    const p = page({ active: false });
    await p.start();
    if (order === 'said first') { await p.installFailed(true); await p.finishInstall('redundant'); }
    else { await p.finishInstall('redundant'); assert.equal(p.retries().length, 1); await p.installFailed(true); }
    assert.deepEqual(p.retries(), [], order);
    await p.back();
    assert.equal(p.registrations(), 2, order);
  }
  // A failure that is not storage's, or word from another project's worker, changes nothing.
  for (const said of [[false], [true, 'https://test.invalid/mahjong/sw.js']]) {
    const p = page({ active: false });
    await p.start(); await p.installFailed(...said); await p.finishInstall('redundant');
    assert.deepEqual(p.retries(), [5000]);
  }
  const repair = page();
  repair.faults.save = { error: 'refused', storage: true };
  await repair.start();
  assert.deepEqual([repair.state().saved, repair.retries()], [false, []]);
});

test('another app\'s service worker at the same address is not taken for the game\'s', async () => {
  const p = page({ stored: true, scope: 'https://test.invalid/' });
  await p.start();
  assert.deepEqual([p.registrations(), p.calls, p.state().saved], [1, [], false]);
  await p.finishInstall();
  assert.equal(p.state().saved, true);
});

test('files or data deleted while the page is open are noticed as the player comes back, and stored again by themselves', async () => {
  const p = page({ stored: true });
  await p.start();
  p.device.stored = false;
  p.leave(); await p.back();
  assert.equal(p.calls.length, 1, 'not as the page is left');
  p.comeBack(); await p.back();
  assert.deepEqual([p.calls, p.state().saved], [['SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVE'], true]);
  await p.deleteData(); await p.back();
  assert.deepEqual([p.state().saved, p.registrations()], [false, 1], 'said at once');
  await p.finishInstall();
  assert.equal(p.state().saved, true);
});

test('a return while the page still looks is not lost: it looks once more', async () => {
  const p = page({ stored: true });
  let answer;
  p.faults.slow = new Promise(done => { answer = done; });
  await p.start();
  p.device.stored = false;
  await p.back(); await p.back();
  assert.equal(p.calls.length, 1, 'the site has not answered yet');
  p.faults.slow = null; answer(); await settle();
  assert.deepEqual([p.calls, p.state().saved], [['SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVE'], true]);
});

test('a new version that waits is said: one there at the start, one the browser was installing by then, and one found later', async () => {
  const there = page({ stored: true, waiting: { takes: true } });
  await there.start();
  assert.deepEqual(there.state(), { saved: true, waits: true });
  for (const found of ['before', 'later']) {
    const p = page({ stored: true });
    if (found === 'before') p.updateFound();
    await p.start();
    if (found === 'later') p.updateFound();
    assert.equal(p.state().waits, false, 'not before it is all there');
    await p.updateInstalled();
    assert.equal(p.state().waits, true, found);
  }
});

test('a page that stays open looks for a new version as the player comes back to it, every ten minutes at most, and at once where it could not before', async () => {
  const p = page({ stored: true });
  await p.start();
  assert.equal(p.looks(), 1, 'as it starts');
  await p.pass(10 * MINUTE - 1); await p.back();
  assert.equal(p.looks(), 1);
  await p.pass(1); await p.back(); await p.back();
  assert.equal(p.looks(), 2);
  await p.pass(10 * MINUTE);
  p.faults.update = new TypeError('Failed to fetch');
  await p.back(); await p.back();
  assert.equal(p.looks(), 4, 'a look that failed is none');
  const tunnel = page({ stored: true, online: false });
  await tunnel.start();
  assert.equal(tunnel.looks(), 0);
  await tunnel.connected(true);
  assert.equal(tunnel.looks(), 1);
});

test('the new version takes over at the player\'s word, and the page loads again once it has', async () => {
  const p = page({ stored: true, waiting: { takes: true } });
  await p.start();
  let loads = 0;
  const again = () => { loads++; };
  assert.equal(p.calls.includes('SCHAFKOPF_TAKE_OVER'), false, 'nobody has asked');
  assert.equal(await p.api.takeUpdate(again), true);
  p.takeOver('activating');
  assert.equal(loads, 0, 'not before the new version is there to load it');
  p.takeOver('activated');
  assert.equal(loads, 1);
  // Taken over already, there is only the page left to load.
  assert.equal(await p.api.takeUpdate(again), true);
  assert.equal(loads, 2);
});

test('a new version that may not take over for another window, or does not answer, leaves the page as it is', async () => {
  for (const takes of [false, undefined]) {
    const p = page({ stored: true, waiting: { takes } });
    await p.start();
    let loads = 0;
    const taken = p.api.takeUpdate(() => { loads++; });
    await settle();
    if (takes === undefined) await p.pass(15000);
    assert.equal(await taken, false);
    // One that takes over after all, having not answered, has the page load again.
    p.takeOver('activated');
    assert.equal(loads, takes === undefined ? 1 : 0);
  }
});

test('nothing is stored by the development server or where the browser has no service workers, and who has stopped listening hears no more', async () => {
  for (const options of [{ dev: true }, { supported: false }]) {
    const p = page({ active: false, ...options });
    await p.start(); await p.connected(true); await p.back();
    assert.deepEqual([p.registrations(), p.state()], [0, { saved: false, waits: false }]);
    let loads = 0;
    assert.equal(await p.api.takeUpdate(() => { loads++; }), true);
    assert.equal(loads, 1, 'where nothing can wait the page is only loaded again');
  }
  const twice = page({ stored: true });
  await twice.start(); await twice.start(); await twice.back();
  assert.deepEqual(twice.calls, ['SCHAFKOPF_SAVED', 'SCHAFKOPF_SAVED'], 'started twice it looks once at every return');
  const p = page({ stored: true });
  p.stop();
  await p.start();
  assert.deepEqual(p.state(), { saved: false, waits: false });
});
