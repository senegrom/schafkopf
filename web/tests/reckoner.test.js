import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Reckoner } from '../src/lib/reckoner.js';
import { RULES } from '../src/lib/settings.js';
import { cards } from './fixtures/cards.js';
import { clockFor, settled } from './fixtures/clock.js';
import { Deal } from './fixtures/engine.js';
import { WorkerInNode } from './fixtures/worker-in-node.js';

const TABLE = 0, TIP = 1, OVER = 2, MINUTE = 60_000;
/** Deal n, of which nothing but its moves tells it from another. What it comes to is made up as well: at step s its card s, with n Augen. A card of it that is
 * counted out is its card n. */
const deal = n => ({ seat: 3, cards: [1, 2, 3], moves: [n] }), position = n => ({ rules: RULES, cards: [1, 2, 3], moves: [n] });
const comes = (n, step) => [{ card: step, points: n, all: false, none: false, paid: 20 }];

/** A worker that is made up. It answers after `ms`, and as `says` has it: also with an Error, or null for silence. `breaks` is what the browser tells the page
 * of it by itself. */
class MadeUpWorker {
  hasEnded = false; asked = [];
  constructor({ ms = 100, says = ({ what, moves: [n], step }) => ({ best: { card: n, second: null }, apart: [{ card: 31, less: n, error: 0, worse: 1, better: 0 }], onlyIf: { place: 1, card: n, suit: null }, reached: comes(n, step) })[what], breaks = () => {} } = {}) { Object.assign(this, { ms, says, breaks }); }
  postMessage(message) {
    const asked = structuredClone(message), said = this.says(asked);
    this.asked.push(asked);
    if (said) setTimeout(() => this.say(said instanceof Error ? { id: asked.id, error: String(said) } : { id: asked.id, answer: said.length === 0 ? null : said }), this.ms);
  }
  say(data) { if (!this.hasEnded) this.onmessage({ data }); }
  terminate() { this.hasEnded = true; }
}

/** The reckoner with one of these workers for each time that it begins; `ended` is what each question brought, or why it had no answer, and when; `reached`
 * are the questions that have come to each worker: step s of deal n is n.s, a card of it, for the table or a tip, is n, and what the others would have cost beside that is n?. */
function sit(t, workers = [{}]) {
  const clock = clockFor(t), made = [], ended = [], warned = t.mock.method(console, 'warn', () => {}).mock;
  const reckoner = new Reckoner(() => {
    const worker = workers[made.length] ?? {};
    made.push(worker instanceof Error ? null : new MadeUpWorker(worker));
    if (worker instanceof Error) throw worker;
    return made.at(-1);
  });
  const note = (name, answer) => ended.push([name, answer, clock.now]);
  return {
    clock, reckoner, made, ended, warned,
    get reached() { return made.map(worker => worker?.asked.map(({ what, moves: [n], step }) => ({ best: `${n}`, apart: `${n}?`, reached: `${n}.${step}` })[what])); },
    ask(n, step = 0, abort = new AbortController()) {
      reckoner.reached(deal(n), step, abort.signal).then(reached => reached && reached.map(({ card, points }) => `${points}.${card}`)[0], ({ missing }) => missing).then(answer => note(`${n}.${step}`, answer));
      return abort;
    },
    best(n, rank = TABLE, abort = new AbortController()) {
      reckoner.best(position(n), [n, 31], null, { rank, signal: abort.signal }).then(({ card }) => card, ({ missing }) => missing).then(answer => note(`${n}`, answer));
      return abort;
    },
    apart(n, abort = new AbortController(), rank = 2) {
      reckoner.apart(position(n), [n, 31], null, { rank, signal: abort.signal }).then(apart => apart && apart[0].less, ({ missing }) => missing).then(answer => note(`${n}?`, answer));
      return abort;
    },
    async pass(ms, step = 50) {
      await settled();
      for (let left = ms; left > 0; left -= step) { clock.pass(Math.min(step, left)); await settled(); }
    },
  };
}

