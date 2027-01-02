import assert from 'node:assert/strict';
import test from 'node:test';
import { Deals, DEALS_KEY, REAL_DEALS_KEY } from '../src/lib/deals.js';
import { REAL_KEY } from '../src/lib/real.js';
import { RULES } from '../src/lib/settings.js';
import { SAVE_KEY, Store } from '../src/lib/store.js';
import { sitDownAt } from './fixtures/real-game.js';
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

test('what two windows find in the same deal is kept together: whoever stops early takes nothing from whoever came further', () => {
  const step = (like, more = {}) => ({ like, move: like && 33, by: like && 'ki', shares: like ? [[33, 990]] : [], game: [], reached: null, costs: null, ...more }), none = step(null), of = (...steps) => ({ net: 'x', steps });
  const meet = (before, now) => { const site = browser(), [one, other] = [new Deals(site.window()), new Deals(site.window())]; one.add(kept(1)); other.found(kept(1), before); one.found(kept(1), now); return other.all()[0].found; };
  const whole = of(step('same', { costs: [] }), step('far', { costs: [[7, 12]], reached: [[7, 60, 20, 4]] }), step('same'));
  assert.deepEqual(meet(whole, of(step('same', { costs: [] }), step('other'), none)), whole);
  assert.deepEqual(meet(of(step('same', { costs: [] }), step('other'), none), whole), whole, 'and the other way round');
  // Each has something that the other has not.
  const open = [[7, 61, 20, 4]];
  assert.deepEqual(meet(of(none, step('other', { costs: [[7, 0]] })), of({ ...none, reached: open }, step('other', { reached: open }))), of({ ...none, reached: open }, step('other', { costs: [[7, 0]], reached: open })));
  assert.deepEqual(meet(of(step('other', { reached: open })), of(step('far', { costs: [[7, 5]] }))), of(step('far', { costs: [[7, 5]], reached: open })));
  // Where the points come from may have been looked for in either window, and is no reason to take the one for the other.
  const dear = more => step('far', { costs: [[7, 12]], ...more }), often = [[7, 320, 0]];
  for (const [before, now] of [[dear({ often, only: [] }), dear()], [dear(), dear({ often, only: [] })], [dear({ often, only: null }), dear({ often, only: [] })], [dear({ often, only: [] }), dear({ often: null, only: null })]]) assert.deepEqual(meet(of(before), of(now)), of(dear({ often, only: [] })));
  // What another KI has said, or what cannot be read, is no part of it.
  for (const before of [{ ...whole, net: 'y' }, of(none), { net: 'x' }, 5]) assert.deepEqual(meet(before, of(none, step('other'), none)), of(none, step('other'), none));
});

