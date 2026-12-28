import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { TWELVE } from '../gallery/reviews.js';
import { Reckoner } from '../src/lib/reckoner.js';
import { RULES } from '../src/lib/settings.js';
import { clockFor, settled } from './fixtures/clock.js';
import { WorkerInNode } from './fixtures/worker-in-node.js';

/** Deal n, of which nothing but its moves tells it from another. What it comes to is made up as well: at step s its card s, with n Augen. */
const deal = n => ({ deal: n, seat: 3, cards: [1, 2, 3], moves: [n], paid: 0, tipped: false, found: null });
const comes = (n, step) => [{ card: step, points: n, all: false, none: false, paid: 20 }];

/** A worker that is made up. It answers after `ms`, and as `says` has it: also with an Error, or null for silence. `breaks` is what the browser tells the page
 * of it by itself. */
class MadeUpWorker {
  hasEnded = false; asked = [];
  constructor({ ms = 100, says = ({ moves: [n], step }) => comes(n, step), breaks = () => {} } = {}) { Object.assign(this, { ms, says, breaks }); }
  postMessage(message) {
    const asked = structuredClone(message), said = this.says(asked);
    this.asked.push(asked);
    if (said) setTimeout(() => this.say(said instanceof Error ? { id: asked.id, error: String(said) } : { id: asked.id, reached: said.length ? said : null }), this.ms);
  }
  say(data) { if (!this.hasEnded) this.onmessage({ data }); }
  terminate() { this.hasEnded = true; }
}

/** The reckoner with one of these workers for each time that it begins; `ended` is what each question brought, or why it had no answer, and when; `reached`
 * are the questions that have come to each worker. */
function sit(t, workers = [{}]) {
  const clock = clockFor(t), made = [], ended = [], warned = t.mock.method(console, 'warn', () => {}).mock;
  const reckoner = new Reckoner(() => {
    const worker = workers[made.length] ?? {};
    made.push(worker instanceof Error ? null : new MadeUpWorker(worker));
    if (worker instanceof Error) throw worker;
    return made.at(-1);
  });
  return {
    clock, reckoner, made, ended, warned,
    get reached() { return made.map(worker => worker?.asked.map(({ moves: [n], step }) => `${n}.${step}`)); },
    ask(n, step = 0, abort = new AbortController()) {
      reckoner.reached(deal(n), step, abort.signal).then(reached => reached && reached.map(({ card, points }) => `${points}.${card}`)[0], ({ missing }) => missing).then(answer => ended.push([`${n}.${step}`, answer, clock.now]));
      return abort;
    },
    async pass(ms) {
      await settled();
      for (let left = ms; left > 0; left -= 50) { clock.pass(Math.min(50, left)); await settled(); }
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
  assert.deepEqual(made[0].asked[0], { id: 1, rules: RULES, seat: 3, cards: [1, 2, 3], moves: [1], step: 2 });
  reckoner.stop();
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
  made[0].onmessage({ data: { id: 1, reached: comes(9, 9) } });
  made[0].onerror({ message: 'too late' });
  await pass(100);
  assert.deepEqual([made[0].hasEnded, it.reached, ended], [true, [['1.0'], ['2.0']], [['1.0', 'dropped', 300], ['2.0', '2.0', 400]]]);
  const last = ask(3);
  last.abort();
  await pass(100);
  assert.deepEqual([made.length, made[1].hasEnded], [2, true], 'none is there while nothing is asked');
});

test('a worker that fails is let go, and another one tries the question again; only if that one fails too it has no answer, and the next one is tried all the same', async t => {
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
    assert.deepEqual([answers(), made.length, warned.callCount()], [['failed', '3.0'], 5, 1], how);
    assert.deepEqual([made.map(worker => worker?.hasEnded ?? true), clock.timers], [[true, true, true, true, false], 0], how);
    t.mock.restoreAll();
  }
});

test('a worker that says nothing keeps nobody for ever, and one that is still at it is left alone', async t => {
  const it = sit(t, [{ ms: 59000 }, { says: () => null }, { says: () => null }, {}]), { ask, ended, pass, made } = it;
  ask(1);
  await pass(59100);
  assert.deepEqual(ended.splice(0), [['1.0', '1.0', 59000]]);
  made[0].onerror({ message: 'gone' });
  ask(2); ask(3);
  await pass(60000);
  assert.deepEqual([made.map(({ hasEnded }) => hasEnded), ended], [[true, true, false], []]);
  await pass(61000);
  assert.deepEqual([made.length, ended.map(([n, answer]) => [n, answer])], [4, [['2.0', 'failed'], ['3.0', '3.0']]]);
});

test('that a card takes too many positions is an answer', async t => {
  const { ask, ended, pass } = sit(t, [{ says: () => [] }]);
  ask(1);
  await pass(100);
  assert.deepEqual(ended, [['1.0', null, 100]]);
});

