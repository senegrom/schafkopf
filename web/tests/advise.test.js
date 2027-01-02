import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FILES } from '../network/files.js';
import { adviceFrom, kiName } from '../src/lib/advise.js';
import { helped, strong } from '../src/lib/players.js';
import { Reckoner } from '../src/lib/reckoner.js';
import { RULES } from '../src/lib/settings.js';
import { card, cards } from './fixtures/cards.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { MadeUpNetwork, rated } from './fixtures/made-up-network.js';
import { leaves, MadeUpReckoner } from './fixtures/made-up-reckoner.js';
import { networkInNode } from './fixtures/network-in-node.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';
import { WorkerInNode } from './fixtures/worker-in-node.js';

const PASS = 32, PLAY = 33, RUF_EICHEL = 34, WENZ = 37, SOLO_HERZ = 45, TOUT = 47, TOUT_HERZ = 55, KONTRA = 57, RUFE = [34, 35, 36];
const { signal } = new AbortController();
const openIn = mask => [...mask.keys()].filter(move => mask[move]);
/** A network that is this much for its moves, one question after another, and the open moves of each question. */
function network(...answers) {
  const asked = [], answer = async ({ mask }) => { asked.push(openIn(mask)); return { ratings: rated(mask, answers[asked.length - 1]), hands: null }; };
  return { asked, answer };
}
const READY = { state: 'ready', part: 1 };
/** What the KI advises where its network answers this, and counting leaves every card as it is unless the test has it otherwise. */
const advise = (answer, seen, reckoner = new MadeUpReckoner(leaves), how = { rank: 1, signal }) => adviceFrom({ network: { answer, status: READY }, reckoner })(seen, how);
/** Whoever counts in the worker does not come. */
const NOBODY = { wake() {}, async best() { throw Object.assign(new Error('nobody counts'), { missing: 'failed' }); } };
/** The engine in its own worker, as in the page. */
const inItsWorker = t => {
  const reckoner = new Reckoner(() => new WorkerInNode(new URL('../src/lib/reckoner.worker.js', import.meta.url)));
  t.after(() => reckoner.stop());
  return reckoner;
};
// The first to speak has three small trumps and no Sau, the second a hand full of trumps.
const HANDS = cards('H9 H8 H7 E8 GK G8 S10 S7 EO GO HO GU HA H10 HK E7 EU HU SU SO EA GA SA E9 E10 EK G10 G9 G7 SK S9 S8');
const deal = moves => Deal.restore(RULES, 0, HANDS, moves);
const short = ({ move, by, alone }) => [move, by, alone];
const best = (numbers, open) => open.reduce((best, move) => (numbers[move] > numbers[best] ? move : best));

test('what the network is most for is the advice, with hardly a trump as with many, and it is asked once', async () => {
  for (const [said, first, other] of [[[], PLAY, PASS], [[], PASS, PLAY], [[PASS], PLAY, PASS], [[PASS, PLAY, PASS], PLAY, PASS]]) {
    const { asked, answer } = network({ [first]: .9, [other]: .1 }), advice = await advise(answer, deal(said));
    assert.deepEqual([short(advice), asked], [[first, 'ki', first], [[PASS, PLAY]]]);
    assert.deepEqual(advice.shares.map(({ move, part }) => [move, Math.round(part * 100)]), [[first, 90], [other, 10]]);
  }
});

test('whoever names a game with a hand on which the network plays less than once in a hundred times gets no advice, and with any other hand its first choice, also a Tout', async () => {
  // The first has said yes with his three small trumps, and the others have passed.
  const yes = [PLAY, PASS, PASS, PASS], TOUTS = { [TOUT_HERZ]: .9, [SOLO_HERZ]: .1 }, wrong = network({ [PASS]: .991, [PLAY]: .009 });
  await assert.rejects(advise(wrong.answer, deal(yes)), { missing: 'passed' });
  assert.deepEqual(wrong.asked, [[PASS, PLAY]], 'what it would have said before, and nothing more');
  // Where it is for "Weiter", but not that much, it has learned what to name after a yes.
  for (const part of [.6, .48, .011]) {
    const right = network({ [PLAY]: part, [PASS]: 1 - part }, TOUTS);
    assert.deepEqual([short(await advise(right.answer, deal(yes))), right.asked.length], [[TOUT_HERZ, 'ki', TOUT_HERZ], 2], `a yes of ${part}`);
  }
  // The question before is the last one that he was asked: he has said yes twice, against somebody who went higher.
  const higher = deal([PLAY, PLAY, PLAY, PASS, PASS, PASS]);
  assert.deepEqual([higher.view().phase, higher.turn()], ['name', 0]);
  await assert.rejects(advise(network({ [PASS]: 1 }).answer, higher), { missing: 'passed' });
});

