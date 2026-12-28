import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { adviceFrom } from '../src/lib/advise.js';
import { NetworkClient } from '../src/lib/network-client.js';
import { helped, opponents, strong } from '../src/lib/players.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { clockFor, settled } from './fixtures/clock.js';
import { chance, sitDown } from './fixtures/evening.js';
import { leaves, MadeUpReckoner } from './fixtures/made-up-reckoner.js';
import { closed, last, MadeUpWorker } from './fixtures/made-up-worker.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });
globalThis.document ??= { baseURI: 'https://test.invalid/schafkopf/' };

/** An evening against the network, the small one or by its name the large one, with one of these workers for each time it is started. You say no, play your first card
 * and go on to the next deal, and every move is noted with its time. */
async function evening(t, workers, { chosen = () => 'klein', seed = 3, name = 'network', reckoner = new MadeUpReckoner(leaves) } = {}) {
  const clock = clockFor(t), made = [], states = [], moves = [];
  t.mock.method(console, 'warn', () => {});
  const network = new NetworkClient(({ state }) => states.push(state), () => {
    const next = workers[made.length];
    made.push(next instanceof Error ? null : new MadeUpWorker(next));
    if (next instanceof Error) throw next;
    return made.at(-1);
  });
  network.start(name);
  await settled();
  const opponent = opponents(chosen, { gross: strong(adviceFrom({ network, reckoner })), klein: helped(network) });
  const page = await sitDown(clock, { players: [null, opponent, opponent, opponent], pace: 'flott', random: chance(seed), Deal });
  let known = '';
  const pass = async ms => {
    for (const end = clock.now + ms; clock.now < end;) {
      const { choices, stage } = page.state;
      if (stage === 'bill') page.session.next();
      if (choices.length) page.session.choose(choices.includes(32) ? 32 : choices[0]);
      clock.pass(20);
      await settled();
      const { deal, moves: all } = page.saved, text = JSON.stringify([deal, all]);
      if (text === known) continue;
      const before = known ? JSON.parse(known) : [0, []], isSame = before[0] === deal;
      moves.push(...all.slice(isSame ? before[1].length : 0).map(move => ({ deal, move, at: clock.now })));
      known = text;
    }
  };
  return { clock, network, page, made, states, moves, pass };
}
/** The moves of the other three in the deal of this evening, each with what `answer` says to it. */
function theirs({ saved }, answer) {
  const deal = Deal.restore(saved.rules, saved.seat, saved.cards, []), made = [];
  for (const move of saved.moves) {
    if (deal.turn() !== 0) made.push([move, answer(deal)]);
    deal.play(move);
  }
  return made;
}