test('the worker starts at the first question and has one after another, in their order, and each gets its own answer', async t => {
  const it = sit(t), { ask, ended, pass, made, reckoner } = it;
  await pass(1000);
  assert.equal(made.length, 0);
  ask(1, 2); ask(1, 3); ask(2);
  await pass(50);
  assert.deepEqual([it.reached, ended], [[['1.2']], []], 'the others wait here');
  await pass(300);
  assert.deepEqual([it.reached, ended], [[['1.2', '1.3', '2.0']], [['1.2', '1.2', 1100], ['1.3', '1.3', 1200], ['2.0', '2.0', 1300]]]);
  // It gets the cards and the moves of the deal, and the rules of this table.
  assert.deepEqual(made[0].asked[0], { id: 1, what: 'reached', rules: RULES, seat: 3, cards: [1, 2, 3], moves: [1], step: 2 });
  reckoner.stop();
});

test('a card goes to the worker with its position, the order and the numbers for the other hands, and what comes back is the answer', async t => {
  const { reckoner, made, pass } = sit(t, [{ says: () => ({ card: 4, second: 9 }) }]), hands = Float32Array.of(1, 2, 3), { signal } = new AbortController();
  const answers = [reckoner.best(position(7), [9, 4], hands, { rank: TABLE, signal }), reckoner.best(position(8), [9, 4], null, { rank: TIP, signal })];
  await pass(200);
  assert.deepEqual(await Promise.all(answers), [{ card: 4, second: 9 }, { card: 4, second: 9 }]);
  assert.deepEqual(made[0].asked, [{ id: 1, what: 'best', ...position(7), order: [9, 4], hands }, { id: 2, what: 'best', ...position(8), order: [9, 4], hands: null }]);
  assert.equal(getEventListeners(signal, 'abort').length, 0);
});

test('the table goes first, then a tip, then a deal that is over; and whoever is before another does not wait for him, whose question is begun once more after that', async t => {
  const it = sit(t, [{ ms: 300 }]), { ask, best, ended, pass, made } = it;
  ask(1); ask(2); best(3, TIP); best(4); best(5, TIP); best(6);
  assert.deepEqual([made.map(({ hasEnded }) => hasEnded), it.reached], [[true, true, false], [['1.0'], ['3'], ['4']]]);
  await pass(2000);
  assert.deepEqual(ended, [['4', 4, 100], ['6', 6, 200], ['3', 3, 300], ['5', 5, 400], ['1.0', '1.0', 500], ['2.0', '2.0', 600]], 'the table as if nobody else had asked');
  assert.deepEqual([made.length, it.reached.at(-1)], [3, ['4', '6', '3', '5', '1.0', '2.0']]);
});

test('of a deal that is over what the KI would have played goes before what its cards come to, but breaks nothing off, and waits for no other worker where one fails', async t => {
  const it = sit(t, [{ ms: 300 }]);
  it.ask(1); it.ask(2); it.best(3, OVER);
  await it.pass(1000);
  assert.deepEqual([it.reached, it.ended], [[['1.0', '3', '2.0']], [['1.0', '1.0', 300], ['3', 3, 600], ['2.0', '2.0', 900]]]);
  it.reckoner.stop();
  t.mock.restoreAll();
  const other = sit(t, [{ says: () => new Error('unreachable') }, {}]);
  other.ask(1); other.best(2, OVER); other.ask(3);
  await other.pass(1000);
  assert.deepEqual(other.ended, [['2', 'failed', 100], ['1.0', '1.0', 200], ['3.0', '3.0', 300]]);
  other.reckoner.stop();
});

test('a question that nobody needs any more never reaches the worker', async t => {
  const it = sit(t), { ask, ended, pass } = it;
  ask(1);
  const second = ask(2), gone = new AbortController();
  ask(3);
  gone.abort();
  ask(4, 0, gone);
  second.abort();
  await settled();
  assert.deepEqual(ended, [['4.0', 'dropped', 0], ['2.0', 'dropped', 0]], 'and is told so at once');
  await pass(500);
  assert.deepEqual([it.reached, ended.slice(2)], [[['1.0', '3.0']], [['1.0', '1.0', 100], ['3.0', '3.0', 200]]]);
});

