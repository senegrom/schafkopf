import assert from 'node:assert/strict';
import test from 'node:test';
import { Deals, DEALS_KEY } from '../src/lib/deals.js';
import { RULES } from '../src/lib/settings.js';
import { SAVE_KEY, Store } from '../src/lib/store.js';
import { browser } from './fixtures/storage.js';

const CARDS = Array.from({ length: 32 }, (_, card) => card);
/** The nth deal of an evening, and up to the 64th each has other cards. */
const dealt = n => { const cards = CARDS.map((_, at) => (at + n) % 32); return n < 32 ? cards : cards.toReversed(); };
const kept = (n, more = {}) => ({ deal: n, seat: (4 - n % 4) % 4, cards: dealt(n), moves: [33, 32, 32, 32, 34], paid: -20 * n, tipped: false, found: null, ...more });
const found = like => ({ net: 'x', steps: [{ like, move: 33, by: 'ki', shares: [[33, 990]], game: [], hidesSau: false, reached: null }] });
const numbers = deals => deals.all().map(({ deal }) => deal);

test('the deals are kept in the order in which they were played, each once, with what was found in it', () => {
  const site = browser(), deals = new Deals(site.window());
  assert.deepEqual(deals.all(), []);
  for (const n of [1, 2, 3]) deals.add(kept(n));
  assert.deepEqual(deals.all(), [kept(1), kept(2), kept(3)]);
  deals.found(kept(2), found('far'));
  // Loaded again at its bill the page has the same deal once more, and nothing found in it.
  const again = new Deals(site.window());
  again.add(kept(2));
  again.add(kept(3, { tipped: true }));
  assert.deepEqual(again.all(), [kept(1), kept(2, { found: found('far') }), kept(3)]);
  again.found(kept(2), found('same'));
  again.found(kept(7), found('same'));
  assert.deepEqual(deals.all(), [kept(1), kept(2, { found: found('same') }), kept(3)], 'and nothing is found in a deal that is not kept');
});

test('the same number is another deal if it has other cards, as after the evening was begun anew', () => {
  const deals = new Deals(browser().window());
  deals.add(kept(1));
  deals.add(kept(1, { cards: kept(5).cards }));
  assert.deepEqual(numbers(deals), [1, 1]);
});

test('sixty are kept, and the oldest go', () => {
  const site = browser(), deals = new Deals(site.window());
  for (let n = 1; n <= 63; n += 1) deals.add(kept(n));
  assert.equal(new Set(deals.all().map(({ cards }) => cards.join())).size, 60, 'all of them different');
  assert.deepEqual(numbers(deals), Array.from({ length: 60 }, (_, at) => at + 4));
  deals.found(kept(4), found('far'));
  assert.deepEqual([numbers(deals).length, deals.all()[0].found.steps[0].like], [60, 'far']);
  // About as much as sixty deals take that have all been looked at, with sixteen decisions in each: browsers have room for five million characters.
  const steps = Array(16).fill({ like: 'other', move: 21, by: 'counted', shares: Array(8).fill([21, 125]), game: [], hidesSau: false, reached: Array(8).fill([21, 120, -300, 4]) });
  for (const one of deals.all()) deals.found(one, { net: '904600c3960f 12', steps });
  assert.ok(site.records.get(DEALS_KEY).length < 300_000, `${site.records.get(DEALS_KEY).length} characters`);
});

test('two windows lose nothing of each other, whatever they do by turns', () => {
  const site = browser(), [one, other] = [new Deals(site.window()), new Deals(site.window())];
  one.add(kept(1));
  other.add(kept(1));
  other.add(kept(2));
  one.found(kept(1), found('far'));
  other.add(kept(3));
  other.found(kept(2), found('same'));
  one.add(kept(3));
  one.add(kept(4));
  for (const deals of [one, other]) assert.deepEqual(deals.all().map(({ deal, found }) => [deal, found?.steps[0].like]), [[1, 'far'], [2, 'same'], [3, undefined], [4, undefined]]);
});

test('an entry that cannot be read costs only itself, and a record of something else is none', () => {
  const good = [kept(1), kept(2, { found: found('far') })], { cards } = kept(3), broken = [null, 7, 'x', [], {}, ...[
    { deal: 0 }, { deal: '3' }, { deal: 1.5 }, { seat: 4 }, { seat: null }, { cards: null }, { cards: cards.slice(1) }, { cards: [...cards.slice(1), cards[1]] }, { cards: [...cards.slice(1), 32] },
    { cards: cards.map(String) }, { moves: undefined }, { moves: 'none' }, { moves: [33, 59] }, { moves: [33, -1] }, { moves: [33, null] }, { moves: [.5] }, { paid: '20' }, { paid: null },
  ].map(more => kept(3, more))];
  for (const entry of broken) {
    const site = browser(), storage = site.window(), deals = new Deals(storage);
    storage.setItem(DEALS_KEY, JSON.stringify([good[0], entry, good[1]]));
    assert.deepEqual(deals.all(), good, JSON.stringify(entry));
    deals.add(kept(4));
    assert.deepEqual(numbers(deals), [1, 2, 4]);
  }
  for (const text of ['', '{', 'null', '7', '"x"', '{}', '{"length":1}']) {
    const site = browser(), storage = site.window(), deals = new Deals(storage);
    storage.setItem(DEALS_KEY, text);
    assert.deepEqual(deals.all(), [], text);
    deals.found(kept(1), found('far'));
    deals.add(kept(1));
    assert.deepEqual(deals.all(), [kept(1)], text);
  }
  // What an earlier version did not write, or a later one adds, is no fault.
  const storage = browser().window(), deals = new Deals(storage), { tipped: _tipped, found: _found, ...bare } = kept(1);
  storage.setItem(DEALS_KEY, JSON.stringify([bare, kept(2, { note: 'of a later version' })]));
  deals.add(kept(3));
  assert.deepEqual(deals.all(), [kept(1), kept(2, { note: 'of a later version' }), kept(3)]);
});

