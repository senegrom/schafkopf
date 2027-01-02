import assert from 'node:assert/strict';
import test from 'node:test';
import { SETS } from '../src/cards/sets.js';
import { readSettings, RULES, SETTINGS_KEY, writeSettings } from '../src/lib/settings.js';
import { SAVE_KEY, Store } from '../src/lib/store.js';
import { browser } from './fixtures/storage.js';

const record = (moves = [], more = {}) => ({ format: 1, rules: RULES, deal: 3, seat: 2, totals: [-80, 120, -220, 180], cards: Array.from({ length: 32 }, (_, card) => card), moves, ...more });

/** A window with its store, and what it was told. */
function open(storage) {
  const told = [], store = new Store(storage, { conflict: () => told.push('conflict'), warning: () => told.push('warning') });
  storage?.listeners?.push(event => store.changed(event));
  return { store, told };
}
const saved = ({ records }) => JSON.parse(records.get(SAVE_KEY) ?? 'null');

test('what was saved is read again, and a first visit finds nothing', () => {
  const site = browser(), { store, told } = open(site.window());
  assert.equal(store.read(), null);
  store.save(record([33, 32]));
  assert.deepEqual(open(site.window()).store.read(), record([33, 32]));
  assert.deepEqual([told, store.newer], [[], false]);
  for (const [deal, seat] of [[1, 0], [2, 3], [3, 2], [4, 1]]) {
    store.save(record([], { deal, seat, totals: [0, 0, 0, 0] }));
    const { deal: again, seat: place, totals } = open(site.window()).store.read();
    assert.deepEqual([again, place, totals], [deal, seat, [0, 0, 0, 0]]);
  }
});

test('a second window takes the game over with its first move, and the first one stops at once and writes no more', () => {
  const site = browser(), first = open(site.window());
  first.store.read();
  first.store.save(record([33]));
  const second = open(site.window());
  assert.deepEqual(second.store.read(), record([33]));
  assert.deepEqual(first.told, [], 'looking takes nothing');
  second.store.save(record([33, 32]));
  assert.deepEqual([first.told, second.told], [['conflict'], []]);
  first.store.save(record([33, 33]));
  second.store.save(record([33, 32, 32]));
  assert.deepEqual([saved(site), first.told], [record([33, 32, 32]), ['conflict']], 'said once');
  // "Hier weiterspielen": the same window reads what the other one has made of the game, and now that one stops.
  assert.deepEqual(first.store.read(), record([33, 32, 32]));
  first.store.save(record([33, 32, 32, 32]));
  assert.deepEqual([saved(site).moves, first.told, second.told], [[33, 32, 32, 32], ['conflict'], ['conflict']]);
});

test('a window that is asked to go on takes the game at once, before it has made a move, and as often as it is asked', () => {
  const site = browser(), first = open(site.window()), second = open(site.window());
  first.store.read();
  first.store.save(record([33]));
  second.store.read();
  second.store.save(record([33, 32]));
  assert.deepEqual([first.told, second.told], [['conflict'], []]);
  first.store.take();
  assert.deepEqual(second.told, ['conflict'], 'the other one stops');
  second.store.save(record([33, 32, 32]));
  assert.deepEqual(first.store.read(), record([33, 32]), 'and makes no move any more');
  second.store.take();
  assert.deepEqual([first.told, second.store.read()], [['conflict', 'conflict'], record([33, 32])], 'there and back without a move');
  second.store.save(record([33, 32, 32]));
  assert.deepEqual([saved(site).moves, second.told], [[33, 32, 32], ['conflict']]);
});

test('there is nothing to take without a record, from a newer version, or where nothing is kept', () => {
  const site = browser(), { store } = open(site.window()), newer = JSON.stringify(record([], { format: 2 }));
  store.take();
  assert.equal(site.records.size, 0);
  site.records.set(SAVE_KEY, newer);
  store.take();
  assert.equal(site.records.get(SAVE_KEY), newer);
  const refuse = () => { throw new Error('SecurityError'); };
  for (const storage of [null, { getItem: refuse, setItem: refuse }]) assert.doesNotThrow(() => open(storage).store.take());
});

test('a window that heard nothing of the other one finds it out before it writes', () => {
  const site = browser(), deaf = open({ ...site.window(), listeners: null }), other = open(site.window());
  deaf.store.read();
  deaf.store.save(record([33]));
  other.store.read();
  other.store.save(record([33, 32]));
  assert.deepEqual(deaf.told, []);
  deaf.store.save(record([33, 33]));
  assert.deepEqual([deaf.told, saved(site).moves], [['conflict'], [33, 32]]);
});

