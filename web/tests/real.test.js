import assert from 'node:assert/strict';
import test from 'node:test';
import { REAL } from '../gallery/pictures.js';
import { heardReal } from '../src/lib/heard.js';
import { REAL_KEY, RealEvening, UNTOLD } from '../src/lib/real.js';
import { RULES } from '../src/lib/settings.js';
import { SAVE_KEY } from '../src/lib/store.js';
import { realLine } from '../src/lib/words.de.js';
import { price as engine } from '../src/wasm/schafkopf.js';
import { clockFor } from './fixtures/clock.js';
import './fixtures/engine.js';
import { browser } from './fixtures/storage.js';

const price = told => engine(RULES, told);
/** The evening in one window, which hears of what the others write. `tap` makes several taps, each as the method and what goes with it. */
function open(storage) {
  const shown = [], real = new RealEvening({ price, storage, onChange: state => shown.push(state) });
  storage?.listeners?.push(event => real.changed(event));
  return { real, shown, get state() { return real.state; }, get line() { return realLine(real.state); }, tap(...taps) { for (const [what, ...given] of taps) real[what](...given); return this; } };
}
const kept = ({ records }) => JSON.parse(records.get(REAL_KEY) ?? 'null');
const tells = told => Object.entries(told).map(([part, value]) => ['tell', part, value]);

/** Drüben has played with Rechts and won with 71 Augen, three Laufende and a Kontra; Ich a Wenz, and lost it; and Links a Solo. */
const RUF = { declarer: 2, kind: 'ruf', partner: 3, points: 71, runs: 3, kontra: true }, WENZ = { declarer: 0, kind: 'wenz', points: 28 }, SOLO = { declarer: 1, kind: 'solo', points: 64 };
const PAID = { ruf: [-100, -100, 100, 100], wenz: [-180, 60, 60, 60], solo: [-50, 150, -50, -50] };
const sum = (...all) => all.reduce((sum, paid) => sum.map((total, place) => total + paid[place]), [0, 0, 0, 0]);

/** Two windows of one browser. */
function twoWindows(options) {
  const site = browser(options), [here, there] = [site.window(), site.window()];
  return { site, here: open(here), there: open(there), storage: here };
}

test('a game is told tap by tap, and what it comes to is there with the last one', t => {
  clockFor(t);
  const page = open(browser().window());
  assert.deepEqual([page.state.told, page.state.priced.lacks, page.state.totals, page.state.last, page.line], [UNTOLD, 'declarer', [0, 0, 0, 0], null, '']);
  const lacking = tells(RUF).map(tap => page.tap(tap).state.priced.lacks);
  assert.deepEqual(lacking, ['kind', 'partner', 'points', null, null, null]);
  assert.deepEqual([page.state.priced.price.paid, page.line], [PAID.ruf, 'Gewonnen, macht 100']);
  // In whatever order it is told.
  const other = open(null).tap(...tells(RUF).toReversed().filter(([, part]) => part !== 'runs'), ['tell', 'runs', 3]);
  assert.deepEqual(other.state.priced, page.state.priced);
});

test('a game that is written down goes into the totals and off the sheet, and taken back it lies there again', t => {
  clockFor(t);
  const site = browser(), page = open(site.window());
  page.tap(...tells(RUF), ['write']);
  assert.deepEqual([page.state.totals, page.state.told, page.line], [PAID.ruf, UNTOLD, 'Aufgeschrieben']);
  assert.deepEqual(kept(site), { format: 1, totals: PAID.ruf, bills: [{ told: { ...UNTOLD, ...RUF }, paid: PAID.ruf }] }, 'that and nothing else is kept');
  page.tap(...tells(WENZ), ['write']);
  assert.deepEqual([page.state.totals, page.state.last], [sum(PAID.ruf, PAID.wenz), { told: { ...UNTOLD, ...WENZ }, paid: PAID.wenz }]);
  page.tap(['back']);
  assert.deepEqual([page.state.totals, page.state.told, page.state.last.paid, page.line], [PAID.ruf, { ...UNTOLD, ...WENZ }, PAID.ruf, 'Schneider verloren, macht 60']);
  // Now what was wrong can be put right, and the game is written again.
  page.tap(['tell', 'points', 31], ['write']);
  assert.deepEqual(page.state.totals, sum(PAID.ruf, [-150, 50, 50, 50]));
  page.tap(['back'], ['back']);
  assert.deepEqual([page.state.totals, page.state.last, kept(site).bills], [[0, 0, 0, 0], null, []]);
  page.tap(['back']);
  assert.deepEqual([page.line, page.state.told], ['Noch nichts aufgeschrieben', { ...UNTOLD, ...RUF }], 'there is nothing more, and what lies on the sheet stays');
});

