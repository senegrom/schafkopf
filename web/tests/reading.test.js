/** What the KI guesses of the other hands: that it fits what is certain, that it is held back as it was measured, and that the real network knows more than what is certain alone. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ranked } from '../src/lib/advise.js';
import { Guesser } from '../src/lib/guess.js';
import { fitted, HOLDS, likely } from '../src/lib/reading.js';
import { RULES } from '../src/lib/settings.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { networkInNode } from './fixtures/network-in-node.js';

const CARDS = 32, OTHERS = [1, 2, 3], sum = numbers => numbers.reduce((sum, number) => sum + number, 0);
/** Every state in which you are to play a card, in deals of the engine's own player. */
function* turns(count, from = 0) {
  for (let number = from; number < from + count; number += 1) {
    const deal = Deal.fresh(RULES, number % 4, number, 63), random = chance(number + 5);
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      const tally = turn === 0 ? deal.tally() : null;
      if (tally?.out.length) yield { number, deal, tally };
      deal.play(deal.plain(random()));
    }
    deal.free();
  }
}
const numbers = random => Float32Array.from({ length: 3 * CARDS }, () => 12 * random() - 6);

test('nobody gets a card that he cannot have, each card is with one of the three, and each hand is as large as it is', () => {
  let looks = 0, sharper = 0;
  for (const { tally } of turns(120)) {
    const random = chance(looks), hands = numbers(random), all = ['gross', 'klein', 'einfach'].map(players => likely(hands, tally, players));
    for (const rows of [...all, fitted(hands, tally, () => 0)]) {
      for (const card of Array(CARDS).keys()) {
        const parts = rows.map(row => row[card]), can = OTHERS.map(place => tally.may[place].includes(card));
        assert.ok(parts.every((part, at) => (can[at] ? part > 0 : part === 0)) && Math.abs(sum(parts) - Number(tally.out.includes(card))) < 1e-9, `${card}: ${parts}`);
      }
      for (const place of OTHERS) assert.ok(Math.abs(sum(rows[place - 1]) - tally.left[place]) < .02, `${sum(rows[place - 1])} for ${tally.left[place]}`);
    }
    // The likelier of two stays the likelier, but is so by less against those whom it knows less.
    const clear = rows => sum(tally.out.map(card => Math.max(...rows.map(row => row[card])))), [gross, klein, einfach] = all.map(clear);
    sharper += Number(gross >= klein && klein >= einfach);
    looks += 1;
  }
  assert.ok(looks > 700 && sharper > .97 * looks, `${sharper} of ${looks}`);
  assert.deepEqual(HOLDS.gross, { all: 1 });
});

test('against those who play by rules of thumb the network says nothing of the Ober, however sure it is, and less of a Zehn', () => {
  let looks = 0;
  for (const { tally } of turns(60)) {
    const random = chance(looks), hands = numbers(random), other = Float32Array.from(hands, (number, at) => ((at & 7) === 4 ? 12 * random() - 6 : number));
    // What it says of them changes nothing in what is shown, neither of them nor of any other card.
    assert.deepEqual(likely(other, tally, 'einfach'), likely(hands, tally, 'einfach'));
    if (tally.out.some(card => (card & 7) === 4 && OTHERS.filter(place => tally.may[place].includes(card)).length > 1)) { assert.notDeepEqual(likely(other, tally, 'klein'), likely(hands, tally, 'klein')); looks += 1; }
  }
  assert.ok(looks > 150, `${looks}`);
  const may = [[], [6, 7, 14, 15], [6, 7, 14, 15], []], sure = new Float32Array(96);
  for (const card of [6, 7]) sure[card] = 2;
  for (const card of [14, 15]) sure[32 + card] = 2;
  const [[zehn, sau]] = likely(sure, { may, left: [2, 2, 2, 0] }, 'einfach').map(row => [row[6], row[7]]);
  assert.ok(zehn > .6 && zehn < sau - .1, `${zehn}, ${sau}`);
});