test('to the second question for Kontra it says what it would have said before the lead if that was one, with the shares of then, and else what it says now', async () => {
  // The third plays a Herz-Solo, and as the second leads nobody has said Kontra yet.
  const asked = deal([PASS, PLAY, PASS, PASS, SOLO_HERZ]), question = share => ({ [KONTRA]: share, [PASS]: 1 - share });
  while (asked.turn() !== 0 || asked.beforeLead() === null) asked.play(asked.view().phase === 'play' ? asked.choices()[0] ?? asked.plain(.5) : PASS);
  assert.deepEqual([asked.view().phase, asked.view().repeats, asked.beforeLead().mask], ['kontra', true, asked.question().mask]);
  assert.notDeepEqual(asked.beforeLead().planes, asked.question().planes, 'no card lay there then');
  for (const [lead, now, wanted, part, times] of [[.6, .01, KONTRA, .6, 1], [.4, .9, KONTRA, .9, 2], [.4, .1, PASS, .9, 2]]) {
    const { answer, asked: questions } = network(question(lead), question(now)), advice = await advise(answer, asked);
    assert.deepEqual([short(advice), Math.round(advice.shares[0].part * 100) / 100, questions.length], [[wanted, 'ki', wanted], part, times], `${lead}, then ${now}`);
  }
  // Whoever moves at the table has said no to the first one just now, and is asked nothing but the second.
  for (const now of [KONTRA, PASS]) {
    const { answer, asked: questions } = network({ [now]: .9, [KONTRA + PASS - now]: .1 }), move = await strong(adviceFrom({ network: { answer, status: READY }, reckoner: new MadeUpReckoner(leaves) }))(asked, signal);
    assert.deepEqual([move, questions], [now, [[PASS, KONTRA]]]);
  }
  asked.free();
});

// A Wenz whose player leads to the sixth trick with EU G10 G7, while HU and SU are out.
const WENZ_HANDS = cards('GO H8 SU S10 E9 EK G9 SA EA G7 GK G10 EU GU H9 HA E10 G8 S8 S9 E7 EO H7 H10 E8 HU SO SK GA HO HK S7');
const NO = [PASS, PASS, PASS, PASS], WENZ_MOVES = [PASS, PLAY, PASS, PASS, WENZ, ...NO, ...cards('SA'), ...NO, ...cards('GU S8 S7 HA H7 HK H8 GK G8 GA GO SO S10 H9 S9 E9 EA E7 E8')];
/** The same deal after so many cards. Around the first one everybody is asked for Kontra. */
const wenz = played => Deal.restore(RULES, 0, WENZ_HANDS, WENZ_MOVES.slice(0, played ? 13 + played : 9));

test('a card that is counted out as paid more takes the place of the first choice, in the worker as on the page, and what the network said is still told', async t => {
  const [unter, ten, seven] = cards('EU G10 G7'), sixth = wenz(20);
  for (const [how, reckoner] of Object.entries({ worker: inItsWorker(t), onThisThread: reckonerInNode, onThePage: NOBODY })) {
    const advice = await advise(network({ [ten]: .5, [unter]: .3, [seven]: .2 }).answer, sixth, reckoner);
    assert.deepEqual([short(advice), advice.shares.map(({ move }) => move), advice.second], [[unter, 'counted', ten], [ten, unter, seven], null], how);
    const stays = await advise(network({ [unter]: .4, [seven]: .35, [ten]: .25 }).answer, sixth, reckoner);
    assert.deepEqual([short(stays), stays.second], [[unter, 'ki', unter], null], `${how}: a card that stays is the network's, and nobody would play the second`);
  }
  sixth.free();
});

