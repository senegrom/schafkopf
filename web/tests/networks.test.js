import assert from 'node:assert/strict';
import test from 'node:test';
import { FILES } from '../network/files.js';
import { wasCutOff } from '../src/lib/heavy-start.js';
import { Networks } from '../src/lib/networks.js';
import { adviceFrom } from '../src/lib/advise.js';
import { helped, opponents, strong } from '../src/lib/players.js';
import { cacheStorage } from './fixtures/cache-storage.js';
import { clockFor, settled } from './fixtures/clock.js';
import { Deal } from './fixtures/engine.js';
import { chance, sitDown } from './fixtures/evening.js';
import { leaves, MadeUpReckoner } from './fixtures/made-up-reckoner.js';
import { MadeUpWorker } from './fixtures/made-up-worker.js';
import { browser } from './fixtures/storage.js';

const base = 'https://test.invalid/schafkopf/', CACHE = 'schafkopf-network-v1:/schafkopf/', NOTE = `${base}__network__/played`;
globalThis.document ??= { baseURI: base };
const ON_ITS_WAY = { loads: [{ loading: .5 }] }, GETS_READY = { loads: [{ loading: 1 }] }, DOES_NOT_COME = { loads: [{ failed: 'it was not loaded' }] };

/** The networks of a page with these settings, in the browser that `site` is. `plans` says for each network how its workers are, one after another: at first ready at once. */
function page(t, { opponent = 'klein', tips = 'aus', plans = {}, site = browser(), clock = clockFor(t), onChange = () => {} } = {}) {
  t.mock.method(console, 'warn', () => {});
  const settings = { opponent, tips }, made = [], left = { network: [...plans.network ?? []], large: [...plans.large ?? []] }, storage = site.window();
  class Worker extends MadeUpWorker {
    /** Whose worker it is it hears with its files. */
    postMessage(message, transfer) {
      if (message.files) Object.assign(this, left[message.name].shift());
      super.postMessage(message, transfer);
    }
  }
  const it = {
    clock, site, settings, made, isHidden: false, isBegun: false,
    networks: new Networks({ storage, base, settings: () => settings, isHidden: () => it.isHidden, onChange: () => { it.told = it.all; onChange(); }, create: () => { made.push(new Worker()); return made.at(-1); } }),
    /** How it stands with both, and also for a deal that is looked back at; and what the page was told of all that last. */
    get both() { return [it.networks.table, it.networks.tips]; },
    get all() { return [...it.both, it.networks.review]; },
    told: null,
    /** The workers that there are, by the names of their networks. */
    get alive() { return made.filter(({ hasEnded }) => !hasEnded).map(({ name }) => name).toSorted(); },
    worker: name => made.findLast(worker => worker.name === name),
    /** How it stands with the network of the opponents, and with that of the tips. */
    get stands() { return it.both.map(({ state, isGivenUp }) => (isGivenUp ? 'given up' : state)); },
    /** And with the large one for a deal that is looked back at. */
    get back() { const { state, isGivenUp, size } = it.networks.review; return isGivenUp ? 'given up' : size ? `${state}, for ${size}` : state; },
    async lookBack(isOpen = true) { it.networks.lookBack(isOpen); await settled(); },
    begin() { it.isBegun = true; it.networks.serve(); },
    async choose(part) {
      Object.assign(settings, part);
      it.networks.serve(part.opponent === 'gross' || 'tips' in part && part.tips !== 'aus');
      await settled();
    },
  };
  // Before its table is there the page asks for no network.
  storage.listeners.push(() => { if (it.isBegun) it.networks.changed(); });
  return it;
}
async function open(t, how) {
  const it = page(t, how);
  it.begin();
  await settled();
  return it;
}

