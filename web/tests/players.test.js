import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { advised, opponents, strong } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { cards } from './fixtures/cards.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const PASS = 32, PLAY = 33, RUF_EICHEL = 34, WENZ = 37;
const { signal } = new AbortController();
/** A network that says these moves one after another, and what it was asked: the open moves of each question. */
function network(...says) {
  const asked = [], ask = async deal => { asked.push([...deal.question().mask].flatMap((can, move) => (can ? [move] : []))); return says[asked.length - 1]; };
  return { asked, player: advised(ask) };
}
// The first to speak has three small trumps and no Sau, the second a hand full of trumps.
const HANDS = cards('H9 H8 H7 E8 GK G8 S10 S7 EO GO HO GU HA H10 HK E7 EU HU SU SO EA GA SA E9 E10 EK G10 G9 G7 SK S9 S8');
const deal = moves => Deal.restore(RULES, 0, HANDS, moves);

test('with hardly a trump the network names its game before it says that it plays, and passes if it is a Rufspiel', async () => {
  for (const [named, said] of [[RUF_EICHEL, PASS], [RUF_EICHEL + 1, PASS], [RUF_EICHEL + 2, PASS], [WENZ, PLAY], [45, PLAY], [47, PLAY]]) {
    const { asked, player } = network(PLAY, named);
    assert.equal(await player(deal([]), signal), said, `game ${named}`);
    assert.deepEqual([asked[0], asked[1][0], asked.length], [[PASS, PLAY], RUF_EICHEL, 2]);
  }
});

test('a hand that is good enough is asked once, and so is one that passes, or that speaks after somebody who plays', async () => {
  for (const [moves, says] of [[[PASS], PLAY], [[], PASS], [[PASS, PLAY, PASS], PLAY]]) {
    const { asked, player } = network(says, RUF_EICHEL);
    assert.deepEqual([await player(deal(moves), signal), asked.length], [says, 1]);
  }
});

test('in the last tricks the engine has the last word', async () => {
  // A Wenz whose player leads to the sixth trick with EU G10 G7, while HU and SU are out.
  const hands = cards('GO H8 SU S10 E9 EK G9 SA EA G7 GK G10 EU GU H9 HA E10 G8 S8 S9 E7 EO H7 H10 E8 HU SO SK GA HO HK S7');
  const no = [PASS, PASS, PASS, PASS], first = [PASS, PLAY, PASS, PASS, WENZ, ...no, ...cards('SA'), ...no], played = cards('GU S8 S7 HA H7 HK H8 GK G8 GA GO SO S10 H9 S9 E9 EA E7 E8');
  const [ace, ten] = cards('EU G10');
  assert.equal(await network(ten).player(Deal.restore(RULES, 0, hands, [...first, ...played]), signal), ace);
  // Earlier its card is played as it says.
  const early = Deal.restore(RULES, 0, hands, [...first, ...played.slice(0, 7)]), open = [...early.question().mask].flatMap((can, move) => (can ? [move] : []));
  assert.ok(open.length > 1);
  for (const card of open) assert.equal(await network(card).player(early, signal), card);
});

/** The large network by chance: some order of the open moves, and who it thinks holds each card. */
function byChance() {
  let state = 5;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647, said = [];
  return { said, says: async deal => {
    const open = [...deal.question().mask].flatMap((can, move) => (can ? [move] : [])), order = open.map(move => [random(), move]).sort(([a], [b]) => a - b).map(([, move]) => move);
    said.push({ move: order[0], order, hands: Float32Array.from({ length: 96 }, () => 6 * random()) });
    return said.at(-1);
  } };
}

test('the large network has no rule of thumb beside it: its own move is played, or from the fourth trick on the card that is counted out over the deals it thinks likely', async () => {
  const { said, says } = byChance(), player = strong(says), seen = { own: 0, fourth: 0, later: 0, thinks: 0, else: 0 };
  for (let number = 0; number < 150; number += 1) {
    const table = Deal.fresh(RULES, number % 4, number, 77);
    while (table.turn() >= 0) {
      const move = await player(table, signal), { order, hands } = said.at(-1), [first] = order, { phase, won } = table.view(), tricks = won.reduce((sum, won) => sum + won, 0);
      assert.equal(move, table.counted(order, hands), `deal ${number}`);
      assert.ok(move === first || phase === 'play' && tricks > 2 && order.includes(move), `deal ${number}, trick ${tricks + 1}`);
      seen[move === first ? 'own' : tricks > 3 ? 'later' : 'fourth'] += 1;
      // Where any deals that fit would have it otherwise, and where a rule of thumb would.
      seen.thinks += Number(tricks > 3 && move !== table.counted(order));
      seen.else += Number(first === PLAY && table.doubt() !== null || first < PASS && tricks < 3 && table.corrected(first) !== first);
      table.play(move);
    }
    table.free();
  }
  assert.ok(seen.own > 2000 && seen.fourth > 20 && seen.later > 100 && seen.thinks > 10 && seen.else > 50, JSON.stringify(seen));
});

test('either network is asked for its own opponents\' moves, and none for those of the simple ones', () => {
  for (const [chosen, moves] of [['gross', [WENZ]], ['klein', [WENZ + 1]], ['einfach', [PASS, PLAY]]]) {
    const move = opponents(() => chosen, { gross: () => WENZ, klein: () => WENZ + 1 })(deal([]), signal);
    assert.ok(moves.includes(move), `${chosen}: ${move}`);
  }
});

test('where the network has no move there is none, at once or once it has failed', async () => {
  assert.ok(Number.isNaN(advised(() => NaN)(deal([]), signal)) && Number.isNaN(strong(() => null)(deal([]), signal)));
  await assert.rejects(strong(() => Promise.reject(new Error('It answers too late')))(deal([]), signal), /too late/);
  await assert.rejects(advised(() => Promise.reject(new Error('It answers too late')))(deal([]), signal), /too late/);
  let turn = 0;
  await assert.rejects(advised(async () => { if (turn++) throw new Error('The deal has changed'); return PLAY; })(deal([]), signal), /has changed/);
});