test('one that the worker has begun ends with it, so that neither the next one nor the battery waits for it', async t => {
  const it = sit(t, [{ ms: 20000 }, { ms: 100 }]), { ask, ended, pass, made } = it, first = ask(1);
  ask(2);
  await pass(300);
  first.abort();
  // What a worker has still said that is let go by now is for nobody.
  made[0].onmessage({ data: { id: 1, answer: comes(9, 9) } });
  made[0].onerror({ message: 'too late' });
  await pass(100);
  assert.deepEqual([made[0].hasEnded, it.reached, ended], [true, [['1.0'], ['2.0']], [['1.0', 'dropped', 300], ['2.0', '2.0', 400]]]);
  const last = ask(3);
  last.abort();
  await pass(100);
  assert.deepEqual([made.length, made[1].hasEnded], [2, true], 'none is there while nothing is asked');
});

test('a tip that you have not waited for keeps no opponent waiting: another worker is there before he needs it', async t => {
  const it = sit(t, [{ ms: 3000 }, { ms: 100 }]), { reckoner, best, ended, pass, made } = it;
  reckoner.wake();
  const tip = best(1, TIP);
  await pass(500);
  // Your card is played, and he asks his network first. The page drops the tip after that.
  reckoner.wake();
  tip.abort();
  assert.deepEqual([made.length, made[0].hasEnded], [2, true]);
  await pass(100);
  best(2);
  await pass(100);
  assert.deepEqual([made.length, ended], [2, [['1', 'dropped', 500], ['2', 2, 700]]]);
  reckoner.wake();
  assert.equal(made.length, 2, 'one that is there is not woken again');
});

test('a worker that fails is let go, and another one tries again what comes to it from a deal that is over; only if that one fails too it has no answer, and the next one is tried all the same', async t => {
  const says = () => null, ways = {
    'it says so': { says: () => new Error('unreachable') }, 'it does not start': { says, breaks: worker => worker.onerror({ message: 'the script is gone' }) },
    'it is not understood': { says, breaks: worker => worker.onmessageerror({}) }, 'there is none': new Error('no workers here'),
  };
  for (const [how, bad] of Object.entries(ways)) {
    const it = sit(t, [bad, {}, bad, bad, {}]), { ask, ended, pass, made, warned, clock } = it;
    const goOn = async () => { const worker = made.at(-1); worker?.breaks(worker); await pass(100); }, answers = () => ended.splice(0).map(([, answer]) => answer);
    ask(1);
    await goOn(); await goOn();
    assert.deepEqual([answers(), made.length, warned.callCount()], [['1.0'], 2, 0], `${how}: the second one has the answer`);
    // That one breaks while nothing is asked, and the next two at the next question.
    made[1].onerror({ message: 'out of memory' });
    ask(2); ask(3);
    await goOn(); await goOn(); await goOn();
    assert.deepEqual([answers(), made.length, warned.callCount()], [['failed', '3.0'], 5, 2], how);
    assert.deepEqual([made.map(worker => worker?.hasEnded ?? true), clock.timers], [[true, true, true, true, false], 0], how);
    t.mock.restoreAll();
  }
});

test('for the table a worker is tried once: whoever waits for a card is told at once that there is none, and so is everybody after him for a minute, and then for two, four and so on up to half an hour', async t => {
  const says = () => null, ways = {
    'it says so': { says: () => new Error('unreachable'), ms: 0 }, 'it does not start': { says, breaks: worker => worker.onerror({ message: 'the script is gone' }) }, 'there is none': new Error('no workers here'),
  };
  for (const [how, bad] of Object.entries(ways)) {
    const it = sit(t, Array(20).fill(bad)), { best, ended, pass, made, clock, reckoner } = it, born = [];
    best(1); best(2, TIP);
    const [worker] = made;
    if (bad.breaks) worker.breaks(worker);
    await pass(50);
    assert.deepEqual([ended.splice(0).map(([, answer]) => answer), made.length], [['failed', 'failed'], 1], how);
    for (let minutes = 0; minutes < 130; minutes += 1) {
      const { length } = made;
      reckoner.wake();
      best(3);
      if (made.length > length) { born.push(minutes); if (bad.breaks) made.at(-1).breaks(made.at(-1)); }
      await pass(MINUTE, 10_000);
    }
    assert.deepEqual([born, new Set(ended.map(([, answer]) => answer)), clock.timers], [[1, 3, 7, 15, 31, 61, 91, 121], new Set(['failed']), 0], how);
    t.mock.restoreAll();
  }
});