test('from the second trick on whoever counts is given the deal as its player knows it, the order of the network and what that says of the other hands; before that, and for a single card, he is not asked', async () => {
  const hands = Float32Array.from({ length: 96 }, (_, at) => at), seen = { asked: 0, not: 0 };
  for (let played = 0; played <= 20; played += 1) {
    const deal = wenz(played), order = openIn(deal.question().mask).toReversed(), last = order.at(-1), reckoner = new MadeUpReckoner(({ order }) => ({ card: order.at(-1), second: null }));
    const advice = await advise(async ({ mask }) => ({ ratings: Float32Array.from(mask, (isOpen, move) => (isOpen ? move / 100 : -Infinity)), hands }), deal, reckoner);
    assert.equal(reckoner.woken, 1, 'he is there by the time he is needed');
    if (played >= 4 && order.length > 1) {
      const [{ position, order: given, hands: read, rank, signal: whose }] = reckoner.asked;
      assert.deepEqual([reckoner.asked.length, position, given, read === hands, rank, whose === signal], [1, deal.position(), order, true, 1, true], `after ${played} cards`);
      assert.deepEqual([short(advice), advice.second], [[last, 'counted', order[0]], null]);
      seen.asked += 1;
    } else {
      assert.deepEqual([reckoner.asked.length, short(advice), advice.second], [0, [order[0], 'ki', order[0]], order[1] ?? null], `after ${played} cards`);
      seen.not += 1;
    }
    deal.free();
  }
  assert.ok(seen.asked > 8 && seen.not > 4, JSON.stringify(seen));
});

test('where nobody counts in time the engine on the page does it, and whoever is dropped is not counted for', async () => {
  const [unter, ten, seven] = cards('EU G10 G7'), says = { [ten]: .5, [unter]: .3, [seven]: .2 };
  for (const missing of ['failed', 'late', 'off']) {
    const reckoner = new MadeUpReckoner(), deal = wenz(20), advice = advise(network(says).answer, deal, reckoner);
    await new Promise(setImmediate);
    reckoner.left[0].fail(missing);
    assert.deepEqual(short(await advice), [unter, 'counted', ten], missing);
    deal.free();
  }
  const reckoner = new MadeUpReckoner(), deal = wenz(20), abort = new AbortController(), advice = advise(network(says).answer, deal, reckoner, { rank: 0, signal: abort.signal });
  await new Promise(setImmediate);
  abort.abort();
  await assert.rejects(advice, { missing: 'dropped' });
  deal.free();
});

test('the engine on the page counts once for the table, and for a tip once more for a second choice that is nearly as good, as nothing on the screen moves meanwhile', async () => {
  const [unter, ten, seven] = cards('EU G10 G7'), order = [unter, seven, ten], sixth = wenz(20), near = { [unter]: .4, [seven]: .35, [ten]: .25 }, far = { [unter]: .6, [seven]: .3, [ten]: .1 };
  for (const [rank, says, wanted] of [[0, near, [order]], [1, near, [order, [seven, unter, ten]]], [1, far, [order]]]) {
    const orders = [], seen = { question: () => sixth.question(), beforeYes: () => null, beforeLead: () => null, position: () => sixth.position(), counted: order => { orders.push(order); return order[0]; } };
    const { move, second } = await advise(network(says).answer, seen, NOBODY, { rank, signal });
    assert.deepEqual([move, second, orders], [unter, wanted.length > 1 ? seven : null, wanted]);
  }
  sixth.free();
});