test('the opponents have their own network, tips the large one and no other, and there is none that nobody needs', async t => {
  const it = await open(t);
  for (const [part, alive, stands, made] of [
    [{}, ['network'], ['ready', 'off'], 1],
    [{ tips: 'wunsch' }, ['large', 'network'], ['ready', 'ready'], 2],
    [{ tips: 'immer' }, ['large', 'network'], ['ready', 'ready'], 2],
    [{ opponent: 'einfach' }, ['large'], ['off', 'ready'], 2],
    // Against the strong ones table and tips have one and the same, which is there already.
    [{ opponent: 'gross' }, ['large'], ['ready', 'ready'], 2],
    [{ tips: 'aus' }, ['large'], ['ready', 'off'], 2],
    [{ tips: 'wunsch' }, ['large'], ['ready', 'ready'], 2],
    [{ opponent: 'klein' }, ['large', 'network'], ['ready', 'ready'], 3],
    [{ tips: 'aus' }, ['network'], ['ready', 'off'], 3],
    [{ opponent: 'einfach' }, [], ['off', 'off'], 3],
    [{ tips: 'immer' }, ['large'], ['off', 'ready'], 4],
  ]) {
    await it.choose(part);
    assert.deepEqual([it.alive, it.stands, it.made.length], [alive, stands, made], JSON.stringify(it.settings));
  }
  it.networks.stop();
  assert.deepEqual([it.alive, it.clock.timers], [[], 0]);
});

test('the table goes first: the large network begins once the small one is there or does not come, and until then it is on its way for the tips', async t => {
  for (const [ends, table] of [[{ ready: true }, 'ready'], [{ failed: 'it was not loaded' }, 'failed']]) {
    const it = await open(t, { tips: 'immer', plans: { network: [ON_ITS_WAY], large: [ON_ITS_WAY] } });
    assert.deepEqual([it.made.map(({ name }) => name), it.stands, it.networks.tips.part], [['network'], ['loading', 'loading'], 0]);
    it.worker('network').say(ends);
    await settled();
    assert.deepEqual([it.made.map(({ name }) => name), it.stands, it.networks.tips.part], [['network', 'large'], [table, 'loading'], .5]);
    it.networks.stop();
    t.mock.restoreAll();
  }
  // Whoever wants no tips any more before that has none loaded, and one that is on its way does not wait for a small one that comes later.
  const it = await open(t, { tips: 'wunsch', plans: { network: [ON_ITS_WAY, ON_ITS_WAY], large: [ON_ITS_WAY] } });
  await it.choose({ tips: 'aus' });
  it.worker('network').say({ ready: true });
  await settled();
  assert.deepEqual([it.alive, it.stands], [['network'], ['ready', 'off']]);
  await it.choose({ opponent: 'einfach' });
  await it.choose({ tips: 'wunsch' });
  await it.choose({ opponent: 'klein' });
  assert.deepEqual([it.alive, it.stands, it.networks.tips.part, it.made.length], [['large', 'network'], ['loading', 'loading'], .5, 3]);
  it.networks.stop();
});

test('what becomes of one network is nothing to the other: it fails, stands still, or is let go of', async t => {
  const it = await open(t, { tips: 'immer', plans: { network: [{}, {}], large: [DOES_NOT_COME, ON_ITS_WAY, {}] } });
  assert.deepEqual(it.stands, ['ready', 'failed']);
  const small = it.worker('network');
  // The connection comes back, and then nothing more is heard.
  it.networks.retry();
  await settled();
  assert.deepEqual(it.stands, ['ready', 'loading']);
  it.clock.pass(91000);
  assert.deepEqual([it.stands, small.hasEnded], [['ready', 'failed'], false]);
  it.networks.retry();
  await settled();
  assert.deepEqual([it.stands, it.worker('network') === small], [['ready', 'ready'], true]);
  const large = it.worker('large');
  small.onerror({ message: 'the script is gone' });
  assert.deepEqual([it.stands, large.hasEnded], [['failed', 'ready'], false]);
  it.networks.retry();
  await settled();
  assert.deepEqual([it.stands, it.worker('large') === large], [['ready', 'ready'], true]);
  // As both have failed the table's is tried first again.
  for (const worker of [it.worker('network'), large]) worker.onerror({ message: 'the script is gone' });
  it.networks.retry();
  assert.deepEqual([it.stands, it.told], [['loading', 'loading'], it.all], 'and the page hears that the large one is next');
  assert.equal(it.alive.length, 1);
  await settled();
  assert.deepEqual([it.alive, it.stands], [['large', 'network'], ['ready', 'ready']]);
  it.networks.stop();
});