test('one that failed is as good as new once it has answered, and a deal that is over is counted out meanwhile', async t => {
  const it = sit(t, [{ says: () => new Error('no memory') }, {}, {}]), { ask, best, ended, pass, made } = it;
  best(1);
  await pass(100);
  best(2);
  ask(3);
  await pass(100);
  // Its answer says that there is one again, for the table as well.
  best(4);
  await pass(100);
  assert.deepEqual([ended.map(([name, answer]) => [name, answer]), made.length], [[['1', 'failed'], ['2', 'failed'], ['3.0', '3.0'], ['4', 4]], 2]);
  // The next failure is the first one again.
  made[1].onerror({ message: 'gone' });
  await pass(59_000);
  best(5);
  await pass(1000);
  best(6);
  await pass(100);
  assert.deepEqual(ended.slice(4).map(([name, answer]) => [name, answer]), [['5', 'failed'], ['6', 6]]);
});

test('the table waits five seconds for a card and no longer, a deal that is over a minute, and one that is still at it is left alone', async t => {
  const it = sit(t, [{ ms: 59000 }, { says: () => null }, { says: () => null }, {}, { ms: 4900 }, { ms: 5100 }]), { ask, best, ended, pass, made } = it;
  ask(1);
  await pass(59100);
  assert.deepEqual(ended.splice(0), [['1.0', '1.0', 59000]]);
  made[0].onerror({ message: 'gone' });
  ask(2); ask(3);
  await pass(60000);
  assert.deepEqual([made.map(({ hasEnded }) => hasEnded), ended], [[true, true, false], []]);
  await pass(61000);
  assert.deepEqual([made.length, ended.splice(0).map(([n, answer]) => [n, answer])], [4, [['2.0', 'late'], ['3.0', '3.0']]]);
  made[3].onerror({ message: 'gone' });
  await pass(MINUTE, 1000);
  const { now } = it.clock;
  best(4);
  await pass(5000);
  made[4].onerror({ message: 'gone' });
  await pass(MINUTE, 1000);
  best(5);
  await pass(6000);
  assert.deepEqual(ended, [['4', 4, now + 4900], ['5', 'late', now + 5000 + MINUTE + 5000]]);
});

