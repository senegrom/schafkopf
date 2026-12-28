import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { best, NetworkClient } from '../src/lib/network-client.js';
import { clockFor, settled } from './fixtures/clock.js';
import { closed, last, MadeUpWorker } from './fixtures/made-up-worker.js';

globalThis.document ??= { baseURI: 'https://test.invalid/schafkopf/' };
const TABLE = 0, TIP = 1, REVIEW = 2;

/** Question n: move n is the highest that is open, and so the one that the made-up network is for. */
const question = n => ({ planes: Uint8Array.of(n), mask: Uint8Array.from({ length: 59 }, (_, move) => (move === 0 || move === n ? 1 : 0)) });

/** The network's client, with one of these workers for each time that it begins. `ask` notes when and with what a question ended: the best move, or why there is
 * none; `reached` are the questions that have come to the last worker. */
function client(t, workers = [{}]) {
  const clock = clockFor(t), made = [], states = [], ended = [];
  t.mock.method(console, 'warn', () => {});
  const network = new NetworkClient(status => states.push(status), () => {
    made.push(new MadeUpWorker(workers[made.length]));
    return made.at(-1);
  });
  return {
    clock, network, made, states, ended,
    get reached() { return made.at(-1).questions.map(({ planes }) => planes[0]); },
    ask(rank, n, abort = new AbortController()) {
      const asked = question(n);
      network.answer(asked, { rank, signal: abort.signal }).then(({ ratings }) => best(ratings, asked.mask), ({ missing }) => missing).then(answer => ended.push([n, answer, clock.now]));
      return abort;
    },
    /** Second by second, so that every promise has its turn. */
    async pass(ms) {
      for (let left = ms; left > 0; left -= 100) { clock.pass(Math.min(100, left)); await settled(); }
      await settled();
    },
  };
}
const ready = async (t, workers) => { const made = client(t, workers); made.network.start('network'); await settled(); return made; };

test('the table goes before a tip, and a tip before a deal that is over; of equals the first that came; the worker has one question at a time, and each gets its own answer', async t => {
  const { ask, ended, pass, made } = await ready(t, [{ ms: 100 }]);
  for (const [rank, n] of [[REVIEW, 1], [REVIEW, 2], [TIP, 3], [TABLE, 4], [TIP, 5], [TABLE, 6]]) ask(rank, n);
  for (let done = 0; done < 6; done++) {
    assert.deepEqual([made[0].asked, ended.length], [done + 1, done]);
    // One more position of the table comes while the first tip is under way, and goes before the second.
    if (done === 3) ask(TABLE, 7);
    await pass(100);
  }
  await pass(100);
  assert.deepEqual(ended.map(([n, move]) => [n, move]), [1, 4, 6, 3, 7, 5, 2].map(n => [n, n]));
});

test('a question that nobody needs any more never reaches the worker, and one that it has begun runs to its end for nobody', async t => {
  const it = await ready(t, [{ ms: 100 }]), { ask, ended, pass } = it, first = ask(TIP, 1), second = ask(TIP, 2);
  ask(TABLE, 3);
  second.abort();
  await settled();
  assert.deepEqual(ended, [[2, 'dropped', 0]], 'told at once');
  await pass(50);
  first.abort();
  await settled();
  assert.deepEqual([ended.at(-1), it.reached], [[1, 'dropped', 50], [1]], 'the next one waits until the worker is free');
  await pass(150);
  assert.deepEqual([ended.at(-1), it.reached], [[3, 3, 200], [1, 3]]);
  const gone = new AbortController();
  gone.abort();
  ask(TABLE, 4, gone);
  await pass(200);
  assert.deepEqual([ended.at(-1).slice(0, 2), it.reached], [[4, 'dropped'], [1, 3]], 'nor does one that was dropped before it came');
});

test('whoever gets no answer is told why: the network is not wanted, on its way or did not come, it fails, it is too slow, or nobody waits any more', async t => {
  const { network, ask, ended, pass, made } = client(t, [{ loads: [{ loading: .5 }] }, { ms: 5300 }]), whys = () => ended.splice(0).map(([, answer]) => answer);
  ask(TIP, 1);
  await settled();
  assert.deepEqual([whys(), made.length], [['off'], 0]);
  network.start('network');
  ask(TIP, 1);
  await settled();
  ask(TIP, 2);
  await settled();
  assert.deepEqual(whys(), ['loading', 'loading']);
  made[0].say({ ready: true });
  made[0].rate = () => new Error('no memory');
  ask(TIP, 1);
  await pass(100);
  made[0].rate = closed;
  ask(TIP, 1);
  await pass(100);
  assert.deepEqual(whys(), ['failed', 'failed'], 'an error, and no open move that is rated');
  made[0].rate = last;
  ask(TIP, 1);
  await pass(100);
  assert.deepEqual(whys(), [1]);
  for (const rank of [TABLE, REVIEW]) ask(rank, 1);
  made[0].onerror({ message: 'the script is gone' });
  await settled();
  ask(TIP, 1);
  await settled();
  assert.deepEqual([whys(), network.status.state], [['failed', 'failed', 'failed'], 'failed'], 'those that wait as it breaks, and whoever comes after');
  network.retry();
  await settled();
  ask(TIP, 1);
  await pass(5200);
  assert.deepEqual(whys(), ['late']);
  for (const rank of [TABLE, REVIEW]) ask(rank, 1);
  network.stop();
  await settled();
  assert.deepEqual([whys(), network.status], [['off', 'off'], { state: 'off', part: 0 }]);
});