test('the KI has another name with every change of how it comes to a card, or a review would go on showing what it has said before', () => {
  // How the engine counts, and how much of it, and what a card costs by that, without the comments and the tests.
  const read = name => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8').split('#[cfg(test)]')[0].replace(/\/\/.*$/gm, '').replace(/\s+/g, ' ');
  const efforts = read('engine/schafkopf-wasm/src/deal.rs').match(/const (EFFORT|LATER|TO_LOOK_BACK|TO_FIND_OUT_WHEN)[^;]*;/g), sum = createHash('sha256').update(read('engine/schafkopf-core/src/count.rs') + efforts.join() + read('web/src/lib/cost.js')).digest('hex').slice(0, 12);
  assert.deepEqual([kiName(FILES.large), efforts.length, sum], [`${FILES.large.sha256.slice(0, 12)} 4`, 4, '5832865081dd'], 'if it counts otherwise now, WAY in advise.js gets the next number, which stands here with the new sum; if it only tells more of the same numbers, the new sum alone');
});

test('for a tip and for whoever looks back at a deal it can be counted how much less the other cards bring than the one that the KI would play; whoever moves at the table is not given that, and nobody waits a moment for it', async () => {
  const [unter, ten, seven] = cards('EU G10 G7'), says = { [ten]: .5, [unter]: .3, [seven]: .2 }, sixth = wenz(20), hands = new Float32Array(96).fill(.5), answer = async ({ mask }) => ({ ratings: rated(mask, says), hands });
  const less = [{ card: ten, less: 7, error: 1 }, { card: seven, less: 0, error: 0 }];
  for (const [rank, plays, order] of [[0, unter], [1, unter, [unter, ten, seven]], [1, seven, [seven, ten, unter]], [2, unter, [unter, ten, seven]], [2, ten, [ten, unter, seven]], [2, seven, [seven, ten, unter]]]) {
    const reckoner = new MadeUpReckoner(() => ({ card: plays, second: null }), () => less), advice = await advise(answer, sixth, reckoner, { rank, signal });
    assert.deepEqual([advice.move, Boolean(advice.apart), reckoner.asked.length], [plays, rank > 0, 1], 'the card alone is counted, and nothing after it');
    if (!rank) continue;
    const abort = new AbortController();
    assert.equal(await advice.apart(abort.signal), less);
    const [, { isApart, ...asked }] = reckoner.asked;
    assert.deepEqual([isApart, asked.rank, asked.order, asked.position, asked.hands === hands, asked.signal === abort.signal], [true, rank, order, sixth.position(), true, true], 'its own card first, whether the network or the counting has chosen it');
  }
  sixth.free();
  // Before the second trick, and for a word, there is nothing to be counted.
  for (const moves of [WENZ_MOVES.slice(0, 9), []]) {
    const early = Deal.restore(RULES, 0, WENZ_HANDS, moves), { apart } = await advise(async ({ mask }) => ({ ratings: Float32Array.from(mask, isOpen => (isOpen ? 0 : -Infinity)), hands }), early, undefined, { rank: 2, signal });
    assert.equal(apart, null);
    early.free();
  }
});

test('for whoever looks back at a deal alone it can be looked for when one card would have been better than another, and nobody else is given that or waits for it', async () => {
  const [unter, ten, seven] = cards('EU G10 G7'), says = { [ten]: .5, [unter]: .3, [seven]: .2 }, sixth = wenz(20), hands = new Float32Array(96).fill(.5), answer = async ({ mask }) => ({ ratings: rated(mask, says), hands }), only = { place: 3, card: card('GA'), suit: null };
  for (const rank of [0, 1, 2]) {
    const reckoner = new MadeUpReckoner(() => ({ card: unter, second: null }), () => [], () => only), advice = await advise(answer, sixth, reckoner, { rank, signal }), abort = new AbortController();
    assert.deepEqual([Boolean(advice.onlyIf), reckoner.asked.length], [rank > 1, 1]);
    if (rank < 2) continue;
    assert.equal(await advice.onlyIf(seven, ten, abort.signal), only);
    const { isCase, hands: read, signal: whose, ...asked } = reckoner.asked[1];
    assert.deepEqual([isCase, asked.card, asked.beside, asked.rank, asked.position, read === hands, whose === abort.signal], [true, seven, ten, 2, sixth.position(), true, true]);
  }
  sixth.free();
  const early = Deal.restore(RULES, 0, WENZ_HANDS, WENZ_MOVES.slice(0, 9));
  assert.equal((await advise(answer, early, undefined, { rank: 2, signal })).onlyIf, null, 'before the second trick there is nothing to be counted');
  early.free();
});