test('what other cards would have cost is asked like all else of a deal that is over: behind the table and a tip, which break it off, once more where a worker fails, and no more as soon as nobody waits for it', async t => {
  const hands = new Float32Array(96), { signal } = new AbortController(), asks = sit(t);
  asks.reckoner.apart(position(5), [5, 31], hands, { rank: 2, signal });
  assert.deepEqual(asks.made[0].asked, [{ id: 1, what: 'apart', ...position(5), order: [5, 31], hands }]);
  // And so is when one of them would have been the better one.
  asks.made[0].onmessage({ data: { id: 1, answer: [] } });
  const only = { place: 3, card: 7, suit: null }, when = asks.reckoner.onlyIf(position(5), 31, 5, hands, { rank: 2, signal });
  assert.deepEqual(asks.made[0].asked[1], { id: 2, what: 'onlyIf', ...position(5), card: 31, beside: 5, hands });
  asks.made[0].onmessage({ data: { id: 2, answer: only } });
  assert.equal(await when, only);
  const off = new AbortController(), gone = asks.reckoner.onlyIf(position(6), 31, 6, hands, { rank: 2, signal: off.signal });
  off.abort();
  await assert.rejects(gone, { missing: 'dropped' });
  assert.equal(asks.made[0].hasEnded, true, 'called off it ends with its worker');
  // In the order in which they came, beside what the cards come to.
  t.mock.restoreAll();
  const page = sit(t);
  page.ask(1, 2);
  page.apart(1);
  page.ask(1, 3);
  page.best(2, OVER);
  await page.pass(400);
  assert.deepEqual([page.reached, page.ended.map(([name, answer]) => [name, answer])], [[['1.2', '2', '1?', '1.3']], [['1.2', '1.2'], ['2', 2], ['1?', 1], ['1.3', '1.3']]], 'what the KI would have played goes first');
  page.apart(3);
  page.best(4);
  await page.pass(300);
  assert.deepEqual(page.reached.slice(1), [['4', '3?']], 'the table does not wait for it');
  const abort = page.apart(6), { length } = page.made;
  abort.abort();
  page.ask(7);
  await page.pass(200);
  assert.deepEqual([page.ended.slice(-2).map(([name, answer]) => [name, answer]), page.made.length, page.made[length - 1].hasEnded], [[['6?', 'dropped'], ['7.0', '7.0']], length + 1, true]);
  // A phone may be slow over it, and a worker may fail.
  t.mock.restoreAll();
  const slow = sit(t, [{ says: () => new Error('no memory') }, { ms: 20_000 }]);
  slow.apart(8);
  await slow.pass(21_000);
  assert.deepEqual([slow.reached, slow.ended.map(([name, answer]) => [name, answer]), slow.warned.callCount()], [[['8?'], ['8?']], [['8?', 8]], 0]);
});

test('what the other cards cost beside your tip goes before a deal that is over and behind the table, which breaks it off; and where it fails the cards of the table are counted out as ever', async t => {
  const page = sit(t);
  page.ask(1, 2);
  page.apart(2, undefined, TIP);
  await page.pass(50);
  page.best(3);
  await page.pass(400);
  assert.deepEqual([page.reached, page.ended.map(([name, answer]) => [name, answer])], [[['1.2'], ['2?'], ['3', '2?', '1.2']], [['3', 3], ['2?', 2], ['1.2', '1.2']]]);
  // Whoever plays meanwhile needs it no more, and another worker is there for the next card.
  const abort = page.apart(4, undefined, TIP);
  await page.pass(50);
  const { length } = page.made;
  abort.abort();
  await page.pass(0);
  assert.deepEqual([page.ended.at(-1).slice(0, 2), page.made[length - 1].hasEnded, page.made.length], [['4?', 'dropped'], true, length + 1]);
  // Two workers have failed over it: whoever moves at the table has nothing to do with that, and is not left to the engine on the page for the next minute.
  t.mock.restoreAll();
  const broken = sit(t, [{ says: () => new Error('no memory') }, { says: () => new Error('no memory') }]);
  broken.apart(5, undefined, TIP);
  await broken.pass(300);
  assert.deepEqual([broken.ended.map(([name, answer]) => [name, answer]), broken.made.length], [[['5?', 'failed']], 2]);
  broken.best(6);
  await broken.pass(200);
  assert.deepEqual(broken.ended.slice(1).map(([name, answer]) => [name, answer]), [['6', 6]]);
});

test('that a card takes too many positions is an answer', async t => {
  const { ask, ended, pass } = sit(t, [{ says: () => [] }]);
  ask(1);
  await pass(100);
  assert.deepEqual(ended, [['1.0', null, 100]]);
});

test('once it is let go whoever waits is told so, no timer runs on, and the next question brings another worker', async t => {
  const it = sit(t, [{}, {}, new Error('no workers here'), {}]), { ask, best, ended, pass, made, reckoner, clock } = it;
  ask(1); ask(2); best(3, TIP);
  await pass(50);
  reckoner.stop();
  await pass(1000);
  assert.deepEqual([ended.splice(0).map(([, answer]) => answer), made.at(-1).hasEnded, made.length], [['off', 'off', 'off'], true, 2]);
  reckoner.stop();
  best(3);
  await pass(100);
  assert.deepEqual([ended.splice(0).map(([, answer]) => answer), made.length, clock.timers], [['failed'], 3, 0]);
  // Whoever chooses the strong opponents anew has it tried again at once.
  reckoner.stop();
  best(3);
  await pass(100);
  assert.deepEqual([ended.map(([, answer]) => answer), made.length, clock.timers], [[3], 4, 0]);
});