for (const kind of ['gross', 'klein']) test(`the network is asked for every move of the three, once for each of them, also where a single one is open, and the engine has the last word on a card: ${kind}`, async t => {
  // The highest of all games, a Solo-Tout, is over with the first trick that somebody else takes, and then there is nothing left to be counted: so the large
  // network plays here with some hands and not with others, by the sum of their numbers, and names the lowest game that it may.
  const wants = planes => planes.subarray(0, 32).reduce((sum, isHis, card) => sum + (isHis ? card : 0), 0) % 3 === 0;
  const lowest = (open, planes) => (open[33] ? (wants(planes) ? 33 : 32) : open.indexOf(1) < 32 ? last(open.slice(0, 32)) : open.indexOf(1)), rate = kind === 'klein' ? last : lowest;
  /** Counting that likes the last card of every second order. */
  const counts = question => (question.position.moves.length % 2 ? { card: question.order.at(-1), second: null } : leaves(question));
  let counted = 0, deals = 0;
  for (let seed = 3; seed < 23; seed++) {
    const reckoner = new MadeUpReckoner(counts), { page, made, states, pass } = await evening(t, [{ rate }], { seed, reckoner, chosen: () => kind, name: kind === 'gross' ? 'large' : 'network' });
    while (page.state.stage !== 'bill' && page.state.deal === 1) await pass(20);
    // Nobody has played the first one.
    if (page.state.deal > 1) { page.session.dispose(); t.mock.restoreAll(); continue; }
    let doubts = 0, asked = 0;
    const all = theirs(page, deal => {
      const { mask, planes } = deal.question(), open = [...mask.keys()].filter(move => mask[move]), move = rate([...mask], planes), position = kind === 'gross' ? deal.position() : null;
      let better = kind === 'gross' ? move : deal.corrected(move);
      // The highest game is a Solo-Tout, for which the engine leaves a thin hand to the small network. And whoever names it is asked again whether he plays.
      if (kind === 'klein' && move === 33 && deal.isThin() || deal.beforeYes()) doubts++;
      asked++;
      if (position) {
        // From the third trick on whoever counts is given the deal as he knows it, the cards as the network likes them, which says the same of all but the first, and
        // what that very answer said of the other hands.
        const question = reckoner.asked.shift();
        assert.deepEqual([question.position, question.order, question.rank, new Set(question.hands)], [position, [move, ...open.filter(other => other !== move)], 0, new Set([asked + doubts])]);
        better = counts(question).card;
      }
      if (better !== move) counted++;
      return better;
    });
    assert.equal(reckoner.asked.length, 0, 'nothing else is counted out');
    assert.ok(all.length > 24, `${all.length} moves`);
    assert.deepEqual(all.filter(([move, wanted]) => move !== wanted), []);
    assert.deepEqual([made.length, made[0].asked, states], [1, all.length + doubts, ['loading', 'ready']]);
    page.session.dispose();
    t.mock.restoreAll();
    deals += 1;
  }
  assert.ok(counted > 0 && deals > 5, `${counted} of the cards are the engine's, in ${deals} deals`);
});

test('each card of the others comes as long after the last one, whether there was a choice or not', async t => {
  const { page, pass, made } = await evening(t, [{ ms: 100 }]), gaps = [];
  await pass(60000);
  assert.ok(made[0].asked > 80);
  let lay = [null, null, null, null], since = 0;
  for (const { at, state: { view: { trick } } } of page.shown) {
    const lies = trick?.cards ?? [null, null, null, null], came = lies.findIndex((card, place) => card !== null && lay[place] === null);
    if (came > 1 && lies.filter(card => card !== null).length > 1) gaps.push(at - since);
    if (came >= 0) since = at;
    lay = lies;
  }
  assert.ok(gaps.length > 20, `${gaps.length} cards`);
  assert.deepEqual([...new Set(gaps)], [350]);
});

test('whoever counts his cards out plays within the pause that he makes anyway, and where that takes longer the table waits for him', async t => {
  const gaps = {};
  for (const ms of [0, 200, 1000]) {
    const reckoner = new MadeUpReckoner(), { page, clock, pass } = await evening(t, [{ ms: 100 }], { reckoner, chosen: () => 'gross', name: 'large' }), asked = new Map(), found = [];
    let before = null;
    while (clock.now < 120_000) {
      for (const question of reckoner.left) {
        if (!asked.has(question)) asked.set(question, clock.now);
        if (clock.now - asked.get(question) >= ms) question.say(leaves(question));
      }
      await pass(20);
      // How long each card that was counted out came after the one before it.
      const { deal, moves } = page.saved, isTheirs = before && before.deal === deal && moves.length === before.moves.length + 1 && [...asked.keys()].some(({ position }) => position.moves.length === before.moves.length && position.moves.join() === before.moves.join());
      if (!before || moves.length !== before.moves.length || deal !== before.deal) {
        if (isTheirs && page.shown.findLast(({ at }) => at < clock.now)?.state.stage === 'play') found.push(clock.now - before.at);
        before = { deal, moves, at: clock.now };
      }
    }
    page.session.dispose();
    t.mock.restoreAll();
    assert.ok(found.length > 20, `${found.length} cards after ${ms} ms`);
    gaps[ms] = [...new Set(found)];
  }
  // At this pace a card lies for 350 ms, of which the network has 100.
  assert.deepEqual([gaps[0], gaps[200]], [[350], [350]], 'as if nothing were counted');
  assert.ok(gaps[1000].length === 1 && gaps[1000][0] >= 1100 && gaps[1000][0] <= 1160, `${gaps[1000]}`);
});