test('news of other records, of the same text, or before this window has read and after it was closed mean nothing', () => {
  const site = browser(), { store, told } = open(site.window()), other = site.window();
  other.setItem(SAVE_KEY, JSON.stringify(record()));
  store.read();
  other.setItem(SETTINGS_KEY, '{}');
  other.setItem(SAVE_KEY, JSON.stringify(record()));
  assert.deepEqual(told, []);
  store.close();
  other.setItem(SAVE_KEY, JSON.stringify(record([33])));
  store.save(record([32]));
  assert.deepEqual([told, saved(site).moves], [[], [33]]);
});

test('the site\'s data deleted in the middle of a game stop it like another window', () => {
  const site = browser(), { store, told } = open(site.window());
  store.read();
  store.save(record([33]));
  site.clear();
  assert.deepEqual(told, ['conflict']);
  store.save(record([33, 32]));
  assert.equal(site.records.size, 0, 'and do not come back');
});

test('without storage, or where it refuses, the game goes on unsaved and says so', () => {
  const none = open(null);
  assert.equal(none.store.read(), null);
  none.store.save(record());
  none.store.changed({ key: SAVE_KEY });
  assert.deepEqual(none.told, ['warning']);
  const refuse = () => { throw new Error('SecurityError'); };
  const shut = open({ getItem: refuse, setItem: refuse });
  assert.equal(shut.store.read(), null);
  assert.doesNotThrow(() => shut.store.save(record()));
  assert.deepEqual(shut.told, ['warning']);
  // Full, and then with room again: what is played after that is saved.
  const site = browser(), storage = site.window(), full = open(storage), { setItem } = storage;
  full.store.read();
  storage.setItem = refuse;
  full.store.save(record([33]));
  assert.deepEqual([full.told, saved(site)], [['warning'], null]);
  storage.setItem = setItem;
  full.store.save(record([33, 32]));
  assert.deepEqual([full.told, saved(site).moves], [['warning'], [33, 32]]);
  // Taken away in the middle.
  storage.getItem = refuse;
  full.store.changed({ key: SAVE_KEY });
  assert.deepEqual(full.told, ['warning', 'warning']);
  full.store.save(record([33, 32, 32]));
  assert.deepEqual([full.told, saved(site).moves], [['warning', 'warning', 'warning'], [33, 32]]);
});

test('the record of a newer version is left alone, and the page can tell', () => {
  const site = browser(), storage = site.window(), newer = JSON.stringify({ format: 2, evening: 'unknown' });
  storage.setItem(SAVE_KEY, newer);
  const { store, told } = open(storage);
  assert.equal(store.read(), null);
  assert.deepEqual([store.newer, told], [true, ['warning']]);
  store.save(record([33]));
  assert.equal(site.records.get(SAVE_KEY), newer);
  // Once that version has gone and the record with it, this one saves again.
  site.records.delete(SAVE_KEY);
  assert.equal(store.read(), null);
  store.save(record([33]));
  assert.deepEqual([store.newer, saved(site).moves], [false, [33]]);
});

test('a record no evening can go on from is none, and the next one takes its place', () => {
  const broken = ['', 'null', '7', '"x"', '[]', '{', '{}', JSON.stringify(record([], { format: 0 })), ...[
    { deal: 0 }, { deal: 1.5 }, { deal: '3' }, { seat: 4 }, { seat: -1 }, { seat: null }, { totals: [0, 0, 0] }, { totals: [0, 0, 0, '0'] }, { totals: [0, 0, 0, null] }, { totals: 'none' },
  ].map(more => JSON.stringify(record([], more)))];
  for (const text of broken) {
    const site = browser(), storage = site.window();
    storage.setItem(SAVE_KEY, text);
    const { store, told } = open(storage);
    assert.equal(store.read(), null, text);
    store.save(record([33]));
    assert.deepEqual([saved(site).moves, told], [[33], []], text);
  }
  // The engine judges cards and moves, so what is wrong with them comes through.
  const site = browser(), storage = site.window();
  storage.setItem(SAVE_KEY, JSON.stringify(record('no moves', { cards: null })));
  assert.deepEqual(open(storage).store.read().totals, record().totals);
});

test('the rules are those of RULES.md: Kontra, a Re also by the partner, none of the extra games, and its prices', () => {
  assert.deepEqual(RULES, { farbwenz: false, geier: false, kontra: true, partnerRe: true, klopfen: false, ruf: 20, solo: 50, extra: 10 });
});

const [CARDS, OTHERS] = SETS.map(set => set.id);