test('no tip makes a player late: his five seconds begin when the worker takes up his question', async t => {
  // The tip is only just in time, and so is the player.
  const { ask, ended, pass, made } = await ready(t, [{ ms: 4900 }]);
  ask(TIP, 1);
  ask(TABLE, 2);
  await pass(9800);
  assert.deepEqual(ended, [[1, 1, 4900], [2, 2, 9800]]);
  // The tip is given up after five seconds and done after eight, and only then the worker comes to the player.
  made[0].ms = 8000;
  ask(TIP, 3);
  await pass(1000);
  made[0].ms = 4000;
  ask(TABLE, 4);
  await pass(11000);
  assert.deepEqual(ended.slice(2), [[3, 'late', 14800], [4, 4, 21800]]);
});

test('a worker that says nothing keeps nobody for ever: each has his five seconds, and after three in a row the network is let go, whoever asked', async t => {
  const it = await ready(t, [{ rate: () => null }]), { ask, ended, pass, made, network } = it, tip = ask(TIP, 1);
  await pass(200);
  // Even if nobody waits for the tip any more, the worker has not come back from it.
  tip.abort();
  ask(TABLE, 2);
  await pass(4700);
  assert.deepEqual(it.reached, [1]);
  await pass(100);
  assert.deepEqual(it.reached, [1, 2]);
  ask(REVIEW, 3);
  await pass(5000);
  assert.deepEqual([ended.slice(1), it.reached, network.status.state], [[[2, 'late', 10000]], [1, 2, 3], 'ready']);
  await pass(5000);
  assert.deepEqual([ended.at(-1), made[0].hasEnded, network.status.state], [[3, 'late', 15000], true, 'failed']);
});

test('whoever waits as another network is chosen is told that one is on its way, and the next one is asked only what comes after', async t => {
  const { network, ask, ended, pass, made } = await ready(t, [{}, { ms: 100 }]);
  for (const n of [1, 2]) ask(TIP, n);
  network.start('large');
  await settled();
  assert.deepEqual([ended.splice(0).map(([, answer]) => answer), made.map(({ name }) => name)], [['loading', 'loading'], ['network', 'large']]);
  ask(TIP, 3);
  await pass(100);
  assert.deepEqual([ended.map(([n, move]) => [n, move]), made.map(({ asked }) => asked)], [[[3, 3]], [1, 1]]);
});

test('any question tries a network again that has failed, once its time has come', async t => {
  const { network, ask, ended, pass, made } = await ready(t, [{ loads: [{ failed: 'no connection' }] }, {}]);
  await pass(59000);
  ask(TIP, 1);
  await settled();
  assert.deepEqual([ended.at(-1)[1], made.length], ['failed', 1]);
  await pass(2000);
  ask(REVIEW, 2, (() => { const gone = new AbortController(); gone.abort(); return gone; })());
  await settled();
  assert.equal(made.length, 1, 'but not one that nobody needs');
  ask(TIP, 3);
  await settled();
  assert.deepEqual([ended.at(-1)[1], made.length, network.status.state], ['loading', 2, 'ready']);
});

test('what is asked stays whole for whoever asks, and nothing of him stays behind', async t => {
  const { network, pass } = await ready(t), asked = question(7), { signal } = new AbortController(), answer = network.answer(asked, { rank: TIP, signal });
  assert.equal(getEventListeners(signal, 'abort').length, 1);
  await pass(100);
  assert.deepEqual([(await answer).ratings.length, asked], [59, question(7)]);
  assert.equal(getEventListeners(signal, 'abort').length, 0);
});

test('each gets with his answer what the large network says of the other hands, and the small one says nothing of them', async t => {
  const { network, pass } = await ready(t, [{}, {}]), { signal } = new AbortController(), ask = n => network.answer(question(n), { rank: TABLE, signal });
  const small = ask(3);
  await pass(100);
  assert.equal((await small).hands, null);
  network.start('large');
  await settled();
  const answers = [ask(3), ask(4)];
  await pass(100);
  assert.deepEqual((await Promise.all(answers)).map(({ hands }) => [hands.length, ...new Set(hands)]), [[96, 2], [96, 3]], 'the second question of all, and the third');
});

test('it says how it stands, and how much has come by whole hundredths', async t => {
  const { network, states, made } = client(t, [{ loads: [{ loading: 0 }, { loading: .25 }, { loading: .254 }] }]);
  network.start('network');
  await settled();
  made[0].say({ ready: true });
  made[0].onerror({ message: 'the script is gone' });
  network.stop();
  assert.deepEqual(states, [{ state: 'loading', part: 0 }, { state: 'loading', part: .25 }, { state: 'ready', part: 1 }, { state: 'failed', part: 0 }, { state: 'off', part: 0 }]);
});