test('what the last ten games have brought can be taken back, and what came before stays in the totals', t => {
  clockFor(t);
  const site = browser(), page = open(site.window());
  for (let game = 0; game < 13; game++) page.tap(...tells(game % 2 ? SOLO : RUF), ['write']);
  assert.deepEqual([kept(site).bills.length, page.state.totals], [10, sum(...Array(7).fill(PAID.ruf), ...Array(6).fill(PAID.solo))]);
  for (let back = 0; back < 10; back++) page.tap(['back']);
  assert.deepEqual([page.state.last, page.state.totals], [null, sum(PAID.ruf, PAID.solo, PAID.ruf)]);
  page.tap(['back']);
  assert.deepEqual([page.line, page.state.totals], ['Noch nichts aufgeschrieben', sum(PAID.ruf, PAID.solo, PAID.ruf)]);
});

test('nothing is written before the game is whole, and a press says what is missing', t => {
  const clock = clockFor(t), site = browser(), page = open(site.window());
  const missing = () => { page.tap(['write']); return page.line; };
  assert.equal(missing(), 'Wer spielt?');
  assert.equal(page.tap(['tell', 'declarer', 2]).line, '', 'which goes with the next tap');
  assert.equal(missing(), 'Welches Spiel?');
  page.tap(['tell', 'kind', 'ruf']);
  assert.equal(missing(), 'Mit wem?');
  page.tap(['tell', 'partner', 0]);
  assert.equal(missing(), 'Wie viele Augen?');
  clock.pass(1999);
  assert.equal(page.line, 'Wie viele Augen?');
  clock.pass(1);
  assert.equal(page.line, '', 'or after two seconds');
  page.tap(['tell', 'kind', 'solo'], ['tell', 'tout', true]);
  assert.equal(missing(), 'Alle Stiche?');
  assert.deepEqual([kept(site), page.state.totals], [null, [0, 0, 0, 0]]);
  page.tap(['tell', 'all', true], ['write']);
  assert.deepEqual(kept(site).totals, [-100, -100, 300, -100]);
});

test('what cannot be is refused with its reason, and changes nothing', t => {
  clockFor(t);
  for (const [told, tap, why] of [
    [RUF, ['tell', 'schwarz', true], 'Schwarz nur bei 0 oder 120 Augen'],
    [RUF, ['tell', 'tout', true], 'Tout nur bei Wenz und Solo'],
    [{ ...RUF, kontra: false }, ['tell', 're', true], 'Re gibt es nur nach Kontra'],
    [{ ...RUF, points: 120 }, ['step', 'points', true], 'Es gibt nur 120 Augen'],
    [RUF, ['tell', 'points', 710], 'Es gibt nur 120 Augen'],
    [{ ...RUF, runs: 14 }, ['step', 'runs', true], 'Mehr Laufende gibt es nicht'],
    [{ ...SOLO, runs: 13 }, ['step', 'runs', true], 'Mehr Laufende gibt es nicht'],
    [{ ...WENZ, runs: 4 }, ['step', 'runs', true], 'Mehr Laufende gibt es nicht'],
    [{ ...SOLO, tout: true }, ['tell', 'schwarz', true], 'Im Tout zählt Schwarz nicht'],
  ]) {
    const page = open(null).tap(...tells(told)), { told: before, priced } = page.state;
    page.tap(tap);
    assert.deepEqual([page.line, page.state.told, page.state.priced], [why, before, priced], tap.join(' '));
    // The button was faint already.
    const [, part, value] = tap, open_ = page.state.open[part];
    if (value === true) assert.equal(Array.isArray(open_) ? open_[1] : open_, false, tap.join(' '));
  }
  // Nobody can say that somebody has played with himself: as he is told to have played, he is no partner any more.
  const page = open(null).tap(...tells(RUF), ['tell', 'partner', 2]);
  assert.equal(page.state.told.partner, 3);
  page.tap(['tell', 'declarer', 3]);
  assert.deepEqual([page.state.told.declarer, page.state.told.partner, page.state.priced.lacks], [3, null, 'partner']);
});