test('the settings begin at a normal pace with two taps, the first set of cards, the opponents in the middle and no help, and each is read by itself', () => {
  const read = text => {
    const storage = browser().window();
    if (text !== undefined) storage.setItem(SETTINGS_KEY, text);
    const { rules, ...settings } = readSettings(storage);
    assert.equal(rules, RULES, 'the rules are no setting');
    return settings;
  };
  const normal = { pace: 'normal', twice: true, cards: CARDS, opponent: 'klein', tips: 'aus', shares: false, tally: false, offered: 0, offeredIn: null, realTips: null };
  for (const text of [undefined, '', '{', 'null', '7', '[]', '{}', '{"pace":"quick","twice":1,"cards":0}', '{"cards":"a set that is no more"}', '{"rules":{"klopfen":true}}']) assert.deepEqual(read(text), normal, text);
  assert.deepEqual(read('{"pace":"flott"}'), { ...normal, pace: 'flott' });
  assert.deepEqual(read('{"pace":4,"twice":false}'), { ...normal, twice: false });
  for (const opponent of ['gross', 'klein', 'einfach']) assert.deepEqual(read(JSON.stringify({ opponent })), { ...normal, opponent });
  // What earlier versions called strong is the small network, and nobody is sent the large one who has not chosen it.
  for (const opponent of ['stark', 'mittel', 'large', true, null]) assert.deepEqual(read(JSON.stringify({ opponent })), normal, opponent);
  for (const tips of ['warnen', 'wunsch', 'immer', 'aus']) assert.deepEqual(read(JSON.stringify({ tips })), { ...normal, tips });
  // A choice that only a later version has is none here.
  for (const text of ['{"tips":"warn"}', '{"tips":true}', '{"shares":"true"}', '{"shares":1}', '{"tally":"an"}', '{"tally":1}', '{"offered":-1}', '{"offered":1.5}', '{"offered":"2"}', '{"offered":null}', '{"offered":1e99}', '{"realTips":"an"}', '{"offeredIn":"2"}', '{"offeredIn":2.5}']) assert.deepEqual(read(text), normal, text);
  assert.deepEqual(read('{"shares":true,"tips":"immer","offered":3}'), { ...normal, tips: 'immer', shares: true, offered: 3 });
  for (const realTips of [true, false]) assert.deepEqual(read(JSON.stringify({ realTips })), { ...normal, realTips }, 'those at the real table are chosen for there alone');
  assert.deepEqual(read('{"offered":1,"offeredIn":12}'), { ...normal, offered: 1, offeredIn: 12 });
  assert.deepEqual(read(`{"pace":"ruhig","twice":false,"cards":"${OTHERS}","opponent":"einfach"}`), { ...normal, pace: 'ruhig', twice: false, cards: OTHERS, opponent: 'einfach' });
  assert.deepEqual(readSettings(null), { ...normal, rules: RULES });
  assert.deepEqual(readSettings({ getItem() { throw new Error('denied'); } }), { ...normal, rules: RULES });
});

test('only what the player has chosen is written, over what another window or a newer version has set', () => {
  const site = browser(), one = site.window(), other = site.window(), kept = () => JSON.parse(site.records.get(SETTINGS_KEY));
  assert.equal(writeSettings(one, { pace: 'flott' }), true);
  assert.deepEqual(kept(), { pace: 'flott' }, 'nobody has chosen the cards, so another first set would be his');
  writeSettings(other, { cards: OTHERS });
  writeSettings(one, { twice: false });
  assert.deepEqual(kept(), { pace: 'flott', cards: OTHERS, twice: false });
  one.setItem(SETTINGS_KEY, JSON.stringify({ ...kept(), another: 'setting' }));
  writeSettings(one, { twice: true });
  assert.deepEqual(kept(), { pace: 'flott', cards: OTHERS, twice: true, another: 'setting' });
  writeSettings(one, { opponent: 'einfach' });
  assert.deepEqual([kept().opponent, readSettings(other).opponent], ['einfach', 'einfach']);
  writeSettings(other, { tips: 'wunsch' });
  writeSettings(one, { offered: 2 });
  assert.deepEqual(kept(), { pace: 'flott', cards: OTHERS, twice: true, another: 'setting', opponent: 'einfach', tips: 'wunsch', offered: 2 });
});

test('settings that cannot be written break nothing, and the page is told', () => {
  const site = browser(), storage = site.window(), { setItem } = storage;
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(writeSettings(storage, { twice: false }), false);
  storage.setItem = setItem;
  storage.setItem(SETTINGS_KEY, '{');
  assert.equal(writeSettings(storage, { twice: false }), true);
  assert.deepEqual(JSON.parse(site.records.get(SETTINGS_KEY)), { twice: false });
  assert.doesNotThrow(() => writeSettings(null, { twice: false }));
});