test('as the large network gets ready that is marked, for the opponents or for tips; a page that was closed over it does not load it again by itself, and whoever chooses one of them does', async t => {
  for (const needs of [{ opponent: 'gross' }, { tips: 'wunsch' }, { opponent: 'einfach', tips: 'immer' }]) for (const again of [{ opponent: 'gross' }, { tips: 'immer' }]) {
    const site = browser(), plans = { large: [GETS_READY] }, first = await open(t, { ...needs, site, plans }), how = JSON.stringify([needs, again]);
    assert.equal(wasCutOff(site.window()), true, how);
    // The page is closed here without a word, and opened again; and once more after that, though somebody has been away meanwhile.
    for (const worker of first.made) worker.terminate();
    for (let start = 0; start < 2; start++) {
      const next = await open(t, { ...needs, site });
      next.isHidden = true; next.networks.seen();
      next.isHidden = false; next.networks.seen(); next.networks.retry();
      await settled();
      assert.deepEqual([next.alive, next.stands[1]], [needs.opponent ? [] : ['network'], needs.tips ? 'given up' : 'off'], `${how}: the table has its own all the same`);
      assert.deepEqual([wasCutOff(site.window()), next.networks.table.isGivenUp], [true, needs.opponent === 'gross' ? true : undefined]);
      // What has nothing to do with it does not bring it back.
      if (needs.opponent !== 'gross') { await next.choose({ opponent: 'klein' }); assert.deepEqual([next.stands, next.alive], [['ready', 'given up'], ['network']]); }
      next.networks.stop();
    }
    const last = await open(t, { ...needs, site });
    await last.choose(again);
    assert.deepEqual([last.alive.includes('large'), last.stands.includes('given up'), last.networks.large.status.state, wasCutOff(site.window())], [true, false, 'ready', false], how);
    last.networks.stop();
    t.mock.restoreAll();
  }
});

test('a second window that opens just as the first one gets the large network ready has it too as soon as that is over, but not where the first one was closed over it', async t => {
  for (const [name, end, stands] of [
    ['it is ready there', first => first.worker('large').say({ ready: true }), 'ready'], ['the second has the game, and the first lets go of it', first => first.networks.stop(), 'ready'],
    ['closed without a word', first => { for (const worker of first.made) worker.terminate(); }, 'given up'],
  ]) for (const isBegun of [true, false]) {
    const site = browser(), first = await open(t, { tips: 'immer', site, plans: { large: [GETS_READY] } }), second = page(t, { tips: 'immer', site, clock: first.clock });
    // The second one may still be on its way to its own table.
    if (isBegun) { second.begin(); await settled(); assert.deepEqual(second.stands, ['ready', 'given up'], name); }
    end(first);
    if (!isBegun) second.begin();
    // Whatever else another window writes is no news of the mark.
    site.window().setItem('schafkopf.table.v1', '{}');
    await settled();
    assert.deepEqual([second.stands, second.told], [['ready', stands], second.all], name);
    for (const { networks } of [first, second]) networks.stop();
    t.mock.restoreAll();
  }
});

test('nothing is marked on a page that nobody sees, nor for the small network, nor once the large one is there, has failed or is let go of', async t => {
  for (const [name, end, isMarked = false] of [
    ['it is there', it => it.worker('large').say({ ready: true })], ['it fails', it => it.worker('large').say({ failed: 'no memory' })], ['the page is left', it => it.networks.stop()],
    ['nobody needs it', it => it.choose({ tips: 'aus' })], ['nobody sees the page', it => { it.isHidden = true; it.networks.seen(); }], ['the small one breaks', it => it.worker('network').onerror({}), true],
  ]) {
    const it = await open(t, { tips: 'wunsch', plans: { large: [GETS_READY] } }), marked = () => wasCutOff(it.site.window());
    assert.equal(marked(), true, name);
    await end(it);
    assert.equal(marked(), isMarked, name);
    if (name === 'nobody sees the page') { it.isHidden = false; it.networks.seen(); assert.equal(marked(), true); }
    it.networks.stop();
    t.mock.restoreAll();
  }
  const small = await open(t, { plans: { network: [GETS_READY] } });
  assert.equal(wasCutOff(small.site.window()), false);
  small.networks.stop();
});

/** A browser that has these networks on the device, with the runtime unless there is `none`, in one piece each; of those that have `begun` to come it has the first byte. */
function device(t, { has = [], begun = [], none = false } = {}) {
  const lengths = new Map([...has.length && !none ? ['runtime'] : [], ...has].map(name => [`${base}__network__/${FILES[name].sha256}`, FILES[name].bytes])), notes = new Map(), asked = [];
  for (const name of begun) lengths.set(`${base}__network__/${FILES[name].sha256}`, 1);
  globalThis.caches = { open: async () => ({
    match: async key => { asked.push(key); return lengths.has(key) ? { blob: async () => ({ size: lengths.get(key) }) } : notes.get(key)?.clone(); },
    put: async (key, response) => { notes.set(key, response); }, keys: async () => [],
  }) };
  t.after(() => { delete globalThis.caches; });
  return { lengths, asked, noted: async () => { await settled(); return notes.get(NOTE)?.clone().text(); } };
}
const OFFERED = `off, for ${FILES.large.bytes}`;