test('until it is there the careful player moves in its place, and from then on the network', async t => {
  const { page, network, made, pass, moves } = await evening(t, [{ loads: [{ loading: .25 }] }]);
  await pass(4000);
  assert.ok(moves.length > 4);
  assert.deepEqual([made[0].asked, network.status], [0, { state: 'loading', part: .25 }]);
  made[0].say({ ready: true });
  await pass(4000);
  assert.ok(made[0].asked > 4);
  page.session.dispose();
});

test('an answer that comes late is dropped: the careful player has moved, no second move is made, and after three of them the network is let go', async t => {
  const { network, made, moves, pass, page } = await evening(t, [{ ms: 5300 }]);
  await pass(40000);
  assert.deepEqual([made[0].asked, made[0].hasEnded, network.status.state], [3, true, 'failed']);
  const times = moves.map(({ at }) => at), waits = times.filter((at, index) => index && at - times[index - 1] >= 4900);
  assert.equal(waits.length, 3, 'five seconds each, and then no more');
  const { saved } = page, deal = Deal.restore(saved.rules, saved.seat, saved.cards, saved.moves);
  assert.ok(saved.moves.length && deal, 'every move was open when it was made');
});

test('a closed move, an error and silence are no answers: the careful player moves, and after three in a row the network is let go', async t => {
  for (const [what, worker] of [['closed', { rate: closed }], ['error', { rate: () => new Error('no memory') }], ['silence', { rate: () => null }]]) {
    const { network, made, moves, pass, page } = await evening(t, [worker]);
    await pass(30000);
    assert.deepEqual([made.length, made[0].asked, made[0].hasEnded, network.status.state], [1, 3, true, 'failed'], what);
    assert.ok(moves.length > 25, `${what}: the evening goes on`);
    page.session.dispose();
    t.mock.restoreAll();
  }
});

test('one that fails now and then stays', async t => {
  let turn = 0;
  const { network, made, pass } = await evening(t, [{ rate: open => (++turn % 3 ? last(open) : new Error('now and then')) }]);
  await pass(15000);
  assert.ok(turn > 12);
  assert.deepEqual([made[0].hasEnded, network.status.state], [false, 'ready']);
});

test('files that do not come are asked for again after a minute, at once as the connection comes back, and no more once they are there', async t => {
  const missing = { loads: [{ loading: .5 }, { failed: 'network/x was not loaded' }] };
  const { network, states, made, pass } = await evening(t, [missing, missing, {}, {}]);
  assert.deepEqual(states, ['loading', 'loading', 'failed']);
  await pass(55000);
  assert.equal(made.length, 1);
  await pass(10000);
  assert.equal(made.length, 2);
  network.retry();
  await settled();
  assert.deepEqual([made.length, network.status.state], [3, 'ready']);
  network.retry();
  await pass(70000);
  assert.equal(made.length, 3);
});

