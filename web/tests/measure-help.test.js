import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { POSITIONS } from '../scripts/help-positions.mjs';
import { answered, chanceFrom, compared, grouped, heldToRules, imagined, isWorse, playedOut, prepared, summary, together } from '../scripts/measure-help.mjs';
import { customsIn } from '../src/lib/customs.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { cards } from './fixtures/cards.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });
/** The engine's careful player in place of the network. */
const careful = async deal => deal.plain(.5);
const at = name => prepared(POSITIONS.find(position => position.name === name)), rulesFor = deal => customsIn(deal.view(), deal.question());

test('every position can be dealt, it is your turn, and beside what is right by its rule something else is open', () => {
  assert.ok(POSITIONS.length > 50 && new Set(POSITIONS.map(({ hand, played }) => `${hand} ${played}`)).size > 50);
  for (const position of POSITIONS) {
    const { open, right, moves, all } = prepared(position);
    assert.match(position.rule, /^[A-Z].*\.$/, position.name);
    assert.ok(right.length > 0 && right.length < open.length && right.every(move => open.includes(move)), `${position.name}: ${right} of ${open}`);
    const deal = Deal.restore(RULES, position.seat - 1, all, moves);
    assert.deepEqual([deal.turn(), deal.view().hand.toSorted()], [0, cards(position.hand).filter(card => !cards(position.played ?? '').includes(card)).toSorted()], position.name);
  }
});

test('the cards that have fallen lie with those who played them, and a Kontra is said by whoever said it', () => {
  // The fifth of its kind: four tricks are over but for your card, and the third seat is the partner.
  const { position, moves, all } = at('smears 5'), deal = Deal.restore(RULES, position.seat - 1, all, moves), { declarer, partner, trick, won, stake } = deal.view();
  assert.deepEqual([declarer, partner, trick.cards, trick.led, won, stake], [1, 3, [null, null, ...cards('EO H9')], 2, [1, 0, 2, 0], 1]);
  const doubled = at('seeks with the Zehn alone 2'), after = Deal.restore(RULES, 3, doubled.all, doubled.moves);
  assert.deepEqual([after.view().stake, after.view().won], [2, [1, 0, 0, 0]]);
});

test('an imagined deal shows you what the position does, and everybody would have said what he has said', async () => {
  for (const name of ['seeks 1', 'smears 5', 'gives little 3', 'passes after a player 2', 'leaves a plain trick 1']) {
    const position = at(name), { position: { seat }, moves } = position, first = Deal.restore(RULES, seat - 1, position.all, moves).question(), hands = new Set();
    for await (const all of imagined(position, careful, chanceFrom(5))) {
      const deal = Deal.restore(RULES, seat - 1, all, []);
      for (const move of moves) {
        if (deal.turn() !== 0 && deal.view().phase !== 'play') assert.equal(deal.plain(.5), move, name);
        deal.play(move);
      }
      assert.deepEqual(deal.question(), first, name);
      hands.add(String(all));
      if (hands.size === 20) break;
    }
  }
  // Where nobody would have said that, the search comes to an end.
  let found = 0;
  for await (const all of imagined(at('seeks 1'), async () => 57, chanceFrom(1), 50)) found += all.length;
  assert.equal(found, 0);
  // The same chance gives the same deals.
  const lot = async seed => { for await (const all of imagined(at('seeks 1'), careful, chanceFrom(seed))) return String(all); };
  assert.equal(await lot(1), await lot(1));
  assert.notEqual(await lot(1), await lot(2));
});

test('in a position the tip is by the rule or not, or of a sort about which the rule says nothing', async () => {
  const [G10, G7, EK] = cards('G10 G7 EK'), said = async (name, move) => {
    const { tip, book, isAside, shares } = await answered(at(name), async () => ({ move, ratings: Float32Array.from({ length: 59 }, (_, other) => (other === move ? 1 : -other / 100)) }));
    assert.ok(tip === move && shares.tip > shares.book === (tip !== book), name);
    return [book, isAside];
  };
  assert.deepEqual([await said('seeks low 1', G7), await said('seeks low 1', G10), await said('seeks low 1', EK)], [[G7, false], [G7, false], [G7, true]]);
  assert.deepEqual(await said('plays alone 1', 34 + 9), [34 + 12, false], 'a rule without a function is about everything');
});