test('for a deal that is looked back at the large network comes by itself where it is on the device, else it is on offer for its size; and it goes with the deal', async t => {
  for (const opponent of ['klein', 'einfach']) {
    const table = opponent === 'klein' ? ['network'] : [], at = device(t), it = await open(t, { opponent, plans: { large: [ON_ITS_WAY] } });
    assert.deepEqual([it.back, it.alive], ['off', table]);
    it.networks.lookBack(true);
    assert.equal(it.back, 'loading', 'for a moment nobody knows whether it is there');
    await settled();
    assert.deepEqual([it.back, it.alive, it.stands[1]], [OFFERED, table, 'off'], 'nothing is loaded before somebody says so');
    const { length } = at.asked;
    await it.lookBack();
    assert.deepEqual([it.back, at.asked.length], [OFFERED, length], 'another deal needs it too, and it is known how that stands');
    it.networks.bring();
    await settled();
    assert.deepEqual([it.back, it.networks.review.part, it.alive], ['loading', .5, ['large', ...table]]);
    it.worker('large').say({ ready: true });
    assert.deepEqual([it.back, it.stands[1]], ['ready', 'off'], 'no tips come of it');
    await it.lookBack(false);
    assert.deepEqual([it.back, it.alive, it.networks.large.status.state], ['off', table, 'off']);
    // By now it is on the device, and is asked for no more.
    for (const name of ['runtime', 'large']) at.lengths.set(`${base}__network__/${FILES[name].sha256}`, FILES[name].bytes);
    await it.lookBack();
    assert.deepEqual([it.back, it.alive], ['ready', ['large', ...table]]);
    assert.equal(await at.noted(), opponent === 'klein' ? 'network' : '', 'a new version brings what was chosen, and not what a single deal needs, nor what nobody has chosen');
    it.networks.stop();
    assert.deepEqual([it.back, it.alive, it.clock.timers], ['off', [], 0]);
    t.mock.restoreAll();
  }
  // What has begun to come is not there, nor is it without its runtime.
  for (const how of [{ begun: ['runtime', 'large'] }, { has: ['network'], begun: ['large'] }, { has: ['large'], none: true }]) {
    device(t, how);
    const it = await open(t);
    await it.lookBack();
    assert.equal(it.back, OFFERED, JSON.stringify(how));
    it.networks.stop();
    t.mock.restoreAll();
  }
});

test('as long as the large network comes because somebody has said so for a deal it can be called off, and is on offer again; what was chosen in the settings cannot', async t => {
  const at = device(t), it = await open(t, { opponent: 'einfach', plans: { large: [ON_ITS_WAY, ON_ITS_WAY, ON_ITS_WAY] } });
  await it.lookBack();
  it.networks.leave();
  assert.deepEqual([it.back, it.networks.review.isAsked], [OFFERED, undefined], 'before that there is nothing to be called off');
  it.networks.bring();
  await settled();
  assert.deepEqual([it.back, it.networks.review.isAsked, it.alive], ['loading', true, ['large']]);
  it.networks.leave();
  await settled();
  assert.deepEqual([it.back, it.alive, it.networks.large.status.state], [OFFERED, [], 'off']);
  // Nor does it come back by itself, as with the connection.
  it.networks.retry();
  await settled();
  assert.deepEqual([it.alive, it.made.length], [[], 1]);
  // Closed meanwhile and opened again it can still be called off.
  it.networks.bring();
  await it.lookBack(false);
  assert.deepEqual(it.alive, ['large']);
  await it.lookBack();
  assert.equal(it.networks.review.isAsked, true);
  it.networks.leave();
  assert.deepEqual([it.back, it.alive], [OFFERED, []]);
  // It waits for the small one, and is called off by then.
  await it.choose({ opponent: 'klein' });
  it.networks.bring();
  // Somebody chooses tips in another window, and from then on it is theirs.
  await it.choose({ tips: 'wunsch' });
  assert.deepEqual([it.back, it.networks.review.isAsked, it.alive.includes('large')], ['loading', undefined, true]);
  it.networks.stop();
  assert.deepEqual([it.alive, it.clock.timers], [[], 0]);
  assert.equal(await at.noted(), 'network');
});