test('whatever kept it from starting, it is tried again after a minute, after two more, after four, and so on up to half an hour', async t => {
  const clock = clockFor(t), born = [], kinds = [new Error('module workers are not supported'), { loads: [{ failed: 'no memory' }] }, { loads: [] }];
  t.mock.method(console, 'warn', () => {});
  let isWell = false, worker = null;
  const network = new NetworkClient(() => {}, () => {
    const kind = isWell ? {} : kinds[born.length % 3];
    born.push(clock.now);
    if (kind instanceof Error) throw kind;
    worker = new MadeUpWorker(kind);
    // Its script did not come: the browser says no more than that.
    if (!worker.loads.length) queueMicrotask(() => worker.onerror({}));
    return worker;
  });
  /** Somebody at the table asks for a move every ten seconds. */
  const pass = async minutes => {
    for (let turn = 0; turn < 6 * minutes; turn++) {
      clock.pass(10000);
      network.answer({ planes: new Uint8Array(1), mask: Uint8Array.of(1) }, { rank: 0, signal: new AbortController().signal }).catch(() => {});
      await settled();
    }
  };
  /** After how many minutes each time. */
  const waits = from => born.slice(from).map((at, index, all) => Math.floor((at - all[index - 1]) / 60000)).slice(1);
  network.start('network');
  await settled();
  await pass(125);
  assert.deepEqual([waits(0), network.status.state], [[1, 2, 4, 8, 16, 30, 30, 30].slice(0, born.length - 1), 'failed']);
  assert.ok(born.length > 7);
  // As the connection comes back it is tried at once, and the waits begin anew.
  const before = born.length;
  network.retry();
  await settled();
  assert.equal(born.length, before + 1);
  await pass(8);
  assert.deepEqual(waits(before), [1, 2, 4]);
  isWell = true;
  await pass(9);
  assert.equal(network.status.state, 'ready');
  // It has made its moves since, so that whatever comes next is the first time again.
  const workers = born.length;
  isWell = false;
  worker.onerror({ message: 'the script is gone' });
  await pass(4);
  assert.deepEqual([born.length - workers, network.status.state], [2, 'failed']);
});

test('one that was let go for its late answers is tried again, and has one chance only until it has made a move', async t => {
  const { network, made, pass } = await evening(t, [{ ms: 5300 }, { ms: 5300 }, {}]);
  await pass(20000);
  assert.deepEqual([made.length, made[0].asked, network.status.state], [1, 3, 'failed']);
  await pass(70000);
  assert.deepEqual([made.length, made[1].asked, network.status.state], [2, 1, 'failed']);
  await pass(130000);
  assert.deepEqual([made.length, network.status.state], [3, 'ready']);
  assert.ok(made[2].asked > 4);
  // From then on three have to be late in a row again.
  made[2].ms = 5300;
  const { asked } = made[2];
  await pass(12000);
  assert.deepEqual([made[2].asked - asked, network.status.state], [3, 'ready']);
  await pass(6000);
  assert.equal(network.status.state, 'failed');
});

test('one that stands still on its way is let go after a minute and a half in which nothing was heard of it, and tried again', async t => {
  const { network, made, states, pass, moves } = await evening(t, [{ loads: [{ loading: .5 }] }, {}]);
  await pass(80000);
  made[0].say({ loading: .6 });
  await pass(80000);
  assert.deepEqual([made.length, network.status], [1, { state: 'loading', part: .6 }], 'it has said something in time');
  await pass(12000);
  assert.deepEqual([made[0].hasEnded, network.status.state], [true, 'failed']);
  const { length } = moves;
  await pass(70000);
  assert.deepEqual([made.length, network.status.state], [2, 'ready']);
  assert.ok(moves.length > length + 20 && made[1].asked > 0);
  await pass(100000);
  assert.deepEqual([made.length, states.at(-1)], [2, 'ready'], 'once it is ready it may be silent');
});

test('one that broke is tried again too, at once as the connection comes back', async t => {
  const { network, made, pass } = await evening(t, [{ loads: [] }, {}]);
  made[0].onerror({ message: 'its script did not come' });
  assert.equal(network.status.state, 'failed');
  await pass(3000);
  network.retry();
  await settled();
  assert.deepEqual([made.length, network.status.state], [2, 'ready']);
});

test('a browser too old for the worker, and a worker that breaks, leave the careful player at the table', async t => {
  const old = await evening(t, [new Error('module workers are not supported')]);
  await old.pass(5000);
  assert.deepEqual([old.states, old.moves.length > 5], [['loading', 'failed'], true]);
  old.page.session.dispose();
  t.mock.restoreAll();
  const { network, made, pass, moves } = await evening(t, [{ rate: () => null }]);
  await pass(1000);
  const { length } = moves;
  made[0].onerror({ message: 'the script is gone' });
  await settled();
  assert.deepEqual([made[0].hasEnded, network.status.state], [true, 'failed']);
  await pass(3000);
  assert.ok(moves.length > length + 3, 'whoever was asked has moved all the same');
});

