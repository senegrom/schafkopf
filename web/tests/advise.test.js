import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { advise } from '../src/lib/advise.js';
import { gameOf } from '../src/lib/screen.js';
import { strong } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import { cards } from './fixtures/cards.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { MadeUpNetwork, rated } from './fixtures/made-up-network.js';
import { networkInNode } from './fixtures/network-in-node.js';

const PASS = 32, PLAY = 33, RUF_EICHEL = 34, WENZ = 37, RUFE = [34, 35, 36];
const { signal } = new AbortController();
const openIn = mask => [...mask.keys()].filter(move => mask[move]);
/** A network that is this much for its moves, one question after another, and the open moves of each question. */
function network(...says) {
  const asked = [], ratings = async ({ mask }) => { asked.push(openIn(mask)); return rated(mask, says[asked.length - 1]); };
  return { asked, ratings };
}
// The first to speak has three small trumps and no Sau, the second a hand full of trumps.
const HANDS = cards('H9 H8 H7 E8 GK G8 S10 S7 EO GO HO GU HA H10 HK E7 EU HU SU SO EA GA SA E9 E10 EK G10 G9 G7 SK S9 S8');
const deal = moves => Deal.restore(RULES, 0, HANDS, moves);
const moves = ({ shares }) => shares.map(({ move }) => move);

test('with hardly a trump the network names its game before it says that it plays, and passes if it is a Rufspiel', async () => {
  for (const [named, move, by] of [[RUF_EICHEL, PASS, 'thin'], [RUF_EICHEL + 1, PASS, 'thin'], [RUF_EICHEL + 2, PASS, 'thin'], [WENZ, PLAY, 'ki'], [45, PLAY, 'ki'], [47, PLAY, 'ki']]) {
    const { asked, ratings } = network({ [PLAY]: .6, [PASS]: .4 }, { [named]: 1 }), advice = await advise(ratings, deal([]));
    assert.deepEqual([advice.move, advice.by, advice.alone, moves(advice)], [move, by, PLAY, [PLAY, PASS]], `game ${named}`);
    assert.ok(Math.abs(advice.shares[0].part - .6) < 1e-6, 'and the shares are those of the word');
    assert.deepEqual([asked[0], asked[1][0], asked.length], [[PASS, PLAY], RUF_EICHEL, 2]);
  }
});

test('a hand that is good enough is asked once, and so is one that passes, or that speaks after somebody who plays', async () => {
  for (const [said, says] of [[[PASS], PLAY], [[], PASS], [[PASS, PLAY, PASS], PLAY]]) {
    const { asked, ratings } = network({ [says]: .9 }, { [RUF_EICHEL]: 1 }), { move, by, alone } = await advise(ratings, deal(said));
    assert.deepEqual([move, by, alone, asked.length], [says, 'ki', says, 1]);
  }
});

test('whoever names a game with a hand on which the network passes is told the best that is no Tout, and nothing if only a Tout is left', async () => {
  const [SOLO_EICHEL, SOLO_HERZ, TOUT_HERZ] = [43, 45, 55], likesATout = { [TOUT_HERZ]: .9, [SOLO_HERZ]: .06, [SOLO_EICHEL]: .04 }, short = ({ move, by, alone, shares }) => [move, by, alone, shares[0].move];
  // The first has said yes with his three small trumps, and the others have passed.
  const yes = [PLAY, PASS, PASS, PASS], { asked, ratings } = network(likesATout, { [PASS]: .7, [PLAY]: .3 });
  assert.deepEqual(short(await advise(ratings, deal(yes))), [SOLO_HERZ, 'passed', TOUT_HERZ, TOUT_HERZ]);
  assert.deepEqual([asked.length, asked[1]], [2, [PASS, PLAY]], 'asked for the game, and then what it would have said before');
  assert.deepEqual(short(await advise(network(likesATout, { [PLAY]: .7, [PASS]: .3 }).ratings, deal(yes))), [TOUT_HERZ, 'ki', TOUT_HERZ, TOUT_HERZ], 'a hand with which it plays');
  // The question before is the last one that he was asked: he has said yes twice, against somebody who went higher.
  const twice = network(likesATout, { [PASS]: 1 }), higher = deal([PLAY, PLAY, PLAY, PASS, PASS, PASS]);
  assert.deepEqual([higher.view().phase, higher.turn()], ['name', 0]);
  assert.equal((await advise(twice.ratings, higher)).by, 'passed');
  assert.equal(twice.asked[1].length, 2);
  // Where everybody goes on as long as he can, somebody has promised a Tout and can name nothing else.
  const table = deal([]);
  while (table.view().phase === 'say') table.play(table.question().mask[PLAY] ? PLAY : PASS);
  const open = openIn(table.question().mask);
  assert.ok(open.length > 0 && open.every(move => gameOf(move - 34).tout), `${open}`);
  await assert.rejects(advise(network({ [open[0]]: 1 }, { [PASS]: 1 }).ratings, table), { missing: 'weak' });
  assert.equal((await advise(network({ [open[0]]: 1 }, { [PLAY]: 1 }).ratings, table)).move, open[0]);
});