test('a move is played out to the payment by everybody\'s player', async () => {
  const position = at('smears 5'), asked = [], { all, moves, right: [sau] } = position;
  const paid = await playedOut(position, all, sau, async deal => { asked.push(deal.turn()); return deal.plain(.5); });
  const deal = Deal.restore(RULES, 3, all, [...moves, sau]);
  while (deal.turn() >= 0) deal.play(deal.plain(.5));
  assert.equal(paid, deal.bill().paid[0]);
  assert.ok(asked.length > 3 && asked.includes(0), 'yours too');
  assert.equal(await playedOut(at('passes 2'), at('passes 2').all, 32, careful), 0, 'a deal that is thrown in pays nothing');
});

test('in play every move is held to the rules, and where it is another one the deal is played once more by the rule', async () => {
  /** Speaks as the careful player, plays the open card with the highest number, and is for a low one before a high one. */
  const simple = async deal => {
    const last = deal.question().mask.lastIndexOf(1);
    return { move: last < 32 ? last : deal.plain(.5), ratings: Float32Array.from({ length: 59 }, (_, move) => -move) };
  };
  let sought = 0, others = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const rows = await heldToRules(seed, simple);
    for (const { kind, trick, share, better, example } of rows) {
      assert.ok(trick >= 0 && trick <= 8 && share > 0 && share < 1 && (better === null || Number.isInteger(better)) && example === undefined, kind);
      if (kind === 'seeks' && better === null) sought++;
    }
    const wrong = rows.find(({ kind, better }) => kind === 'seeks' && better !== null);
    // Asked about one kind it tells the same of that one, and what was to be seen.
    const alone = await heldToRules(seed, simple, ['seeks']);
    assert.deepEqual(alone.map(({ example: _, ...row }) => row), rows.filter(({ kind }) => kind === 'seeks').map(({ example: _, ...row }) => row));
    if (!wrong) continue;
    others++;
    assert.match(alone.find(({ better }) => better !== null).example, /^against [EGS]; ([EGHS](7|8|9|U|O|K|10|A) ?){2,8}: [EGHS]\w+, by the rule [EGS]\w+$/);
    // The same by hand: up to the first time that he should seek, and on from there both ways.
    const { cards: all } = Deal.fresh(RULES, 0, 0, seed).record(), through = async (moves, first) => {
      const deal = Deal.restore(RULES, 0, all, moves);
      if (first !== undefined) deal.play(first);
      while (deal.turn() >= 0) {
        const { moves } = deal.record(), rule = rulesFor(Deal.restore(RULES, deal.turn(), all, moves)).find(({ kind }) => kind === 'seeks'), { move } = await simple(deal);
        if (first === undefined && rule && !rule.right.includes(move)) return { moves, seat: deal.turn(), book: Math.min(...rule.right), move };
        deal.play(move);
      }
      return deal.bill().paid;
    };
    const { moves, seat, book, move } = await through([]);
    assert.equal(wrong.better, (await through(moves, move))[seat] - (await through(moves, book))[seat], `deal ${seed}`);
  }
  assert.ok(sought > 0 && others > 5, `${sought} times he seeks, in ${others} deals he does not`);
});

test('what is worse is told by two errors, of a position and of its kind', () => {
  assert.deepEqual(summary([1, 2, 3, 4, 5]), { mean: 3, error: Math.sqrt(.5) });
  const { deals, tip, book, better } = compared([[20, 20], [-20, 20], [20, -20], [20, 60]]);
  assert.deepEqual([deals, tip.mean, tip.won, book.mean, better.mean], [4, 10, .75, 20, -10]);
  // Four positions that are a little worse, each within its errors, are too much together.
  const little = { mean: -1.5, error: 1 };
  assert.deepEqual([isWorse(little), isWorse(together([little, little, little, little])), isWorse({ mean: -2.1, error: 1 }), isWorse({ mean: 3, error: 1 }), isWorse(little, 1)], [false, true, true, false, true]);
  assert.deepEqual(together([{ mean: -4, error: 3 }, { mean: 2, error: 4 }]), { mean: -1, error: 2.5 });
  // Two of one deal that go the same way are no better known than one: 6 and 6 against 0 are 2 each from the mean, and 4.
  assert.deepEqual(grouped([[6, 6], [0]]), { mean: 4, error: Math.sqrt(32) / 3 });
});