test('what the large network costs is said until it was found on the device, for which the browser is asked once', async t => {
  const at = device(t), it = await open(t, { opponent: 'einfach' }), said = [];
  const weigh = async () => { it.told = null; await it.networks.weigh(); said.push([it.networks.costs, it.told !== null]); };
  assert.equal(it.networks.costs, FILES.large.bytes);
  await weigh();
  for (const name of ['runtime', 'large']) at.lengths.set(`${base}__network__/${FILES[name].sha256}`, FILES[name].bytes);
  await weigh();
  const sought = () => at.asked.filter(key => key.includes(FILES.large.sha256)).length, before = sought();
  await weigh();
  assert.deepEqual(said, [[FILES.large.bytes, false], [0, true], [0, false]], 'and the page is told of a change alone');
  // A deal that is looked back at then has it at once.
  await it.lookBack();
  assert.deepEqual([sought(), it.back], [before, 'ready']);
  it.networks.stop();
});

test('where the opponents or your tips have the large network already it is one and the same for a deal that is looked back at, and stays when that is closed', async t => {
  for (const needs of [{ opponent: 'gross' }, { tips: 'wunsch' }, { opponent: 'einfach', tips: 'immer' }]) for (const plan of [{}, ON_ITS_WAY, DOES_NOT_COME]) {
    const at = device(t), it = await open(t, { ...needs, plans: { large: [plan, {}] } }), before = [it.made.length, it.networks.large.status], searched = at.asked.length;
    it.networks.lookBack(true);
    assert.deepEqual([it.networks.review, it.networks.review === it.networks.large.status], [before[1], true], 'at once');
    await settled();
    assert.deepEqual([it.made.length, at.asked.length], [before[0], searched], 'nothing is sought or loaded for it');
    // Whoever has none may try it once more.
    if (plan === DOES_NOT_COME) { it.networks.bring(); await settled(); assert.deepEqual([it.back, it.made.length], ['ready', before[0] + 1]); }
    await it.lookBack(false);
    assert.deepEqual([it.back, it.alive.includes('large')], ['off', true]);
    // What was chosen meanwhile, in another window, changes nothing for the deal that is open.
    await it.lookBack();
    await it.choose({ opponent: 'einfach', tips: 'aus' });
    assert.equal(it.alive.includes('large'), true);
    await it.lookBack(false);
    assert.deepEqual(it.alive, []);
    it.networks.stop();
    t.mock.restoreAll();
  }
});

test('whoever has asked for the large network and closes the deal meanwhile has it all the same: it comes to its end, and is let go of', async t => {
  const at = device(t), it = await open(t, { plans: { large: [ON_ITS_WAY, DOES_NOT_COME, ON_ITS_WAY] } });
  await it.lookBack();
  it.networks.bring();
  await settled();
  await it.lookBack(false);
  assert.deepEqual([it.back, it.alive], ['off', ['large', 'network']], 'it goes on');
  await it.lookBack();
  assert.deepEqual([it.back, it.networks.review.part], ['loading', .5], 'and with the next deal one sees how far it is');
  await it.lookBack(false);
  it.worker('large').say({ ready: true });
  assert.deepEqual([it.alive, it.networks.large.status.state], [['network'], 'off'], 'it is on the device, which is all that was needed');
  // Where it fails meanwhile, it is tried again with the connection.
  await it.lookBack();
  assert.equal(it.back, OFFERED);
  it.networks.bring();
  await it.lookBack(false);
  assert.equal(it.networks.large.status.state, 'failed');
  it.networks.retry();
  await settled();
  assert.equal(it.networks.large.status.state, 'loading');
  await it.lookBack();
  assert.equal(it.back, 'loading');
  it.networks.stop();
  assert.deepEqual([it.alive, it.clock.timers], [[], 0]);
  assert.equal(await at.noted(), 'network');
});