test('in the last tricks the engine has the last word, and what the network said is still told', async () => {
  // A Wenz whose player leads to the sixth trick with EU G10 G7, while HU and SU are out.
  const hands = cards('GO H8 SU S10 E9 EK G9 SA EA G7 GK G10 EU GU H9 HA E10 G8 S8 S9 E7 EO H7 H10 E8 HU SO SK GA HO HK S7');
  const no = [PASS, PASS, PASS, PASS], first = [PASS, PLAY, PASS, PASS, WENZ, ...no, ...cards('SA'), ...no], played = cards('GU S8 S7 HA H7 HK H8 GK G8 GA GO SO S10 H9 S9 E9 EA E7 E8');
  const [ace, ten, seven] = cards('EU G10 G7'), sixth = Deal.restore(RULES, 0, hands, [...first, ...played]);
  const advice = await advise(network({ [ten]: .5, [ace]: .3, [seven]: .2 }).ratings, sixth);
  assert.deepEqual([advice.move, advice.by, advice.alone, moves(advice)], [ace, 'counted', ten, [ten, ace, seven]]);
  assert.deepEqual((({ move, by }) => [move, by])(await advise(network({ [ace]: 1 }).ratings, sixth)), [ace, 'ki'], 'a card that stays is the network\'s');
  // Earlier its card is played as it says.
  const early = Deal.restore(RULES, 0, hands, [...first, ...played.slice(0, 7)]), open = openIn(early.question().mask);
  assert.ok(open.length > 1);
  for (const card of open) assert.deepEqual((({ move, by }) => [move, by])(await advise(network({ [card]: 1 }).ratings, early)), [card, 'ki']);
});

test('where the network has no answer there is no advice, also where it has one for the word and none for the game', async () => {
  const late = async () => { throw Object.assign(new Error('It answers too late'), { missing: 'late' }); };
  await assert.rejects(advise(late, deal([])), { missing: 'late' });
  let turn = 0;
  await assert.rejects(advise(asked => (turn++ ? late() : network({ [PLAY]: 1 }).ratings(asked)), deal([])), { missing: 'late' });
  assert.equal(turn, 2);
  // A network that is broken says something, but no numbers.
  await assert.rejects(advise(async () => new Float32Array(59).fill(NaN), deal([])), /no open move/);
});