test('by nothing but what is certain two who can both have it are as likely, but for how many cards they have left', () => {
  const may = [[], [0, 1, 2], [0, 1, 2], []];
  assert.deepEqual(fitted(new Float32Array(96), { may, left: [1, 2, 1, 0] }).map(row => row.slice(0, 3).map(part => Math.round(part * 1000))), [[667, 667, 667], [333, 333, 333], [0, 0, 0]]);
  // One who has as many cards left as he can have has them all, whatever the network says.
  const hands = new Float32Array(96).fill(0); hands[32] = 9;
  assert.deepEqual(fitted(hands, { may: [[], [0], [1, 2], []], left: [1, 1, 2, 0] }).map(row => row.slice(0, 3)), [[1, 0, 0], [0, 1, 1], [0, 0, 0]]);
});

const DEALS = Number(process.env.READ ?? 16);
test(`in ${DEALS} deals the real network is nearer to the hands as they lie than what is certain alone, and says of what is certain nothing else`, async t => {
  const { answer } = await networkInNode('large'), losses = { certain: 0, network: 0 };
  let count = 0;
  for (let number = 0; number < DEALS; number += 1) {
    const seat = number % 4, deal = Deal.fresh(RULES, seat, number, 4242), { cards } = deal.record();
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      const { all: [{ move }], hands } = await ranked(answer, deal.question()), tally = turn === 0 && move < 32 ? deal.tally() : null;
      if (tally) for (const [name, rows] of [['certain', fitted(hands, tally, () => 0)], ['network', likely(hands, tally, 'gross')]]) for (const card of tally.out.filter(card => OTHERS.filter(place => tally.may[place].includes(card)).length > 1)) {
        losses[name] -= Math.log(rows[((cards.indexOf(card) >> 3) - seat + 4) % 4 - 1][card]);
        count += Number(name === 'network');
      }
      deal.play(move);
    }
    deal.free();
  }
  const [certain, network] = [losses.certain / count, losses.network / count];
  t.diagnostic(`${count} cards: ${certain.toFixed(3)} nats a card by what is certain, ${network.toFixed(3)} by the network`);
  // Over 590 deals of these it was 1.035 and 0.904.
  assert.ok(count > 40 * DEALS && network < certain - .04, `${network} for ${certain}`);
});

test('the KI is asked once, by what you know, and says why it does not guess', async () => {
  const { value: { tally, deal } } = turns(20).next(), asked = deal.question(), told = [], calls = [], settled = () => new Promise(done => setTimeout(done));
  let state = 'loading', answers = () => Promise.resolve({ ratings: new Float32Array(59), hands: numbers(chance(3)) });
  const guesser = new Guesser({ network: { answer: (asked, how) => { calls.push([asked, how]); return answers(); } }, status: () => ({ state, part: .4 }), onChange: guess => told.push(guess && [guess.state, guess.missing, guess.parts !== null]) });
  const next = () => told.splice(0);
  // Not your turn: nothing is asked, whatever the network is doing.
  guesser.want({ at: 4, asked: null, tally, players: 'gross' });
  assert.deepEqual([next(), calls.length], [[['none', 'turn', false]], 0]);
  // It has to come from the device first, and then it is asked by itself.
  guesser.want({ at: 5, asked, tally, players: 'gross' });
  assert.deepEqual([next(), calls.length], [[null, ['none', 'loading', false]], 0]);
  guesser.look();
  state = 'ready';
  guesser.look();
  guesser.look();
  await settled();
  assert.deepEqual([next(), calls.length, calls[0][0] === asked, calls[0][1].rank], [[['asked', null, false], ['there', null, true]], 1, true, 1]);
  guesser.look();
  assert.deepEqual([next(), calls.length], [[], 1], 'once is enough');
  // It fails, or takes too long.
  for (const missing of ['late', 'failed', undefined]) {
    answers = () => Promise.reject(Object.assign(new Error('no'), missing && { missing }));
    guesser.want({ at: 6, asked, tally, players: 'gross' });
    await settled();
    assert.deepEqual(next().slice(-1), [['none', missing ?? 'broken', false]]);
    guesser.look();
    assert.deepEqual(next(), [], 'and is not asked again by itself');
  }
  // Nobody wants to know it any more: what comes then is dropped.
  answers = () => new Promise(done => setTimeout(() => done({ ratings: new Float32Array(59), hands: numbers(chance(4)) }), 5));
  guesser.want({ at: 7, asked, tally, players: 'gross' });
  guesser.drop();
  await new Promise(done => setTimeout(done, 20));
  assert.deepEqual([next().at(-1), calls.at(-1)[1].signal.aborted], [null, true]);
});