test('what is counted for it is what the engine says of that very position, in the worker as on this thread', async t => {
  const hands = Float32Array.from({ length: 96 }, (_, at) => at * 7 % 13 / 4), answer = async ({ mask }) => ({ ratings: Float32Array.from(mask, (isOpen, move) => (isOpen ? move % 5 : -Infinity)), hands });
  for (const played of [8, 20]) for (const reckoner of [inItsWorker(t), reckonerInNode]) {
    const deal = wenz(played), { move, shares, apart, onlyIf } = await advise(answer, deal, reckoner, { rank: 2, signal }), order = [move, ...shares.map(({ move }) => move).filter(other => other !== move)];
    assert.deepEqual(await apart(signal), deal.apart(order, hands), `after ${played} cards`);
    assert.deepEqual(await onlyIf(order[1], move, signal), deal.onlyIf(order[1], move, hands), `after ${played} cards`);
    deal.free();
  }
});

test('where the network has no answer there is no advice', async () => {
  const late = async () => { throw Object.assign(new Error('It answers too late'), { missing: 'late' }); };
  for (const moves of [[], [PLAY, PASS, PASS, PASS]]) await assert.rejects(advise(late, deal(moves)), { missing: 'late' });
  // A network that is broken says something, but no numbers.
  await assert.rejects(advise(async () => ({ ratings: new Float32Array(59).fill(NaN), hands: null }), deal([])), /no open move/);
});

/** A network by chance, and the same whenever it is asked the same: so much for each move, for a Rufspiel more than for others and for a Tout less, which would be
 * over with the first trick, and what it says of the other hands. `yes`: how much more for "Ich spiele", each time that this is asked. */
function byChance(random, yes) {
  const said = new Map(), more = move => (RUFE.includes(move) ? 2 : move === PLAY ? yes() : move >= TOUT && move < KONTRA ? -3 : 0);
  return async ({ planes, mask }) => {
    const key = createHash('sha256').update(planes).update(mask).digest('hex');
    if (!said.has(key)) said.set(key, { ratings: Float32Array.from({ length: 59 }, (_, move) => 4 * random() + more(move)), hands: Float32Array.from({ length: 96 }, () => 6 * random()) });
    return said.get(key);
  };
}
/** The network's client for a player, who has to say that the table goes first. */
const asClient = answer => ({ status: READY, answer: (asked, how) => { assert.deepEqual(how, { rank: 0, signal }, 'the table goes first'); return answer(asked); } });

/** Counting by chance, and the same whenever it is asked the same. */
function countsByChance(random) {
  const said = new Map();
  return new MadeUpReckoner(({ position, order, hands }) => {
    const key = JSON.stringify([position, order, hands[0]]);
    if (!said.has(key)) said.set(key, random() < .7 ? { card: order[0], second: order[1] } : { card: order[Math.floor(random() * order.length)], second: null });
    return said.get(key);
  });
}