test('what does not go with another answer any more is asked anew, and all else stays', t => {
  clockFor(t);
  const all = { declarer: 2, kind: 'solo', points: 120, runs: 5, schwarz: true, kontra: true, re: true };
  for (const [told, tap, expected] of [
    [all, ['tell', 'declarer', 2], all],
    // A Re is nothing without the Kontra.
    [all, ['tell', 'kontra', false], { ...all, kontra: false, re: false }],
    [all, ['tell', 'points', 119], { ...all, points: 119, schwarz: false }],
    // A Wenz has only four trumps.
    [all, ['tell', 'kind', 'wenz'], { ...all, kind: 'wenz', runs: 0 }],
    [all, ['tell', 'tout', true], { ...all, tout: true, schwarz: false }],
    [{ ...all, schwarz: false, tout: true }, ['tell', 'kind', 'ruf'], { ...all, kind: 'ruf', schwarz: false }],
    [RUF, ['tell', 'kind', 'solo'], { ...RUF, kind: 'solo', partner: null }],
    [RUF, ['tell', 'declarer', 3], { ...RUF, declarer: 3, partner: null }],
    [all, ['tell', 'kind', 'sie'], { declarer: 2, kind: 'sie', points: 120 }],
    // Two Laufende count in a Wenz alone.
    [{ ...WENZ, runs: 2 }, ['tell', 'kind', 'solo'], { ...WENZ, kind: 'solo' }],
  ]) assert.deepEqual(open(null).tap(...tells(told), tap).state.told, { ...UNTOLD, ...expected }, `${JSON.stringify(told)}, ${tap.join(' ')}`);
});

test('the first tap on either side of the Augen says that the game was won, or lost', () => {
  const step = (told, part, ...ups) => ups.map(up => open(null).tap(...tells(told), ...[up].flat().map(up => ['step', part, up])).state);
  const { points: _, ...untold } = SOLO;
  const [won, lost] = step(untold, 'points', true, false);
  assert.deepEqual([won, lost].map(({ told, priced }) => [told.points, priced.price.won, priced.price.value]), [[61, true, 50], [60, false, 50]]);
  assert.deepEqual(step(SOLO, 'points', true, false, [true, false]).map(({ told }) => told.points), [65, 63, 64]);
  assert.deepEqual(step({ ...SOLO, points: 0 }, 'points', false).map(({ told, news, open }) => [told.points, news, open.points]), [[0, null, [false, true]]]);
  // With Schwarz a side has all of them.
  const { told } = open(null).tap(...tells(untold), ['tell', 'schwarz', true]).state;
  assert.deepEqual([told.points, told.schwarz], [120, true]);
  assert.deepEqual(step({ ...SOLO, points: 120, schwarz: true }, 'points', false, [false, true], true).map(({ told: { points, schwarz }, priced }) => [points, schwarz, priced.price.won]), [[0, true, false], [120, true, true], [120, true, true]]);
  // The digits say what they say.
  assert.deepEqual(open(null).tap(...tells({ ...SOLO, points: 120, schwarz: true }), ['tell', 'points', null]).state.priced.lacks, 'points');
});

test('of the Laufende only those are told that count, from where on the engine pays for them to as many as there can be', t => {
  clockFor(t);
  const range = (from, most) => [0, ...Array.from({ length: most - from + 1 }, (_, more) => from + more)];
  for (const [kind, counts] of [['ruf', range(3, 14)], ['wenz', range(2, 4)], ['solo', range(3, 13)]]) {
    const page = open(null).tap(...tells({ ...RUF, kind, partner: kind === 'ruf' ? 3 : null, runs: 0 })), up = [0], down = [];
    while (page.state.open.runs[1]) up.push(page.tap(['step', 'runs', true]).state.told.runs);
    for (down.push(page.state.told.runs); page.state.open.runs[0];) down.push(page.tap(['step', 'runs', false]).state.told.runs);
    assert.deepEqual([up, down.toReversed()], [counts, counts], kind);
    // One less than the first of them would not have changed the price, and one more than the last cannot be.
    const paid = runs => price({ ...UNTOLD, ...RUF, kind, partner: kind === 'ruf' ? 3 : null, runs });
    assert.ok(paid(counts[1]).price.value > paid(0).price.value && paid(counts[1] - 1).cannot === 'runs' && paid(counts.at(-1) + 1).cannot === 'runs', kind);
  }
  assert.equal(open(null).tap(['step', 'runs', true]).line, 'Welches Spiel?', 'from how many on they count hangs on the game');
  // Whoever has every trick had the highest trump himself, and alone he has eight cards.
  for (const how of [{ points: 120, schwarz: true }, { points: 120 }, { tout: true, all: true }]) {
    const page = open(null).tap(...tells({ declarer: 1, kind: 'solo', ...how, runs: 8 }));
    assert.deepEqual([page.state.told.runs, page.state.open.runs, page.tap(['step', 'runs', true]).line, page.state.told.runs], [8, [true, false], 'Mehr Laufende gibt es nicht', 8], JSON.stringify(how));
  }
});