test('what is asked stays whole for whoever asks, and nothing of him stays behind', async t => {
  const { reckoner, pass } = sit(t), kept = deal(7), { signal } = new AbortController(), answer = reckoner.reached(kept, 1, signal);
  assert.equal(getEventListeners(signal, 'abort').length, 1);
  await pass(100);
  assert.deepEqual([await answer, kept, getEventListeners(signal, 'abort').length], [comes(7, 1), deal(7), 0]);
});

test('nothing in the page has all four hands from the engine but its worker, and whoever looks back at a deal', () => {
  const src = new URL('../src/', import.meta.url), modules = readdirSync(src, { recursive: true }).map(name => name.replaceAll('\\', '/')).filter(name => /\.(js|ts|svelte)$/.test(name) && !name.startsWith('wasm/'));
  const naming = modules.filter(name => /\bReview\b/.test(readFileSync(new URL(name, src), 'utf8')));
  assert.deepEqual(naming.filter(name => !['lib/reckoner.worker.js', 'lib/review.js', 'lib/types.ts'].includes(name)), []);
  assert.ok(modules.length > 50 && naming.includes('lib/reckoner.worker.js'), `${modules.length} modules`);
});

// ---- With its own worker, in a thread of Node, and the built engine.

const byCard = reached => reached && reached.toSorted((a, b) => a.card - b.card);
/** Seat 3 says Kontra against a Rufspiel with the Gras-Sau, and wins. What its seven cards come to is held to the design's own numbers in the engine's tests. */
const TWELVE = { seat: 3, cards: cards('GO SO EU HU H9 E10 E7 G8 H7 HK EA E8 GA G7 SK S7 HA EK E9 GK G9 SA S10 S8 EO HO GU SU H10 H8 G10 S9'),
  moves: [33, 32, 32, 32, 35, 32, 32, 32, 32, ...cards('GO'), 32, 32, 32, 57, 32, 32, 32, 32, ...cards('H7 HA EO G10 G8 GA G9 HK S10 HO H9 S9 HU SK S8 EU EA E9 H8 SO G7 EK SU E10 E8 SA H10 GU E7 S7 GK')] };
/** A Wenz whose first card takes some ten million positions, and a Herz-Solo in which it takes more than a step is given. */
const LONG = { seat: 0, cards: [8, 11, 27, 31, 2, 3, 18, 23, 14, 17, 21, 24, 10, 13, 15, 26, 12, 19, 20, 29, 7, 9, 22, 28, 1, 16, 25, 30, 0, 4, 5, 6], step: 2,
  moves: [33, 32, 32, 32, 37, 32, 32, 32, 32, 3, 32, 32, 32, 32, 24, 19, 0, 31, 26, 28, 25, 23, 17, 20, 16, 8, 15, 12, 30, 10, 9, 1, 2, 13, 29, 4, 27, 18, 21, 22, 6, 7, 5, 11, 14] };
const ENDLESS = { seat: 0, cards: [12, 15, 19, 27, 16, 20, 22, 23, 0, 6, 8, 10, 2, 17, 26, 31, 1, 9, 13, 29, 11, 24, 25, 30, 4, 5, 7, 18, 3, 14, 21, 28], step: 2,
  moves: [33, 32, 32, 32, 45, 32, 32, 32, 32, 12, 32, 32, 32, 32, 17, 11, 4, 7, 20, 0, 1, 19, 8, 24, 28, 5, 16, 2, 9, 27, 10, 25, 3, 14, 15, 26, 13, 23, 6, 29, 18, 22, 31, 30, 21] };
const realOne = t => {
  const threads = [], reckoner = new Reckoner(() => { threads.push(new WorkerInNode(new URL('../src/lib/reckoner.worker.js', import.meta.url))); return threads.at(-1); });
  t.after(() => reckoner.stop());
  t.mock.method(console, 'warn', () => {});
  return { threads, reckoner };
};