test('in 200 deals the strong opponent makes the move of the advice, and that is the best move of the network but where the engine knows better', async () => {
  const random = chance(11), wanted = { ki: 0, thin: 0, counted: 0, passed: 0 };
  /** The network by chance, and the same whenever it is asked the same: so much for each move, a yes and the Rufspiele more than others. */
  const said = new Map(), ratings = async ({ planes, mask }) => {
    const key = createHash('sha256').update(planes).update(mask).digest('hex');
    if (!said.has(key)) said.set(key, Float32Array.from({ length: 59 }, (_, move) => 4 * random() + (move === PLAY || RUFE.includes(move) ? 2 : 0)));
    return said.get(key);
  };
  const best = (numbers, open) => open.reduce((best, move) => (numbers[move] > numbers[best] ? move : best));
  const player = strong({ ratings: (asked, how) => { assert.deepEqual(how, { rank: 0, signal }, 'the table goes first'); return ratings(asked); } });
  for (let number = 0; number < 200; number += 1) {
    const table = Deal.fresh(RULES, number % 4, number, 77);
    while (table.turn() >= 0) {
      const asked = table.question(), open = openIn(asked.mask), numbers = await ratings(asked), alone = best(numbers, open);
      const advice = await advise(ratings, table), after = alone === PLAY ? table.ifYes() : null;
      const isThin = Boolean(after?.thin) && RUFE.includes(best(await ratings(after), openIn(after.mask))), before = table.beforeYes();
      // Nobody has said yes here but by the advice, unless there was nothing left to choose.
      const hasPassed = before !== null && best(await ratings(before), openIn(before.mask)) === PASS, plain = open.filter(move => move < 47);
      const move = isThin ? PASS : hasPassed ? best(numbers, plain) : table.counted(alone), by = isThin ? 'thin' : hasPassed ? 'passed' : move === alone ? 'ki' : 'counted';
      assert.deepEqual([advice.move, advice.by, advice.alone, await player(table, signal)], [move, by, alone, move], `deal ${number}`);
      assert.deepEqual(moves(advice).toSorted((a, b) => a - b), open, 'every open move has its share, and no other');
      const weights = open.map(move => Math.exp(numbers[move])), whole = weights.reduce((sum, weight) => sum + weight, 0);
      for (const { move, part } of advice.shares) assert.ok(Math.abs(part - weights[open.indexOf(move)] / whole) < 1e-9, 'and that is the network\'s');
      wanted[by] += 1;
      table.play(move);
    }
    table.free();
  }
  assert.ok(wanted.ki > 3000 && wanted.thin > 20 && wanted.counted > 20 && wanted.passed === 0, JSON.stringify(wanted));
});

test('the strong opponent has no move where the network has no answer, and the question says when nobody waits for it any more', async () => {
  const asked = new MadeUpNetwork(), abort = new AbortController(), answer = strong(asked)(deal([PASS]), abort.signal);
  assert.deepEqual([asked.left.length, asked.left[0].rank, asked.left[0].signal === abort.signal], [1, 0, true]);
  abort.abort();
  await assert.rejects(answer, { missing: 'dropped' });
  asked.stand('failed');
  await assert.rejects(strong(asked)(deal([PASS]), signal), { missing: 'failed' });
  assert.equal(asked.asked.length, 1);
});

for (const [name, count, least] of [['network', 8, 25], ['large', 1, 4]]) test(`the shares are those of the same network in Python, and the first of them is the move that it made there: ${name}`, async () => {
  const { ratings } = await networkInNode(name);
  const deals = JSON.parse(readFileSync(new URL(`./fixtures/${name}-deals.json`, import.meta.url))).slice(0, count);
  let asked = 0, compared = 0;
  for (const { seed, decisions } of deals) {
    const table = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), left = [...decisions];
    while (table.turn() >= 0) {
      const open = openIn(table.question().mask), [, played, numbers] = open.length > 1 ? left.shift() : [null, open[0]], advice = await advise(ratings, table);
      assert.deepEqual([advice.alone, advice.shares[0].move, advice.shares.length], [played, played, open.length], `deal ${seed}`);
      assert.ok(Math.abs(advice.shares.reduce((sum, { part }) => sum + part, 0) - 1) < 1e-9);
      if (numbers) {
        const most = Math.max(...numbers), weights = numbers.map(number => Math.exp(number - most)), whole = weights.reduce((sum, weight) => sum + weight, 0);
        for (const { move, part } of advice.shares) assert.ok(Math.abs(part - weights[open.indexOf(move)] / whole) < .001, `deal ${seed}, move ${move}: ${part}`);
        compared += 1;
      }
      asked += 1;
      table.play(played);
    }
    table.free();
  }
  assert.ok(asked > 30 * count && compared >= least, `${asked} questions, ${compared} of them with numbers`);
});