/** All that can be tapped on the sheet as it stands: what belongs to another game has left its place empty (PriceSheet.svelte). */
function tapsOn({ told: { declarer, kind, tout, schwarz, kontra, re } }, random) {
  const one = list => list[Math.floor(random() * list.length)], step = part => ['step', part, random() < .5];
  return one([
    ['tell', 'declarer', one([0, 1, 2, 3])], ['tell', 'kind', one(['ruf', 'wenz', 'solo', 'sie'])], ['write'], ['back'],
    ...(kind === null || kind === 'ruf' ? [['tell', 'partner', one([0, 1, 2, 3].filter(place => place !== declarer))]] : []),
    ...(kind === 'sie' ? [] : [tout ? ['tell', 'all', one([true, false])] : one([step('points'), ['tell', 'points', one([null, 0, 30, 31, 60, 61, 90, 91, 119, 120, 121, 999])]]), step('runs'),
      ['tell', 'tout', !tout], ['tell', 'schwarz', !schwarz], ['tell', 'kontra', !kontra], ['tell', 're', !re]]),
  ]);
}
test('whatever is tapped, what stands on the sheet can have been, and what cannot be has words that say why', t => {
  clockFor(t);
  const page = open(browser().window()), news = new Set();
  let written = 0, seed = 7;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let taps = 0; taps < 20000; taps++) {
    const tap = tapsOn(page.state, random), before = page.state, what = `${JSON.stringify(before.told)}, ${tap.join(' ')}`;
    page.tap(tap);
    const { told, priced, totals } = page.state;
    assert.deepEqual([priced, priced.cannot, totals.reduce((sum, total) => sum + total)], [price(told), null, 0], what);
    if (page.state.news) {
      news.add(page.line);
      assert.ok(page.line, what);
      if (page.state.news.what !== 'written') assert.equal(told, before.told, what);
    }
    if (page.state.news?.what === 'written') { written++; assert.deepEqual(totals, sum(before.totals, before.priced.price.paid), what); }
    // What was tapped is told, unless the line says why not, or a Schwarz has brought its Augen along.
    if (tap[0] === 'tell' && !page.state.news) assert.equal(told[tap[1]], tap[2], what);
  }
  assert.ok(written > 200, `${written} games`);
  assert.deepEqual([...news].toSorted(), ['Alle Stiche?', 'Aufgeschrieben', 'Es gibt nur 120 Augen', 'Im Tout zählt Schwarz nicht', 'Mehr Laufende gibt es nicht', 'Mit wem?', 'Noch nichts aufgeschrieben', 'Re gibt es nur nach Kontra', 'Schwarz nur bei 0 oder 120 Augen',
    'Tout nur bei Wenz und Solo', 'Welches Spiel?', 'Wer spielt?', 'Wie viele Augen?']);
});

test('all goes to nought only once that is asked and answered', t => {
  clockFor(t);
  const site = browser(), page = open(site.window());
  page.tap(...tells(RUF), ['write'], ...tells(SOLO), ['ask', true]);
  assert.deepEqual([page.line, page.state.totals], ['Alle Punkte auf null?', PAID.ruf]);
  page.tap(['ask', false]);
  assert.deepEqual([page.line, page.state.told, page.state.totals], ['Gewonnen, macht 50', { ...UNTOLD, ...SOLO }, PAID.ruf]);
  // Whoever taps on something else has answered as well.
  page.tap(['ask', true], ['tell', 'kontra', true]);
  assert.equal(page.state.asks, false);
  page.tap(['ask', true], ['restart']);
  assert.deepEqual([page.state.asks, page.state.told, page.state.totals, page.state.last, kept(site)], [false, UNTOLD, [0, 0, 0, 0], null, { format: 1, totals: [0, 0, 0, 0], bills: [] }]);
});