test('once it is let go whoever waits is told so, no timer runs on, and the next question brings another worker', async t => {
  const it = sit(t, [{}, {}]), { ask, ended, pass, made, reckoner, clock } = it;
  ask(1); ask(2);
  await pass(50);
  reckoner.stop();
  await pass(1000);
  assert.deepEqual([ended.splice(0).map(([, answer]) => answer), made[0].hasEnded, made.length], [['off', 'off'], true, 1]);
  reckoner.stop();
  ask(3);
  await pass(100);
  assert.deepEqual([ended.map(([, answer]) => answer), made.length, clock.timers], [['3.0'], 2, 0]);
});

test('what is asked stays whole for whoever asks, and nothing of him stays behind', async t => {
  const { reckoner, pass } = sit(t), kept = deal(7), { signal } = new AbortController(), answer = reckoner.reached(kept, 1, signal);
  assert.equal(getEventListeners(signal, 'abort').length, 1);
  await pass(100);
  assert.deepEqual([await answer, kept, getEventListeners(signal, 'abort').length], [comes(7, 1), deal(7), 0]);
});

// ---- With its own worker, in a thread of Node, and the built engine.

const byCard = reached => reached && reached.toSorted((a, b) => a.card - b.card);
/** A Wenz whose first card takes fifteen million positions, and a Herz-Solo in which it takes twenty-one, more than a step is given. */
const LONG = { seat: 0, cards: [8, 11, 27, 31, 2, 3, 18, 23, 14, 17, 21, 24, 10, 13, 15, 26, 12, 19, 20, 29, 7, 9, 22, 28, 1, 16, 25, 30, 0, 4, 5, 6], step: 2,
  moves: [33, 32, 32, 32, 37, 32, 32, 32, 32, 3, 32, 32, 32, 32, 24, 19, 0, 31, 26, 28, 25, 23, 17, 20, 16, 8, 15, 12, 30, 10, 9, 1, 2, 13, 29, 4, 27, 18, 21, 22, 6, 7, 5, 11, 14] };
const ENDLESS = { seat: 0, cards: [10, 21, 25, 26, 1, 14, 27, 31, 16, 17, 19, 22, 4, 11, 13, 20, 3, 6, 23, 28, 5, 12, 15, 18, 7, 9, 29, 30, 0, 2, 8, 24], step: 2,
  moves: [32, 33, 32, 32, 45, 32, 32, 32, 32, 31, 32, 32, 32, 32, 4, 5, 24, 20, 18, 0, 21, 11, 3, 7, 27, 15, 8, 10, 13, 6, 2, 1, 22, 19, 28, 30, 14, 12, 29, 25, 16, 23, 9, 26, 17] };

test('the real worker counts out what is asked while the page goes on, and what it does not come to an end with it gives up, or it is broken off', async t => {
  const threads = [], reckoner = new Reckoner(() => { threads.push(new WorkerInNode(new URL('../src/lib/reckoner.worker.js', import.meta.url))); return threads.at(-1); });
  t.after(() => reckoner.stop());
  t.mock.method(console, 'warn', () => {});
  const { kept, steps } = TWELVE, { signal } = new AbortController(), counted = step => byCard(steps[step].reached);
  let beats = 0;
  const heart = setInterval(() => { beats++; }, 1), found = await Promise.all(steps.map((_, step) => reckoner.reached(kept, step, signal)));
  clearInterval(heart);
  assert.deepEqual(found.map(byCard), steps.map((_, step) => counted(step)));
  assert.ok(found.filter(Boolean).length === 7 && threads.length === 1 && beats > 0, `${beats} beats of the page's own clock`);
  assert.deepEqual(byCard(await reckoner.reached(LONG, LONG.step, signal)).map(({ points }) => points), [51, 54, 53, 54, 51, 47, 39, 57]);
  assert.equal(await reckoner.reached(ENDLESS, ENDLESS.step, signal), null);

  // Nobody waits for the end of that if it is not wanted any more.
  const abort = new AbortController(), dropped = assert.rejects(reckoner.reached(ENDLESS, ENDLESS.step, abort.signal), { missing: 'dropped' });
  const next = reckoner.reached(kept, 8, signal);
  await new Promise(resolve => { setTimeout(resolve, 100); });
  abort.abort();
  await dropped;
  assert.deepEqual([byCard(await next), threads.length], [counted(8), 2]);

  // A record that is none is an Error, and the next question is answered all the same.
  await assert.rejects(reckoner.reached({ ...kept, moves: kept.moves.slice(1) }, 3, signal), { missing: 'failed' });
  assert.deepEqual(byCard(await reckoner.reached(kept, 7, signal)), counted(7));
});