test('the choice of the opponents holds from the next move on, lets the network go and brings it back', async t => {
  let opponent = 'klein';
  const { network, made, pass, moves } = await evening(t, [{}, {}], { chosen: () => opponent });
  await pass(4000);
  opponent = 'einfach';
  network.stop();
  const { asked } = made[0], { length } = moves;
  await pass(4000);
  assert.deepEqual([made[0].hasEnded, made[0].asked, network.status], [true, asked, { state: 'off', part: 0 }]);
  assert.ok(moves.length > length + 4);
  opponent = 'klein';
  network.start('network');
  await settled();
  await pass(4000);
  assert.ok(made.length === 2 && made[1].asked > 4);
});

test('there is one network at a time: another one lets the first go, also on its way, and what that one still says is taken for nothing', async t => {
  const { network, made, moves, pass } = await evening(t, [{ ms: 300 }, { loads: [{ loading: .5 }] }, { loads: [{ loading: .25 }], ms: 300 }]);
  const loaded = () => [made.map(({ name }) => name), made.map(({ hasEnded }) => hasEnded), network.status];
  while (!made[0].asked) await pass(20);
  const { length } = moves;
  network.start('network');
  assert.equal(made.length, 1, 'it is there already');
  network.start('large');
  await settled();
  assert.deepEqual(loaded(), [['network', 'large'], [true, false], { state: 'loading', part: .5 }]);
  await pass(2000);
  assert.ok(moves.length > length, 'the careful player has moved for the one that went, and goes on');
  network.start('network');
  await settled();
  // As if they had spoken just before they were let go.
  for (const gone of made.slice(0, 2)) gone.onmessage({ data: { ready: true } });
  assert.deepEqual(loaded(), [['network', 'large', 'network'], [true, true, false], { state: 'loading', part: .25 }]);
  made[2].say({ ready: true });
  while (!made[2].asked) await pass(20);
  const [{ id, mask }] = made[2].questions, open = [...mask], before = moves.length;
  for (const gone of made.slice(0, 2)) gone.onmessage({ data: { id, ratings: Float32Array.from(open, (can, move) => (can ? -move : -Infinity)) } });
  await pass(200);
  assert.equal(moves.length, before, 'nobody moves before the right one has answered');
  await pass(200);
  assert.ok(moves.length > before && moves[before].move === last(open));
});

test('a large network that has failed is the one that is tried again', async t => {
  const { network, made, pass } = await evening(t, [{}, { loads: [{ failed: 'network/large was not loaded' }] }, { loads: [{ failed: 'no memory' }] }, {}]);
  network.start('large');
  await settled();
  assert.equal(network.status.state, 'failed');
  await pass(65000);
  network.retry();
  await settled();
  assert.deepEqual([made.map(({ name }) => name), network.status.state], [['network', 'large', 'large', 'large'], 'ready']);
});

test('another choice begins anew: it is tried again after a minute, however often the one before has failed', async t => {
  const fails = { loads: [{ failed: 'no memory' }] }, { network, made, pass } = await evening(t, [fails, fails, fails, fails, {}]);
  await pass(190000);
  assert.deepEqual([made.length, network.status.state], [3, 'failed'], 'after a minute, and after two more');
  network.start('large');
  await settled();
  assert.deepEqual([made.length, network.status.state], [4, 'failed']);
  await pass(65000);
  assert.deepEqual([made.at(-1).name, network.status.state], ['large', 'ready']);
});

test('an answer to a deal that is over moves nobody in the next one', async t => {
  const { page, made, pass, clock } = await evening(t, [{ ms: 300 }]);
  while (!made[0].asked) await pass(20);
  page.session.restart();
  const { cards, deal } = page.saved;
  clock.pass(300);
  await settled();
  assert.deepEqual([page.saved.cards, page.saved.deal, page.saved.moves], [cards, deal, []]);
  page.session.dispose();
});