test('it is there again when the page is loaded anew, and nothing is written as long as nothing has changed', t => {
  clockFor(t);
  const site = browser();
  open(site.window()).tap(['tell', 'declarer', 2]);
  assert.equal(site.records.size, 0);
  open(site.window()).tap(...tells(RUF), ['write'], ...tells(SOLO));
  const { state } = open(site.window());
  assert.deepEqual([state.totals, state.last, state.told], [PAID.ruf, { told: { ...UNTOLD, ...RUF }, paid: PAID.ruf }, UNTOLD]);
});

test('of two windows neither takes away what the other has written, though it may not have heard of it yet', t => {
  clockFor(t);
  for (const isSlow of [false, true]) {
    const { site, here, there } = twoWindows({ isSlow });
    here.tap(...tells(RUF), ['write']);
    there.tap(...tells(SOLO), ['write']);
    here.tap(...tells(WENZ), ['write']);
    site.deliver();
    assert.deepEqual([here.state.totals, there.state.totals, kept(site).totals], Array(3).fill(sum(PAID.ruf, PAID.solo, PAID.wenz)), `slow: ${isSlow}`);
    assert.deepEqual(kept(site).bills.map(({ paid }) => paid), [PAID.ruf, PAID.solo, PAID.wenz]);
  }
});

test('a game that is being told stays on the sheet while another window writes, and so does the question', t => {
  clockFor(t);
  const { here, there } = twoWindows();
  there.tap(...tells(SOLO));
  here.tap(...tells(RUF), ['write']);
  assert.deepEqual([there.state.told, there.state.totals], [{ ...UNTOLD, ...SOLO }, PAID.ruf]);
  there.tap(['ask', true]);
  here.tap(...tells(RUF), ['write']);
  assert.deepEqual([there.state.asks, there.state.totals], [true, sum(PAID.ruf, PAID.ruf)]);
});

test('"Zurück" takes back the bill that this window shows, and each only once', t => {
  clockFor(t);
  const { site, here, there } = twoWindows({ isSlow: true });
  here.tap(...tells(RUF), ['write']);
  site.deliver();
  there.tap(...tells(SOLO), ['write']);
  // Here the last one is still the Rufspiel.
  here.tap(['back']);
  assert.deepEqual([here.state.told, kept(site)], [{ ...UNTOLD, ...RUF }, { format: 1, totals: PAID.solo, bills: [{ told: { ...UNTOLD, ...SOLO }, paid: PAID.solo }] }]);
  // Both take the same one back.
  const both = twoWindows({ isSlow: true });
  both.here.tap(...tells(RUF), ['write']);
  both.site.deliver();
  both.here.tap(['back']);
  both.there.tap(['back']);
  assert.deepEqual([kept(both.site).totals, both.there.state.totals], [[0, 0, 0, 0], [0, 0, 0, 0]]);
});

test('where the browser keeps nothing the evening goes on all the same, and says so', t => {
  clockFor(t);
  const refuse = () => { throw new DOMException('refused', 'SecurityError'); };
  for (const storage of [null, { getItem: refuse, setItem: refuse }]) {
    const page = open(storage);
    assert.deepEqual([page.state.saved, page.line], [false, 'Hier wird nichts gespeichert.']);
    page.tap(...tells(RUF), ['write'], ...tells(SOLO));
    assert.equal(page.line, 'Gewonnen, macht 50', 'but not in place of what the game comes to');
    page.tap(['write'], ['back'], ['write']);
    assert.deepEqual([page.state.totals, page.state.saved], [sum(PAID.ruf, PAID.solo), false]);
    page.tap(['restart']);
    assert.deepEqual([page.state.totals, page.state.last], [[0, 0, 0, 0], null]);
  }
});