// Where the worker does not come it is the engine on the page that counts, from the fourth trick on.
for (const isThere of [true, false]) test(`in 200 deals no rule of thumb is asked for the advice, which is the first choice, or the card that is counted out by what the network says of the other hands, ${isThere ? 'in the worker' : 'on the page'}, and the strong opponent makes just that move`, async () => {
  const random = chance(11), answer = byChance(random, () => (random() < .3 ? -8 : -1)), reckoner = isThere ? countsByChance(random) : NOBODY, player = strong(adviceFrom({ network: asClient(answer), reckoner })), seen = { ki: 0, counted: 0, fourth: 0, thinks: 0, passed: 0, against: 0, else: 0 };
  /** How much it was for a yes as it was asked for that. */
  const forYes = async asked => { const { ratings } = await answer(asked); return 1 / (1 + Math.exp(ratings[PASS] - ratings[PLAY])); };
  for (let number = 0; number < 200; number += 1) {
    const table = Deal.fresh(RULES, number % 4, number, 77);
    while (table.turn() >= 0) {
      const asked = table.question(), open = openIn(asked.mask), { ratings: numbers, hands } = await answer(asked), first = best(numbers, open), order = open.toSorted((a, b) => numbers[b] - numbers[a]), before = table.beforeYes();
      // What the advice may ask of the deal, and it has nothing else of it.
      const position = table.position(), asks = { question: () => table.question(), beforeYes: () => table.beforeYes(), beforeLead: () => table.beforeLead(), position: () => position, counted: (...given) => table.counted(...given) };
      const tricks = table.view().won.reduce((sum, won) => sum + won, 0), counted = !isThere ? table.counted(order, hands) : position ? (await reckoner.best(position, order, hands, { rank: 0, signal })).card : first;
      seen.against += Number(before !== null && await forYes(before) < .5);
      if (before && await forYes(before) < .01) {
        await assert.rejects(advise(answer, asks, reckoner), { missing: 'passed' });
        await assert.rejects(player(table, signal), { missing: 'passed' });
        seen.passed += 1;
      } else {
        const advice = await advise(answer, asks, reckoner), how = `deal ${number}, trick ${tricks}`;
        assert.deepEqual([advice.move, advice.alone, await player(table, signal)], [counted, first, counted], how);
        assert.ok(advice.move === first || tricks > (isThere ? 0 : 2) && advice.move < PASS, how);
        assert.equal(advice.by, advice.move === first ? 'ki' : 'counted', how);
        assert.deepEqual(advice.shares.map(({ move }) => move), order, 'every open move has its share, and no other');
        const weights = open.map(move => Math.exp(numbers[move])), whole = weights.reduce((sum, weight) => sum + weight, 0);
        for (const { move, part } of advice.shares) assert.ok(Math.abs(part - weights[open.indexOf(move)] / whole) < 1e-9, 'and that is the network\'s');
        seen[advice.by] += 1;
        seen.fourth += Number(advice.by === 'counted' && tricks === 3);
        // Where any deals that fit would have it otherwise, and where a rule of thumb would.
        seen.thinks += Number(tricks > 3 && counted !== table.counted(order));
        seen.else += Number(first === PLAY && table.isThin() || first < PASS && tricks < 2 && table.corrected(first) !== first);
      }
      // Now and then somebody says yes against it.
      table.play(open.includes(PLAY) && number % 5 === 0 ? PLAY : before ? order[0] : counted);
    }
    table.free();
  }
  assert.ok(seen.ki > 3000 && seen.counted > 100 && seen.fourth > 20 && seen.thinks > 20 && seen.passed > 5 && seen.against > seen.passed + 5 && seen.else > 50, JSON.stringify(seen));
});

test('the small network at the table has the rules of thumb at its side, as before: a hand too thin for a Rufspiel, no Tout after a wrong yes, and the last word on a card', async () => {
  const random = chance(12), answer = byChance(random, () => 0), player = helped(asClient(answer)), seen = { alone: 0, thin: 0, passed: 0, corrected: 0 };
  for (let number = 0; number < 200; number += 1) {
    const table = Deal.fresh(RULES, number % 4, number, 77);
    while (table.turn() >= 0) {
      const asked = table.question(), open = openIn(asked.mask), { ratings: numbers } = await answer(asked), alone = best(numbers, open), after = alone === PLAY && table.isThin() ? table.ifYes() : null, before = table.beforeYes();
      const isThin = after !== null && RUFE.includes(best((await answer(after)).ratings, openIn(after.mask))), hasPassed = before !== null && best((await answer(before)).ratings, openIn(before.mask)) === PASS;
      const plain = open.filter(move => move < TOUT), wanted = isThin ? PASS : hasPassed ? (plain.length ? best(numbers, plain) : null) : table.corrected(alone);
      if (wanted === null) await assert.rejects(player(table, signal), /nothing else to name/);
      else assert.equal(await player(table, signal), wanted, `deal ${number}`);
      seen[isThin ? 'thin' : hasPassed ? 'passed' : wanted === alone ? 'alone' : 'corrected'] += 1;
      table.play(open.includes(PLAY) && number % 5 === 0 ? PLAY : wanted ?? alone);
    }
    table.free();
  }
  assert.ok(seen.alone > 3000 && seen.thin > 20 && seen.passed > 5 && seen.corrected > 100, JSON.stringify(seen));
  // Where everybody goes on as long as he can, somebody has promised a Tout and can name nothing else.
  const table = deal([]);
  while (table.view().phase === 'say') table.play(table.question().mask[PLAY] ? PLAY : PASS);
  const [tout] = openIn(table.question().mask);
  assert.ok(tout >= TOUT);
  await assert.rejects(helped(asClient(network({ [tout]: 1 }, { [PASS]: 1 }).answer))(table, signal), /nothing else to name/);
  assert.equal(await helped(asClient(network({ [tout]: 1 }, { [PLAY]: 1 }).answer))(table, signal), tout);
  // It says first which game it would be.
  const thin = network({ [PLAY]: 1 }, { [RUF_EICHEL]: 1 }), good = network({ [PLAY]: 1 }, { [WENZ]: 1 });
  assert.deepEqual([await helped(asClient(thin.answer))(deal([]), signal), await helped(asClient(good.answer))(deal([]), signal), thin.asked.length], [PASS, PLAY, 2]);
});