test('the real worker counts out what is asked while the page goes on, and what it does not come to an end with it gives up, or it is broken off', async t => {
  const { threads, reckoner } = realOne(t), { signal } = new AbortController(), best = [67, 67, 69, 69, 71, 71, 71];
  let beats = 0;
  const heart = setInterval(() => { beats++; }, 1), found = await Promise.all(best.map((_, at) => reckoner.reached(TWELVE, 3 + at, signal)));
  clearInterval(heart);
  assert.deepEqual(found.map(all => Math.max(...all.map(({ points }) => points))), best);
  assert.ok(threads.length === 1 && beats > 0, `${beats} beats of the page's own clock`);
  assert.equal(await reckoner.reached(TWELVE, 0, signal), null, 'a word comes to nothing');
  assert.deepEqual(byCard(await reckoner.reached(LONG, LONG.step, signal)).map(({ points }) => points), [51, 54, 53, 54, 51, 47, 39, 57]);
  assert.equal(await reckoner.reached(ENDLESS, ENDLESS.step, signal), null);

  // Nobody waits for the end of that if it is not wanted any more.
  const abort = new AbortController(), dropped = assert.rejects(reckoner.reached(ENDLESS, ENDLESS.step, abort.signal), { missing: 'dropped' }), next = reckoner.reached(TWELVE, 8, signal);
  await new Promise(resolve => { setTimeout(resolve, 100); });
  abort.abort();
  await dropped;
  assert.deepEqual([await next, threads.length], [found[5], 2]);

  // A record that is none is an Error, and the next question is answered all the same.
  await assert.rejects(reckoner.reached({ ...TWELVE, moves: TWELVE.moves.slice(1) }, 3, signal), { missing: 'failed' });
  assert.deepEqual(await reckoner.reached(TWELVE, 7, signal), found[4]);
});

test('the real worker finds the card that the engine on this thread finds, for a tip as for the table, and the table does not wait for a deal that is over', async t => {
  const { threads, reckoner } = realOne(t), { signal } = new AbortController(), hands = Float32Array.from({ length: 96 }, (_, at) => at * 7 % 13 / 4), table = Deal.fresh(RULES, 0, 3, 4);
  let counted = 0;
  reckoner.wake();
  while (table.turn() >= 0) {
    const position = table.position();
    if (position) {
      const order = [...table.question().mask.keys()].filter(move => table.question().mask[move]).toReversed();
      const [forTheTable, forATip] = await Promise.all([0, 1].map(rank => reckoner.best(position, order, hands, { rank, signal })));
      assert.deepEqual([forTheTable, forATip], [table.best(order, hands), forTheTable]);
      if (counted % 3 === 0) assert.deepEqual(await reckoner.apart(position, order, hands, { rank: 1 + counted % 2, signal }), table.apart(order, hands), 'and for a tip, and a deal that is over, what the others cost beside the first');
      if (counted % 3 === 0) assert.deepEqual(await reckoner.onlyIf(position, order[1], order[0], hands, { rank: 2, signal }), table.onlyIf(order[1], order[0], hands), 'and when one of them would have been the better one');
      counted++;
    }
    table.play(table.plain(.5));
  }
  table.free();
  assert.ok(counted > 10 && threads.length === 1, `${counted} cards`);
  const wenz = Deal.restore(RULES, 0, LONG.cards, LONG.moves.slice(0, 22)), back = reckoner.reached(ENDLESS, ENDLESS.step, signal);
  await new Promise(resolve => { setTimeout(resolve, 100); });
  const begun = performance.now(), order = [...wenz.question().mask.keys()].filter(move => wenz.question().mask[move]);
  assert.deepEqual(await reckoner.best(wenz.position(), order, null, { rank: TABLE, signal }), wenz.best(order, null));
  assert.ok(performance.now() - begun < 5000);
  assert.deepEqual([await back, threads.length], [null, 2], 'what was broken off for it is counted from the start again');
  wenz.free();
});