test('in a full storage the evening goes on, and once there is room all of it is written', t => {
  const clock = clockFor(t), site = browser(), storage = site.window(), { setItem } = storage, page = open(storage);
  page.tap(...tells(RUF), ['write']);
  assert.equal(page.state.saved, true);
  storage.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  page.tap(...tells(SOLO), ['write'], ...tells(WENZ), ['write']);
  assert.deepEqual([page.state.totals, page.state.saved, kept(site).totals], [sum(PAID.ruf, PAID.solo, PAID.wenz), false, PAID.ruf]);
  clock.pass(2000);
  assert.equal(page.line, 'Hier wird nichts gespeichert.');
  // Meanwhile another window has written, where there was room for a moment.
  storage.setItem = setItem;
  open(site.window()).tap(...tells(SOLO), ['write']);
  const all = sum(PAID.ruf, PAID.solo, PAID.wenz, PAID.solo);
  assert.deepEqual([page.state.totals, page.state.saved, kept(site).totals, kept(site).bills.length], [all, true, all, 4]);
});

test('a storage that is taken away in the middle of an evening takes nothing with it', t => {
  clockFor(t);
  const storage = browser().window(), page = open(storage);
  page.tap(...tells(RUF), ['write']);
  storage.getItem = storage.setItem = () => { throw new DOMException('refused', 'SecurityError'); };
  page.tap(...tells(SOLO), ['write']);
  assert.deepEqual([page.state.totals, page.state.last.paid, page.state.saved], [sum(PAID.ruf, PAID.solo), PAID.solo, false]);
});

test('from a broken record comes what can be read of it, and the next game that is written mends it', t => {
  clockFor(t);
  const bill = { told: { ...UNTOLD, ...RUF }, paid: PAID.ruf }, read = text => {
    const site = browser(), storage = site.window();
    storage.setItem(REAL_KEY, typeof text === 'string' ? text : JSON.stringify(text));
    return { site, page: open(storage) };
  };
  for (const text of ['', '{', 'null', '7', '"x"', '[]', '{}', { format: 0, totals: PAID.ruf, bills: [] }, { format: '1', totals: PAID.ruf }, ...[null, 'none', [1, 2, 3], [0, 0, 0, '0'], [0, 0, 0, null], [.5, -.5, 0, 0], [0, 0, 0, 1e300], [0, 0, 0, 0, 0]].map(totals => ({ format: 1, totals, bills: [bill] }))]) {
    const { site, page } = read(text), what = JSON.stringify(text);
    assert.deepEqual([page.state.totals, page.state.last, page.state.saved], [[0, 0, 0, 0], null, true], what);
    page.tap(...tells(SOLO), ['write']);
    assert.deepEqual(kept(site), { format: 1, totals: PAID.solo, bills: [{ told: { ...UNTOLD, ...SOLO }, paid: PAID.solo }] }, what);
  }
  // The totals hold without the bills, and one that cannot be read costs only itself.
  for (const [bills, last] of [[undefined, null], ['none', null], [[null, 7, {}, { told: bill.told }, { ...bill, paid: [1, 2] }], null], [[bill, { paid: 'x' }], bill]]) {
    const { state } = read({ format: 1, totals: PAID.ruf, bills }).page;
    assert.deepEqual([state.totals, state.last], [PAID.ruf, last], JSON.stringify(bills));
  }
  // What was paid is taken back also where nobody can tell for which game: it stays off the sheet.
  for (const told of [null, 'x', {}, { ...bill.told, kind: 'geier' }, { ...bill.told, kind: 'ramsch' }, { ...bill.told, declarer: 7 }, { ...bill.told, partner: 2 }, { ...bill.told, points: 71.5 }, { ...bill.told, points: null }, { ...bill.told, runs: 2 }]) {
    const { page } = read({ format: 1, totals: PAID.ruf, bills: [{ told, paid: PAID.ruf }] }), what = JSON.stringify(told);
    assert.deepEqual(page.state.last, { told: null, paid: PAID.ruf }, what);
    page.tap(['back']);
    assert.deepEqual([page.state.totals, page.state.told, page.state.last], [[0, 0, 0, 0], UNTOLD, null], what);
  }
});

test('what a newer version has written is left alone', t => {
  clockFor(t);
  const site = browser(), storage = site.window(), newer = JSON.stringify({ format: 2, totals: PAID.ruf, evening: 'in another way' });
  storage.setItem(REAL_KEY, newer);
  const page = open(storage).tap(...tells(SOLO), ['write'], ['ask', true], ['restart'], ...tells(RUF), ['write']);
  assert.deepEqual([page.state.totals, page.state.saved, site.records.get(REAL_KEY)], [PAID.ruf, false, newer]);
});

