/** The customs that tips are held to: what they find right in the positions to which they give a clear answer, and whether what they rest on is so in whole
 * deals, wherever the cards lie that the player does not see. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { POSITIONS } from '../scripts/help-positions.mjs';
import { prepared } from '../scripts/measure-help.mjs';
import { brokenBy, customsIn } from '../src/lib/customs.js';
import { RULES } from '../src/lib/settings.js';
import { cards } from './fixtures/cards.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';

const [PASS, PLAY, KONTRA] = [32, 33, 57], isCard = move => move < PASS, points = card => [0, 0, 0, 2, 3, 4, 10, 11][card & 7];
const customsOf = deal => customsIn(deal.view(), deal.question());

test('the custom of each kind finds right in its positions what stands there', () => {
  const kinds = new Set();
  for (const position of POSITIONS) {
    const { right, moves, all } = prepared(position), found = customsOf(Deal.restore(RULES, position.seat - 1, all, moves)).find(({ kind }) => kind === position.kind);
    // Which hand is one for a Solo is not told by a rule in a few words.
    if (position.kind === 'plays alone') continue;
    assert.deepEqual(found?.right.toSorted(), right.toSorted(), position.name);
    assert.ok(right.every(move => found.among.includes(move)) && found.among.some(move => !right.includes(move)), `${position.name}: there is a choice`);
    kinds.add(position.kind);
  }
  assert.equal(kinds.size, 27);
});

test('a move breaks the customs that are about it and find it wrong, and no others', () => {
  const customs = [{ kind: 'one', right: [1, 2], among: [1, 2, 3] }, { kind: 'other', right: [3], among: [2, 3] }];
  assert.deepEqual([1, 2, 3, 4].map(move => brokenBy(customs, move)), [[], ['other'], ['one'], []]);
});

/** Every question in deals that are played by the engine's own player and by chance: the deal as its player has it, and all four hands by place. */
function* everyQuestion(deals) {
  const random = chance(7);
  for (let seed = 1; seed <= deals; seed++) {
    const table = Deal.fresh(RULES, 0, 3, seed), { cards: dealt } = table.record();
    while (table.turn() >= 0) {
      const seat = table.turn(), { moves } = table.record(), fell = moves.filter(isCard), own = Deal.restore(RULES, seat, dealt, moves);
      yield { deal: own, view: own.view(), fell, hands: [0, 1, 2, 3].map(place => dealt.slice(8 * ((seat + place) % 4), 8 * ((seat + place) % 4) + 8).filter(card => !fell.includes(card))) };
      const open = [...table.question().mask].flatMap((can, move) => (can ? [move] : [])), isWord = own.view().phase !== 'play';
      own.free();
      table.play(seed % 2 || isWord && random() < .8 ? table.plain(random()) : open[Math.floor(random() * open.length)]);
    }
    table.free();
  }
}

test('what a custom rests on is so: whose side somebody is on, who still has a trump, and that a trick is sure', () => {
  const seen = {};
  for (const { deal, view, fell, hands } of everyQuestion(700)) {
    const { game, trick, trumps, declarer } = view, isTrump = card => trumps.includes(card);
    if (view.phase !== 'play') continue;
    const sau = game.kind === 'ruf' ? game.suit * 8 + 7 : null, dealtTo = place => [...hands[place], ...(view.trick?.cards[place] == null ? [] : [view.trick.cards[place]])];
    // Who has the called Sau, or had it: whoever plays with whom is a matter of the deal, whatever the player knows.
    const team = [declarer, ...[0, 1, 2, 3].filter(place => sau !== null && (dealtTo(place).includes(sau) || view.partner === place))], isMine = place => team.includes(place) === team.includes(0);
    const customs = customsOf(deal), kinds = customs.map(({ kind }) => kind), has = kind => kinds.includes(kind), others = [1, 2, 3], beats = (card, best) => (isTrump(card) ? !isTrump(best) || trumps.indexOf(card) < trumps.indexOf(best) : !isTrump(best) && card >> 3 === best >> 3 && card > best);
    for (const { kind, right, among } of customs) {
      seen[kind] = (seen[kind] ?? 0) + 1;
      assert.ok(right.length && among.some(move => !right.includes(move)) && [...right, ...among].every(move => deal.choices().includes(move)), kind);
    }
    // Once the called Sau has fallen, all is known; before that the record says who has it.
    const isKnown = sau === null || !fell.includes(sau);
    if (!isKnown) continue;
    if (!trick) {
      const led = fell.filter((_, at) => at % 4 === 0), isLed = led.some(card => !isTrump(card) && card >> 3 === game.suit);
      if (has('seeks')) assert.ok(!isMine(declarer) && !isLed && hands[0].some(card => !isTrump(card) && card >> 3 === game.suit), 'seeks');
      if (has('leads a plain suit') || has('leads a plain suit against one alone')) assert.ok(!isMine(declarer), 'against');
      if (has('the partner draws') || has('runs away')) assert.ok(isMine(declarer) && declarer !== 0 && hands[0].includes(sau), 'partner');
      if (has('stops drawing')) assert.ok(declarer === 0 && others.every(place => isMine(place) || !hands[place].some(isTrump)), 'nobody on the other side has a trump');
      continue;
    }
    const best = trick.cards[trick.best], after = others.filter(place => trick.cards[place] === null), canTake = place => hands[place].some(card => beats(card, best));
    if (has('leaves the trick') || has('smears') || has('leaves a plain trick')) assert.ok(isMine(trick.best) && after.every(place => isMine(place) || !canTake(place)), 'a sure trick of his own side');
    if (has('gives little')) assert.ok(!isMine(trick.best) && !deal.choices().some(card => beats(card, best)) && after.every(place => !isMine(place) || !canTake(place)), 'a sure trick of the others');
    if (has('takes as the last')) assert.ok(!isMine(trick.best) && !after.length && trick.cards.reduce((sum, card) => sum + (card === null ? 0 : points(card)), 0) >= 10, 'a rich trick of the others');
  }
  const wanted = ['the player draws', 'the partner draws', 'seeks', 'seeks low', 'leads a plain suit', 'leads a plain suit against one alone', 'runs away', 'draws in a Solo', 'stops drawing', 'leaves the trick', 'leaves a plain trick', 'smears', 'gives little', 'takes as the last', 'takes with the right card'];
  assert.deepEqual(wanted.filter(kind => !(seen[kind] >= 15)), [], JSON.stringify(seen));
});

test('nothing is said where there is nothing to choose, or where no custom is about it', () => {
  // The lead of the first trick by whoever plays, and then the question for a Re and for a Tout.
  const { all, moves } = prepared(POSITIONS.find(({ name }) => name === 'the player draws 1')), first = Deal.restore(RULES, 0, all, moves);
  assert.deepEqual(customsOf(first).map(({ kind }) => kind), ['the player draws']);
  assert.deepEqual(brokenBy(customsOf(first), cards('G9')[0]), ['the player draws']);
  assert.deepEqual(brokenBy(customsOf(first), cards('EO')[0]), []);
  const asked = Deal.restore(RULES, 0, all, [PLAY, PASS, PASS, PASS, 35, PASS, PASS, PASS, PASS]);
  assert.equal(asked.view().phase, 'play');
  for (const phase of ['re', 'tout', 'knock', 'over']) assert.deepEqual(customsIn({ ...first.view(), phase }, { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number([PASS, KONTRA].includes(move))) }), []);
});