test('neither has a move where the network has no answer, and the question says when nobody waits for it any more', async () => {
  const reckoner = new MadeUpReckoner(leaves), byTheLarge = network => strong(adviceFrom({ network, reckoner }));
  for (const player of [byTheLarge, helped]) {
    const asked = new MadeUpNetwork(), abort = new AbortController(), answer = player(asked)(deal([PASS]), abort.signal);
    assert.deepEqual([asked.left.length, asked.left[0].rank, asked.left[0].signal === abort.signal], [1, 0, true]);
    abort.abort();
    await assert.rejects(answer, { missing: 'dropped' });
    asked.stand('failed');
    await assert.rejects(player(asked)(deal([PASS]), signal), { missing: 'failed' });
    assert.deepEqual([asked.asked.length, reckoner.woken], [1, 1], 'without the network nobody has to count, nor for the small one');
  }
});

// What counting makes of a card of the large network is held to Python too, with the engine in its own worker.
for (const [name, count, least, late] of [['network', 8, 25, 0], ['large', 3, 7, 30]]) test(`the shares are those of the same network in Python, and the first of them is the move that it made there: ${name}`, async t => {
  const advise = adviceFrom({ network: await networkInNode(name), reckoner: inItsWorker(t) });
  const deals = JSON.parse(readFileSync(new URL(`./fixtures/${name}-deals.json`, import.meta.url))).slice(0, count);
  let asked = 0, compared = 0, counted = 0, changed = 0;
  for (const { seed, decisions } of deals) {
    const table = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), left = [...decisions];
    while (table.turn() >= 0) {
      const open = openIn(table.question().mask), [, played, numbers, card] = open.length > 1 ? left.shift() : [null, open[0]], advice = await advise(table, { rank: 1, signal });
      assert.deepEqual([advice.alone, advice.shares[0].move, advice.shares.length], [played, played, open.length], `deal ${seed}`);
      assert.ok(Math.abs(advice.shares.reduce((sum, { part }) => sum + part, 0) - 1) < 1e-9);
      if (numbers) {
        const most = Math.max(...numbers), weights = numbers.map(number => Math.exp(number - most)), whole = weights.reduce((sum, weight) => sum + weight, 0);
        for (const { move, part } of advice.shares) assert.ok(Math.abs(part - weights[open.indexOf(move)] / whole) < .001, `deal ${seed}, move ${move}: ${part}`);
        compared += 1;
      }
      if (card !== undefined) {
        assert.equal(advice.move, card, `deal ${seed}: counted out`);
        counted += 1;
        changed += Number(card !== played);
      }
      asked += 1;
      table.play(played);
    }
    table.free();
  }
  assert.ok(asked > 30 * count && compared >= least && counted >= late && changed >= Math.sign(late), `${asked} questions, ${compared} of them with numbers, ${counted} counted out and ${changed} changed`);
});