test('the table goes first here too, a deal that is closed before anything is known of the device loads nothing, and a press that comes too late neither', async t => {
  device(t, { has: ['large'] });
  const it = await open(t, { plans: { network: [ON_ITS_WAY], large: [ON_ITS_WAY] } });
  await it.lookBack();
  assert.deepEqual([it.made.map(({ name }) => name), it.back, it.networks.review.part], [['network'], 'loading', 0]);
  it.worker('network').say({ ready: true });
  await settled();
  assert.deepEqual([it.alive, it.networks.review.part], [['large', 'network'], .5]);
  await it.lookBack(false);
  it.networks.bring();
  // Nor does it begin after the small one for a deal that is closed by then.
  const slow = await open(t, { plans: { network: [ON_ITS_WAY] } });
  await slow.lookBack();
  await slow.lookBack(false);
  slow.worker('network').say({ ready: true });
  await settled();
  assert.deepEqual(slow.alive, ['network']);
  slow.networks.stop();
  for (const end of [() => it.networks.lookBack(false), () => it.networks.stop()]) {
    it.networks.lookBack(true);
    end();
    await settled();
    assert.deepEqual([it.back, it.alive.includes('large')], ['off', false]);
  }
});

test('a page that was closed as the large network got ready for a deal does not load it by itself for the next one, but as soon as somebody wants that', async t => {
  device(t, { has: ['large'] });
  const site = browser(), first = await open(t, { opponent: 'einfach', site, plans: { large: [GETS_READY] } });
  await first.lookBack();
  assert.equal(wasCutOff(site.window()), true);
  // The page is closed here without a word, and opened again.
  for (const worker of first.made) worker.terminate();
  const next = await open(t, { opponent: 'einfach', site });
  for (let deal = 0; deal < 2; deal++) {
    await next.lookBack();
    assert.deepEqual([next.back, next.alive, wasCutOff(site.window())], ['given up', [], true]);
    await next.lookBack(false);
  }
  await next.lookBack();
  next.networks.bring();
  await settled();
  assert.deepEqual([next.back, next.alive, wasCutOff(site.window())], ['ready', ['large'], false]);
  next.networks.stop();
});

test('every network that is used here is noted for the service worker, once it is there, and what the version before has noted is understood', async t => {
  const kept = globalThis.caches = cacheStorage();
  t.after(() => { delete globalThis.caches; });
  const noted = async () => { await settled(); return (await (await kept.open(CACHE)).match(NOTE))?.text(); };
  const it = await open(t, { plans: { network: [ON_ITS_WAY], large: [ON_ITS_WAY, DOES_NOT_COME] } });
  assert.equal(await noted(), 'network', 'without any the small one is brought along, as ever');
  it.worker('network').say({ ready: true });
  await it.choose({ tips: 'wunsch' });
  assert.equal(await noted(), 'network', 'the large one is on its way');
  it.worker('large').say({ ready: true });
  assert.equal(await noted(), 'network large');
  it.networks.stop();
  assert.equal(await noted(), 'network large', 'a page that is left needs the same the next time');
  t.mock.restoreAll();
  // At the next start one of them does not come. It is as much used as before.
  const next = await open(t, { tips: 'wunsch', plans: { large: [DOES_NOT_COME] } });
  assert.deepEqual([next.stands, await noted()], [['ready', 'failed'], 'network large']);
  for (const [part, wanted] of [[{ opponent: 'einfach' }, 'large'], [{ tips: 'aus' }, ''], [{ opponent: 'gross' }, 'large'], [{ tips: 'immer' }, 'large'], [{ opponent: 'klein' }, 'network large'], [{ tips: 'aus' }, 'network']]) {
    await next.choose(part);
    assert.equal(await noted(), wanted, JSON.stringify(next.settings));
  }
  next.networks.stop();
  t.mock.restoreAll();
  // One name alone is what the version before this one has noted.
  await (await kept.open(CACHE)).put(NOTE, new Response('large'));
  const old = await open(t, { tips: 'wunsch', plans: { network: [ON_ITS_WAY], large: [ON_ITS_WAY] } });
  assert.equal(await noted(), 'large');
  old.worker('network').say({ ready: true });
  assert.equal(await noted(), 'network large');
  old.networks.stop();
  t.mock.restoreAll();
  // One for which this phone has no room is brought along by no new version, until somebody chooses it again and it is there.
  const site = browser();
  site.records.set('schafkopf.starting.v1', 'yes');
  const without = await open(t, { tips: 'wunsch', site });
  assert.deepEqual([without.stands, await noted()], [['ready', 'given up'], 'network']);
  await without.choose({ tips: 'immer' });
  assert.deepEqual([without.stands, await noted()], [['ready', 'ready'], 'network large']);
  without.networks.stop();
});