test('where the browser keeps nothing there are no deals, and nobody is troubled by it', () => {
  const refuse = () => { throw new Error('SecurityError'); };
  for (const storage of [null, { getItem: refuse, setItem: refuse, removeItem: refuse }]) {
    const deals = new Deals(storage);
    deals.add(kept(1));
    deals.found(kept(1), found('far'));
    assert.deepEqual(deals.all(), []);
  }
});

test('where the browser is full the oldest deals go, and what cannot be written leaves all as it was', () => {
  const site = browser({ room: 2000 }), storage = site.window(), deals = new Deals(storage);
  for (let n = 1; n <= 20; n += 1) {
    deals.add(kept(n));
    assert.equal(numbers(deals).at(-1), n, 'the last one is there');
  }
  const last = numbers(deals);
  assert.ok(last.length > 3 && last.length < 12, `${last}`);
  assert.deepEqual(last, last.map((_, at) => 21 - last.length + at), 'and those before it without a gap');
  const text = site.records.get(DEALS_KEY), { setItem } = storage;
  storage.setItem = () => { throw new DOMException('Quota exceeded.', 'QuotaExceededError'); };
  deals.add(kept(21));
  deals.found(kept(20), found('far'));
  assert.equal(site.records.get(DEALS_KEY), text);
  storage.setItem = setItem;
  deals.add(kept(21));
  assert.equal(numbers(deals).at(-1), 21);
});

test('where there is no room for what was found the deals stay without it, for it can be found again', () => {
  const site = browser(), deals = new Deals(site.window()), all = [1, 2, 3, 4, 5];
  for (const n of all) deals.add(kept(n));
  deals.found(kept(2), found('far'));
  const { length } = site.records.get(DEALS_KEY);
  site.room = DEALS_KEY.length + length;
  deals.found(kept(5), found('far'));
  assert.deepEqual(deals.all(), all.map(n => kept(n)));
  deals.found(kept(5), found('far'));
  assert.deepEqual(deals.all().map(({ found }) => found?.steps[0].like), [undefined, undefined, undefined, undefined, 'far'], 'and as soon as there is room again it is kept');
});

// ---- Beside the evening.

const evening = (moves = [], more = {}) => ({ format: 1, rules: RULES, deal: 3, seat: 2, totals: [-80, 120, -220, 180], cards: CARDS, moves, ...more });
/** The store of a window, and what it was told. */
function open(storage) {
  const told = [], store = new Store(storage, { conflict: () => told.push('conflict'), warning: () => told.push('warning') });
  store.read();
  return { store, told };
}

test('the evening is kept wherever there is room for it, and the deals get what is left', () => {
  const site = browser({ room: 2600 }), storage = site.window(), deals = new Deals(storage), { store, told } = open(storage), saved = () => JSON.parse(site.records.get(SAVE_KEY)).moves.length;
  const long = Array(45).fill(32);
  // The deals take all that is left beside the first record of a deal, and it grows with every move.
  store.save(evening());
  for (let n = 1; n <= 20; n += 1) deals.add(kept(n));
  const { length } = numbers(deals);
  for (let moves = 1; moves <= long.length; moves += 1) {
    store.save(evening(long.slice(0, moves)));
    assert.equal(saved(), moves);
  }
  assert.ok(numbers(deals).length < length && numbers(deals).length > 3 && numbers(deals).at(-1) === 20, `${numbers(deals)} of ${length}`);
  assert.deepEqual(told, []);
  // Something else of the same site has grown, and there is room for the evening and nothing more.
  const text = SAVE_KEY + JSON.stringify(evening(long));
  site.room = text.length;
  store.save(evening(long));
  assert.deepEqual([saved(), numbers(deals), told], [45, [], []]);
  // Not even for that: then no deal goes for nothing.
  const other = browser(), full = other.window(), late = open(full);
  for (let n = 1; n <= 2; n += 1) new Deals(full).add(kept(n));
  other.room = text.length - 1;
  assert.ok(other.records.get(DEALS_KEY).length < other.room);
  late.store.save(evening(long));
  assert.deepEqual([other.records.has(SAVE_KEY), numbers(new Deals(full)), late.told], [false, [1, 2], ['warning']]);
});

test('what cannot be read as deals gives its room as well, and a window that has lost the game takes none', () => {
  const site = browser({ room: 1000 }), storage = site.window(), { store, told } = open(storage);
  storage.setItem(DEALS_KEY, 'x'.repeat(900));
  store.save(evening());
  assert.deepEqual([site.records.has(DEALS_KEY), site.records.has(SAVE_KEY), told], [false, true, []]);
  const others = site.window();
  new Deals(others).add(kept(1));
  others.setItem(SAVE_KEY, JSON.stringify(evening([33])));
  store.save(evening([32]));
  assert.deepEqual([told, new Deals(others).all().length], [['conflict'], 1]);
});