test('the evening at the table and this one know nothing of each other', t => {
  clockFor(t);
  const site = browser(), storage = site.window();
  storage.setItem(SAVE_KEY, 'the evening of the game');
  const page = open(storage).tap(...tells(RUF), ['write'], ['ask', true], ['restart'], ...tells(RUF), ['write']), { length } = page.shown;
  assert.deepEqual([...site.records.keys()], [SAVE_KEY, REAL_KEY]);
  assert.equal(site.records.get(SAVE_KEY), 'the evening of the game');
  site.window().setItem(SAVE_KEY, 'another move');
  assert.equal(page.shown.length, length, 'and what happens there is no news here');
  // When the player deletes what the browser has kept of the page, this goes too.
  site.clear();
  assert.deepEqual(page.state.totals, [0, 0, 0, 0]);
});

test('after the page is gone nothing is shown any more', t => {
  const clock = clockFor(t), page = open(null).tap(['write']), { length } = page.shown;
  page.real.dispose();
  assert.deepEqual([clock.timers, clock.pass(5000), page.shown.length], [0, 0, length]);
});

/** What was tapped for each picture of the gallery. */
const TAPS = {
  price: [], 'price-first': [], 'price-unsaved': [], 'price-asks': [...tells(RUF), ['ask', true]],
  'price-ruf': [['tell', 'declarer', 2], ['tell', 'kind', 'ruf'], ['tell', 'partner', 3], ['tell', 'points', 71], ['step', 'runs', true], ['tell', 'kontra', true]],
  'price-wenz': tells({ ...WENZ, runs: 2 }),
  'price-schwarz': [['tell', 'declarer', 1], ['tell', 'kind', 'solo'], ['tell', 'schwarz', true]],
  'price-tout': tells({ declarer: 3, kind: 'solo', tout: true, runs: 4 }),
  'price-tout-lost': tells({ declarer: 3, kind: 'solo', tout: true, all: false, runs: 4, kontra: true }),
  'price-sie': tells({ declarer: 0, kind: 'sie' }),
  'price-lacks': [...tells({ declarer: 2, kind: 'ruf', points: 71 }), ['write']],
  'price-cannot': [...tells(RUF), ['tell', 'schwarz', true]],
  'price-written': [...tells(RUF), ['write']],
  'longest-price': tells({ declarer: 2, kind: 'solo', points: 0, schwarz: true, runs: 13, kontra: true, re: true }),
};
test('every picture of such an evening in the gallery is one that comes of taps', t => {
  clockFor(t);
  assert.deepEqual(Object.keys(TAPS).toSorted(), Object.keys(REAL).toSorted());
  for (const [name, taps] of Object.entries(TAPS)) {
    const { held: { real } } = REAL[name], isWritten = name === 'price-written', before = isWritten ? REAL.price.held.real : real, site = browser(), storage = site.window();
    if (before.last) storage.setItem(REAL_KEY, JSON.stringify({ format: 1, totals: before.totals, bills: [before.last] }));
    assert.deepEqual(open(real.saved ? storage : null).tap(...taps).state, real, name);
    if (before.last) assert.deepEqual(price(before.last.told).price.paid, before.last.paid, `the game before that of ${name}`);
  }
});

test('whoever does not see the sheet hears the number that he has changed, and what the line says', t => {
  const clock = clockFor(t), page = open(browser().window()), heard = (...taps) => { const before = page.state; page.tap(...taps); return heardReal(before, page.state); };
  assert.deepEqual([['tell', 'declarer', 2], ['tell', 'kind', 'solo'], ['step', 'points', true], ['step', 'points', true], ['step', 'runs', true], ['tell', 're', true], ['tell', 'kontra', true], ['step', 'runs', false], ['write'], ['write'], ['back']].map(tap => heard(tap).replaceAll('\u00a0', ' ')),
    ['', '', '61 Augen. Gewonnen, macht 50', '62 Augen.', '3 Laufende. Gewonnen, macht 80', 'Re gibt es nur nach Kontra', 'Gewonnen, macht 160', '0 Laufende. Gewonnen, macht 100', 'Aufgeschrieben', 'Wer spielt?', '62 Augen. Gewonnen, macht 100']);
  assert.equal(heard(['ask', true]), 'Alle Punkte auf null?');
  assert.equal(heard(['restart']), '');
  const before = page.tap(['write']).state;
  clock.pass(2000);
  assert.equal(heardReal(before, page.state), '', 'a line that goes is not heard');
});