/** The first open move, where the small network is for the last: so one sees whose word a tip is. */
const first = open => open.indexOf(1);
/** An evening against these opponents, in which you say no or play your first card as soon as you may; every move with its time, and every tip. */
async function evening(t, { opponent, tips, large = {}, during = () => {} }) {
  t.mock.method(Math, 'random', chance(5));
  const seen = [], moves = [], gives = { onStatus() {} }, it = page(t, { opponent, tips, plans: { network: [{ ms: 60 }], large: [{ ms: 60, rate: first, ...large }, { rate: first }, { rate: first }] }, onChange: () => gives.onStatus() });
  Object.defineProperty(gives, 'status', { get: () => it.networks.tips });
  gives.answer = (asked, how) => it.networks.large.answer(asked, how);
  it.networks.serve();
  await settled();
  const player = opponents(() => it.settings.opponent, { gross: strong(adviceFrom({ network: it.networks.large, reckoner: new MadeUpReckoner(leaves) })), klein: helped(it.networks.small) });
  const table = await sitDown(it.clock, { players: [null, player, player, player], network: gives, tips, pace: 'flott', random: chance(3), Deal, onTip: tip => { if (tip) seen.push(tip); } });
  let known = '';
  for (let ms = 0; ms < 120_000; ms += 20) {
    const { choices, stage } = table.state;
    if (stage === 'bill') table.session.next();
    // You take a second at most for your own, and once a good while, but not over a Kontra: your time for that waits for a tip.
    const isLost = ms > 2000 && ms < 16_000 && table.state.window === null;
    if (choices.length && ms % 1000 === 0 && !isLost) table.session.choose(choices.includes(32) ? 32 : choices[0]);
    during(it, ms);
    it.clock.pass(20);
    await settled();
    const { deal, moves: all } = table.saved, text = JSON.stringify([deal, all]);
    if (text !== known) moves.push({ at: ms, deal, move: all.at(-1), count: all.length });
    known = text;
  }
  const asked = name => it.made.filter(worker => worker.name === name).flatMap(({ questions }) => questions);
  table.close();
  it.networks.stop();
  // A made-up worker brings its last answer to its end, for nobody.
  it.clock.pass(6000);
  assert.equal(it.clock.timers, 0);
  t.mock.restoreAll();
  return { moves, seen, small: asked('network').length, large: asked('large') };
}

for (const opponent of ['klein', 'einfach']) test(`with tips the table plays the same moves at the same times as without, whatever becomes of the large network, and every tip is that one's: ${opponent}`, async t => {
  const without = await evening(t, { opponent, tips: 'aus' }), states = new Set();
  assert.ok(without.moves.length > 60 && without.large.length === 0 && (opponent === 'klein' ? without.small > 40 : without.small === 0), `${without.moves.length} moves`);
  const isAt = at => (it, ms) => { if (ms === at) it.worker('large').onerror({ message: 'the script is gone' }); };
  for (const [name, large, during, least] of [
    ['quick', {}, undefined, 20], ['slow', { ms: 600 }, undefined, 5], ['too late', { ms: 5300 }, undefined, 0], ['silent', { rate: () => null }, undefined, 0], ['with errors', { rate: () => new Error('no memory') }, undefined, 0],
    ['on its way', ON_ITS_WAY, undefined, 0], ['not there', DOES_NOT_COME, undefined, 0], ['gone in the middle', {}, isAt(20_000), 5],
    ['let go of and brought back', {}, (it, ms) => { if (ms === 20_000 || ms === 30_000) { it.settings.tips = ms === 20_000 ? 'aus' : 'immer'; it.networks.serve(ms === 30_000); } }, 10],
  ]) {
    const { moves, seen, small } = await evening(t, { opponent, tips: 'immer', large, during });
    assert.deepEqual([moves, small], [without.moves, without.small], name);
    const there = seen.filter(({ state }) => state === 'there');
    for (const { state, missing } of seen) states.add(`${state} ${missing}`);
    assert.ok(there.length >= least, `${name}: ${there.length} tips`);
    // It is for the first open move, and the small one for the last.
    for (const { advice } of there) assert.equal(advice.alone, Math.min(...advice.shares.map(({ move }) => move)), name);
  }
  for (const state of ['there null', 'none loading', 'none failed', 'none late']) assert.ok(states.has(state), `${state} has come up: ${[...states]}`);
});