test('where there is no room for all that was found the oldest deals stay without it, for it can be found again', () => {
  const site = browser(), deals = new Deals(site.window()), all = [1, 2, 3, 4, 5];
  for (const n of all) deals.add(kept(n));
  deals.found(kept(2), found('far'));
  const { length } = site.records.get(DEALS_KEY);
  site.room = DEALS_KEY.length + length;
  deals.found(kept(5), found('far'));
  const likes = () => deals.all().map(({ found }) => found?.steps[0].like);
  assert.deepEqual(likes(), [undefined, undefined, undefined, undefined, 'far']);
  // One that is older than all that have something takes nothing from them.
  deals.found(kept(1), found('far'));
  assert.deepEqual(likes(), [undefined, undefined, undefined, undefined, 'far']);
  site.room += 2 * (length - JSON.stringify(all.map(n => kept(n))).length);
  for (const n of [4, 3, 2]) deals.found(kept(n), found('far'));
  assert.deepEqual(likes(), [undefined, undefined, 'far', 'far', 'far'], 'as many as there is room for, the newest');
  // No deal goes for what was found in it, and a new one comes first.
  deals.add(kept(6));
  assert.deepEqual([numbers(deals), likes().at(-1), likes().slice(0, 3)], [[...all, 6], undefined, [undefined, undefined, undefined]]);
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

// ---- Those of the real table.
const HAND = [0, 1, 2, 3, 4, 5, 6, 7], ENTRIES = [{ place: 1, move: 33 }, { place: null, move: 32 }, { place: 1, move: 35 }], TOLD = { declarer: 1, kind: 'ruf', partner: 2, points: 48, runs: 0, tout: false, schwarz: false, all: null, kontra: true, re: false };
const there = (n, more = {}) => ({ name: `${n}-1000`, deal: n, seat: n % 4, hand: HAND, entries: ENTRIES, told: null, paid: 10 * n, tipped: false, found: null, ...more });

test('the deals of the real table have a list of their own, each of them its own place there, and one that goes on after all is taken out', () => {
  const site = browser(), storage = site.window(), own = new Deals(storage), real = new Deals(storage, REAL_DEALS_KEY);
  own.add(kept(1));
  for (const n of [1, 2, 3]) real.add(there(n));
  real.found(there(2), found('far'));
  // The same once more changes nothing; put right it is another one in its place, in which nothing is found yet.
  real.add(there(2));
  assert.deepEqual(real.all(), [there(1), there(2, { found: found('far') }), there(3)]);
  const right = there(2, { entries: ENTRIES.slice(0, 2) });
  real.add(right);
  assert.deepEqual(real.all(), [there(1), right, there(3)]);
  // What was found in it as it was before comes too late.
  real.found(there(2), found('far'));
  assert.deepEqual(real.all()[1], right);
  real.billed('2-1000', TOLD, 50);
  assert.equal(real.all()[1].told, null, 'a deal that was told to its end has the bill of the engine');
  real.add(there(3, { told: TOLD }));
  real.billed('3-1000', { ...TOLD, points: 70 }, -20);
  assert.deepEqual(real.all()[2], there(3, { told: { ...TOLD, points: 70 }, paid: -20 }));
  real.drop('2-1000');
  real.drop('9-1000');
  assert.deepEqual([numbers(real), numbers(own)], [[1, 3], [1]]);
  for (let n = 4; n <= 70; n += 1) real.add(there(n));
  assert.deepEqual([numbers(real).length, numbers(real)[0], numbers(real).at(-1), numbers(own)], [60, 11, 70, [1]]);
});

test('one of them that cannot be read costs only itself', () => {
  for (const more of [{ name: 7 }, { deal: 0 }, { seat: 4 }, { hand: HAND.slice(1) }, { hand: [0, 0, 1, 2, 3, 4, 5, 6] }, { hand: null }, { entries: null }, { entries: [{ place: 4, move: 3 }] }, { entries: [{ place: 1 }] }, { entries: [null] }, { entries: [{ place: 1, move: -1 }] },
    { paid: null }, { told: 'x' }, { told: {} }, { told: { ...TOLD, declarer: null } }, { told: { ...TOLD, partner: 7 } }, { told: { ...TOLD, points: 121 } }]) {
    const storage = browser().window(), real = new Deals(storage, REAL_DEALS_KEY);
    storage.setItem(REAL_DEALS_KEY, JSON.stringify([there(1), there(2, more), there(3)]));
    assert.deepEqual(numbers(real), [1, 3], JSON.stringify(more));
  }
  // Nor is a deal of the other table one of these.
  const storage = browser().window();
  storage.setItem(REAL_DEALS_KEY, JSON.stringify([kept(1), there(2)]));
  storage.setItem(DEALS_KEY, JSON.stringify([kept(1), there(2)]));
  assert.deepEqual([numbers(new Deals(storage, REAL_DEALS_KEY)), numbers(new Deals(storage))], [[2], [1]]);
});

test('where the browser keeps nothing, or has no room, the last one of the real table is there all the same as long as the page is', () => {
  const refuse = () => { throw new Error('SecurityError'); };
  for (const storage of [null, { getItem: refuse, setItem: refuse, removeItem: refuse }, browser({ room: 10 }).window()]) {
    const real = new Deals(storage, REAL_DEALS_KEY);
    real.add(there(1));
    real.add(there(2));
    assert.deepEqual(real.all(), [there(2)]);
    const found = { net: 'one', steps: [] };
    real.found(there(1), found);
    real.found(there(2), found);
    assert.deepEqual(real.all(), [{ ...there(2), found }], 'with what was found in it');
    real.drop('2-1000');
    assert.deepEqual(real.all(), []);
  }
});

test('the evenings come first, at either table, and both lists of deals give way to them, the oldest first', () => {
  const site = browser({ room: 9000 }), storage = site.window(), [own, real] = [new Deals(storage), new Deals(storage, REAL_DEALS_KEY)], { store, told } = open(storage);
  for (let n = 1; n <= 12; n += 1) { own.add(kept(n)); real.add(there(n)); }
  assert.deepEqual([numbers(own).length, numbers(real).length], [12, 12]);
  site.room = [...site.records].reduce((sum, [key, text]) => sum + key.length + text.length, 0) + 20;
  store.save(evening(Array(40).fill(32)));
  assert.deepEqual([JSON.parse(site.records.get(SAVE_KEY)).moves.length, told], [40, []]);
  for (const deals of [own, real]) assert.ok(numbers(deals).length > 3 && numbers(deals).length < 12 && numbers(deals).at(-1) === 12, `${numbers(deals)}`);
  // The bills of the real table and the deal that is told there do the same.
  const page = sitDownAt(storage);
  site.room = [...site.records].reduce((sum, [key, text]) => sum + key.length + text.length, 0);
  page.table.deals(2);
  page.evening.tell('declarer', 1);
  for (const [part, value] of Object.entries(TOLD)) if (value !== null) page.evening.tell(part, value);
  assert.ok(page.evening.write());
  assert.deepEqual([page.kept.dealt.dealer, JSON.parse(site.records.get(REAL_KEY)).bills.length, page.state.isKept, page.evening.state.saved], [2, 1, true, true]);
  for (const deals of [own, real]) assert.equal(numbers(deals).at(-1), 12);
  page.table.dispose();
  page.evening.dispose();
});