test('against the strong opponents one worker has the questions of both, and a tip is what they would do', async t => {
  const { seen, small, large } = await evening(t, { opponent: 'gross', tips: 'immer' }), there = seen.filter(({ state }) => state === 'there');
  assert.ok(there.length > 20 && large.length > 60 && small === 0, `${there.length} tips, ${large.length} questions`);
  for (const { advice } of there) assert.equal(advice.alone, Math.min(...advice.shares.map(({ move }) => move)));
});

test('in whatever order you choose, look back, networks come, fail and are gone, there is each at most once, none that nobody needs, and no tip without the large one', async t => {
  const seen = new Set(), backs = new Set();
  for (let round = 1; round <= 200; round++) {
    const random = chance(round), pick = list => list[Math.floor(random() * list.length)], plan = () => Array.from({ length: 12 }, () => pick([{}, ON_ITS_WAY, GETS_READY, DOES_NOT_COME]));
    device(t, { has: pick([[], [], ['large'], ['network']]) });
    const it = await open(t, { opponent: pick(['gross', 'klein', 'einfach']), tips: pick(['aus', 'wunsch', 'immer']), plans: { network: plan(), large: plan() } });
    // `isAsked`: somebody has wanted the large one for a deal, and it has not come yet.
    let isOpen = false, isAsked = false;
    for (let step = 0; step < 25; step++) {
      await pick([
        () => it.choose({ opponent: pick(['gross', 'klein', 'einfach']) }), () => it.choose({ tips: pick(['aus', 'wunsch', 'immer']) }), () => it.networks.retry(), () => it.clock.pass(pick([1000, 40_000, 100_000])),
        () => { it.isHidden = !it.isHidden; it.networks.seen(); }, () => it.worker(pick(['network', 'large']))?.say(pick([{ loading: 1 }, { ready: true }, { failed: 'no memory' }])),
        () => { isOpen = !isOpen; it.networks.lookBack(isOpen); }, () => { isOpen = true; it.networks.lookBack(isOpen); }, () => { isAsked ||= isOpen; it.networks.bring(); }, () => { isAsked = false; it.networks.leave(); },
      ])();
      await settled();
      // It is there, or was and has been let go of, unless it still waits for the small one.
      if (it.networks.large.status.state === 'ready' || it.networks.large.status.state === 'off' && it.networks.small.status.state !== 'loading') isAsked = false;
      const { state: back, size } = it.networks.review;
      const { settings: { opponent, tips }, networks: { small, large } } = it, isChosen = opponent === 'gross' || tips !== 'aus', needed = [...isChosen || isOpen && !size || isAsked ? ['large'] : [], ...opponent === 'klein' ? ['network'] : []], how = `round ${round}, step ${step}, ${opponent}, ${tips}, ${isOpen ? back : 'closed'}`;
      assert.ok(new Set(it.alive).size === it.alive.length && it.alive.every(name => needed.includes(name)), `${how}: ${it.alive}`);
      // What is needed is there, on its way or known to have failed; the large one may wait for the small one alone.
      if (needed.includes('network')) assert.notEqual(small.status.state, 'off', how);
      if (needed.includes('large') && large.status.state === 'off') assert.ok(small.status.state === 'loading' && [it.networks.table, it.networks.tips, it.networks.review].some(({ state }) => state === 'loading'), how);
      assert.equal(it.networks.tips.state === 'off', tips === 'aus', how);
      assert.equal(it.networks.tips.state === 'ready', tips !== 'aus' && large.status.state === 'ready', how);
      if (opponent === 'gross' && tips !== 'aus') assert.equal(it.networks.table.state, it.networks.tips.state, how);
      // For a deal it stands as for tips, or is on offer, and nothing at all is said without one.
      assert.deepEqual([back === 'off' && !size, back === 'ready', Boolean(size)], [!isOpen, isOpen && large.status.state === 'ready', isOpen && !isChosen && large.status.state === 'off' && back !== 'loading'], how);
      if (isOpen) backs.add(it.back);
      assert.equal(wasCutOff(it.site.window()) && !it.isHidden, large.status.state === 'loading' && large.status.part === 1 && !it.isHidden, how);
      assert.deepEqual(it.told, it.all, `${how}: the page has been told how it stands`);
      seen.add(it.stands.join());
    }
    it.networks.stop();
    assert.equal(it.clock.timers, 0);
    t.mock.restoreAll();
  }
  assert.ok(seen.size > 12 && backs.size === 4, [...seen, ...backs].join(' '));
});
