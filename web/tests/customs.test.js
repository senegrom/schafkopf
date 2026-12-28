/** The customs that tips are held to: what they find right in the positions to which they give a clear answer, and whether what they rest on is so in whole
 * deals, wherever the cards lie that the player does not see. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOMS, POSITIONS } from '../scripts/help-positions.mjs';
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
    if (!CUSTOMS.includes(position.kind)) continue;
    assert.deepEqual(found?.right.toSorted(), right.toSorted(), position.name);
    assert.ok(right.every(move => found.among.includes(move)) && found.among.some(move => !right.includes(move)), `${position.name}: there is a choice`);
    kinds.add(position.kind);
  }
  assert.deepEqual([kinds.size, CUSTOMS.length], [29, 29]);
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
    if (has('seeks')) assert.ok(!fell.some((card, at) => at % 4 === 0 && !isTrump(card) && card >> 3 === game.suit), 'nobody seeks twice, also where she ran away');
    // Once the called Sau has fallen, all is known; before that the record says who has it.
    const isKnown = sau === null || !fell.includes(sau);
    if (!isKnown) continue;
    if (!trick) {
      if (has('seeks')) assert.ok(!isMine(declarer) && hands[0].some(card => !isTrump(card) && card >> 3 === game.suit), 'seeks');
      if (has('leads a plain suit') || has('leads a plain suit against one alone')) assert.ok(!isMine(declarer), 'against');
      if (has('the partner draws') || has('runs away')) assert.ok(isMine(declarer) && declarer !== 0 && hands[0].includes(sau), 'partner');
      if (has('stops drawing')) assert.ok(declarer === 0 && others.every(place => isMine(place) || !hands[place].some(isTrump)), 'nobody on the other side has a trump');
      for (const kind of ['the player draws', 'the partner draws', 'draws in a Solo']) if (has(kind)) assert.ok(hands[0].filter(isTrump).length > 1, `${kind}: the last trump is kept`);
      for (const { right, among } of customs.filter(({ kind }) => kind === 'leads no bare Zehn')) {
        for (const card of among.filter(card => !right.includes(card))) assert.ok((card & 7) === 6 && !isTrump(card) && card >> 3 !== (sau === null ? null : game.suit) && !fell.includes(card + 1) && hands[0].filter(one => !isTrump(one) && one >> 3 === card >> 3).length === 1, 'a bare Zehn under her Sau');
      }
      continue;
    }
    const best = trick.cards[trick.best], after = others.filter(place => trick.cards[place] === null), canTake = place => hands[place].some(card => beats(card, best));
    if (has('leaves the trick') || has('smears') || has('leaves a plain trick')) assert.ok(isMine(trick.best) && after.every(place => isMine(place) || !canTake(place)), 'a sure trick of his own side');
    if (has('gives little')) assert.ok(!isMine(trick.best) && !deal.choices().some(card => beats(card, best)) && after.every(place => !isMine(place) || !canTake(place)), 'a sure trick of the others');
    if (has('takes as the last')) assert.ok(!isMine(trick.best) && !after.length && trick.cards.reduce((sum, card) => sum + (card === null ? 0 : points(card)), 0) >= 10, 'a rich trick of the others');
  }
  const wanted = ['the player draws', 'the partner draws', 'seeks', 'seeks low', 'leads a plain suit', 'leads a plain suit against one alone', 'leads no bare Zehn', 'runs away', 'draws in a Solo', 'stops drawing', 'leaves the trick', 'leaves a plain trick', 'smears', 'gives little', 'takes as the last', 'takes with the right card'];
  assert.deepEqual(wanted.filter(kind => !(seen[kind] >= 15)), [], JSON.stringify(seen));
});

/** The customs in a position that is written as in help-positions.mjs, by their kinds with what is right. */
const saidIn = position => {
  const { all, moves } = prepared({ name: 'here', right: 'plain', ...position }), deal = Deal.restore(RULES, position.seat - 1, all, moves);
  return Object.fromEntries(customsOf(deal).map(({ kind, right }) => [kind, right.toSorted((a, b) => a - b)]));
};
const sorted = names => cards(names).toSorted((a, b) => a - b);

test('whoever adds four Augen or more takes nothing from his own side, and a trump trick is no plain one', () => {
  // The declarer leads the König, and his partner is the last to play.
  const found = saidIn({ seat: 4, plays: 1, game: 'G', hand: 'H10 H7 HU GA G8 E10 E9 S8', played: 'HK H8 H9' });
  assert.deepEqual(found, { 'leaves the trick': sorted('H10 H7'), smears: sorted('H10') });
  const plain = saidIn({ seat: 4, plays: 1, game: 'G', hand: 'HU H10 GA G8 E9 E8 E7 EK', played: 'SA S9 S7' });
  assert.deepEqual([plain['leaves the trick'], plain['leaves a plain trick']], [sorted('H10 G8 E9 E8 E7 EK'), sorted('H10 G8 E9 E8 E7 EK')], 'not even with the Zehn of trumps');
});

test('to lead from the called suit: with the Zehn alone only if she is alone, and whoever can run away has no trumps to draw', () => {
  const kinds = position => Object.keys(saidIn(position));
  assert.deepEqual(kinds({ seat: 1, plays: 3, game: 'G', hand: 'G10 G7 SU H9 EK E8 SA S9' }), ['seeks', 'seeks low']);
  assert.deepEqual(kinds({ seat: 1, plays: 3, game: 'G', hand: 'G10 HO SU H9 EK E8 SA S9' }), ['seeks', 'seeks with the Zehn alone']);
  assert.deepEqual(kinds({ seat: 1, plays: 3, game: 'G', hand: 'GA G10 G8 G7 HK H8 E9 S7' }), ['runs away', 'runs away low']);
  assert.deepEqual(kinds({ seat: 1, plays: 3, game: 'G', hand: 'GA G10 G8 HU HK H8 E9 S7' }), ['the partner draws'], 'three are too few');
});

test('nobody leads a Zehn alone under her Sau, but to seek, or if the Sau is gone', () => {
  const NONE = 'leads no bare Zehn', leads = position => saidIn({ seat: 1, plays: 4, game: 'G-Solo', ...position })[NONE];
  assert.deepEqual(leads({ hand: 'EO H10 E8 E7 G9 SA S9 S8' }), sorted('EO E8 E7 G9 SA S9 S8'));
  assert.deepEqual([leads({ hand: 'EO H10 H7 E7 G9 SA S9 S8' }), leads({ hand: 'EO H10 HA E7 G9 SA S9 S8' }), leads({ hand: 'EO HK E8 E7 G9 SA S9 S8' })], [undefined, undefined, undefined], 'one of two, beside her Sau, and a König');
  assert.equal(leads({ game: 'G', plays: 3, hand: 'G10 HO SU H9 EK E8 SA S9' }), undefined, 'whoever seeks');
  const later = { hand: 'EA H10 E8 E7 G9 S9 S8 S7' };
  assert.deepEqual([leads({ ...later, played: 'EA E9 HA EK' }), leads({ ...later, played: 'EA E9 HK EK' })], [undefined, sorted('E8 E7 G9 S9 S8 S7')], 'a partner has thrown her on the first trick, or his König');
});

test('a single trump is kept for the end, by whoever plays and by his partner', () => {
  const kinds = position => Object.keys(saidIn({ seat: 1, plays: 1, game: 'G', ...position })), DRAWS = ['the player draws', 'the partner draws', 'draws in a Solo'];
  const draws = position => kinds(position).filter(kind => DRAWS.includes(kind));
  assert.deepEqual([draws({ hand: 'EO H7 G9 E9 E8 E7 S9 S8' }), draws({ hand: 'EO EA G9 E9 E8 E7 S9 S8' })], [['the player draws'], []]);
  assert.deepEqual([draws({ plays: 3, hand: 'EO H7 GA E9 E8 E7 S9 S8' }), draws({ plays: 3, hand: 'HA GA G9 E9 E8 E7 S9 S8' })], [['the partner draws'], []]);
  assert.deepEqual([draws({ game: 'S-Solo', hand: 'EO S7 G9 E9 E8 E7 H9 H8' }), draws({ game: 'S-Solo', hand: 'S7 GA G9 E9 E8 E7 H9 H8' })], [['draws in a Solo'], []]);
});

test('the last to play takes a rich trick with a König too, if no Sau or Zehn takes it', () => {
  const right = hand => saidIn({ seat: 4, plays: 1, game: 'E', hand, played: 'SA S7 S10' })['takes with the right card'];
  assert.deepEqual([right('HK H9 H8 E8 EK GK G9 G7'), right('HK HA H8 E8 EK GK G9 G7'), right('HK SU H8 E8 EK GK G9 G7')], [sorted('HK H8'), sorted('HA'), sorted('HK H8')]);
});

test('what is said hangs on a high trump more or less', () => {
  const asks = (hand, more) => saidIn({ seat: 1, asks: 'say', hand, ...more });
  assert.deepEqual([asks('HO GU HA H7 EA GA S9 S8'), asks('SO GU HA H7 EA GA S9 S8')], [{ plays: [PLAY], 'plays with four': [PLAY] }, {}], 'with four trumps the last Ober is not enough');
  // Somebody plays already: with six trumps for a Solo nobody says that one passes, nor that one goes higher.
  const later = hand => asks(hand, { seat: 2, said: 'spiele' });
  assert.deepEqual([later('EO GO H10 H9 H8 E9 GK S9'), later('EO GO HO H10 H9 H8 SA E9'), later('EO GO HO HU H10 H9 H8 SA')], [{ 'passes after a player': [PASS] }, {}, { plays: [PLAY] }]);
  const doubles = hand => saidIn({ seat: 4, plays: 1, game: 'E', asks: 'kontra', hand });
  assert.deepEqual([doubles('EO GO HO H7 GK G9 S9 S8'), doubles('EO GO H7 GK G9 S9 S8 S7'), doubles('SU H7 GK G9 G8 S9 S8 S7')], [{ 'says Kontra': [KONTRA] }, {}, { 'says no to Kontra': [PASS] }], 'two sure tricks are a matter of taste');
});

test('one calls no Sau of one\'s own, the shortest suit, and of two as short the one with the higher card', () => {
  const calls = hand => saidIn({ seat: 1, asks: 'name', hand }), HIGHER = 'calls by the higher card';
  assert.deepEqual(calls('EO HO GU H8 EA G9 G8 S9'), { calls: [36] });
  assert.deepEqual([calls('EO HO GU H8 H7 EK G9 S9'), calls('EO HO GU H8 EK E7 G9 S9'), calls('EO HO H8 EK E9 G10 G7 HA')], [{ [HIGHER]: [34] }, { calls: [35, 36] }, { [HIGHER]: [35] }]);
  assert.deepEqual(calls('EO HO GU H8 H7 E9 G7 S8'), {}, 'a Neun is worth no more than a Sieben');
});

test('a hand for a Wenz or a Solo is none to pass with, and nobody goes up to a Tout by custom', () => {
  const asks = (hand, more) => Object.keys(saidIn({ seat: 1, asks: 'say', hand, ...more })), later = { seat: 2, said: 'spiele' };
  assert.deepEqual([asks('GU HA HK E10 E9 EA GA S9'), asks('GU HA HK E10 E9 EK GA S9')], [[], ['passes']], 'one Unter and three Sauen, or two');
  assert.deepEqual([asks('GU HU HA E10 E9 EK GA S9'), asks('HA HK E10 EA G7 GA SA S9')], [[], ['passes']], 'two Unter are enough to think of a Wenz, and Sauen alone are not');
  assert.deepEqual([asks('GO SO SU EA EK GA GK G9'), asks('EO GO HO EA G8 G7 S9 S7')], [[], []], 'six trumps for a Gras-Solo, and five with three Ober');
  const SOLO = 'EO GO HO HU H10 H9 H8 SA';
  assert.deepEqual([asks(SOLO, later), asks(SOLO, { seat: 2, said: 'spiele spiele spiele' }), asks(SOLO, { seat: 2, said: 'spiele spiele spiele spiele spiele' })], [['plays'], ['plays'], []], 'above a Solo it would be a Tout');
  assert.deepEqual(asks('EO HU SU HA H10 H9 H8 SA', later), [], 'seven trumps with one Ober are a matter of taste');
});

test('a single Unter draws trumps only if it is the highest, and a Zehn that nobody can go over needs no Unter in her place', () => {
  const leads = hand => Object.keys(saidIn({ seat: 1, plays: 1, game: 'Wenz', hand }));
  assert.deepEqual([leads('EU EA E10 GA G10 SA S10 H9'), leads('GU EA E10 GA G10 SA S10 H9'), leads('HU SU E9 GA G10 SA S10 H9')], [['draws in a Wenz'], [], ['draws in a Wenz']]);
  // You play a Schellen-Solo and may trump an Eichel. Whether somebody after you can still go over the Zehn is seen in the engine's planes.
  const trumps = cards('EO GO HO SO EU GU HU SU SA S10 SK S9 S8 S7'), hand = cards('HU S10 S7 GK'), view = { phase: 'play', game: { kind: 'solo', suit: 3, tout: false }, declarer: 0, partner: null, holder: 0, yes: null, trumps, hand, trick: { cards: [null, null, null, cards('E9')[0]], led: 3, best: 3 }, won: [2, 1, 1, 0] };
  const where = (rest, place = 2) => {
    const planes = new Uint8Array(228 * 32), mask = Uint8Array.from({ length: 59 }, (_, move) => Number(hand.includes(move)));
    for (const card of cards(rest)) planes[(90 + place) * 32 + card] = 255;
    return customsIn(view, { planes, mask });
  };
  assert.deepEqual(where('SA G9'), [{ kind: 'trumps with an Unter', right: cards('HU'), among: cards('HU S10') }], 'a small trump is no matter of this custom');
  assert.deepEqual([where('SK G9'), where('SA G9', 3)], [[], []], 'nobody can go over her, or only somebody who has played already');
});

test('whoever plays draws trumps until none of the others can have one, and stops though his partner has some', () => {
  const hands = ['EO GO HO EU H9 G9 SA S7', 'SU EA E10 EK G10 GK S10 SK', 'GA SO GU HU HA H10 HK H8', 'H7 E9 E8 E7 G8 G7 S9 S8'], no = [PASS, PASS, PASS, PASS];
  const before = [PLAY, PASS, PASS, PASS, 35, ...no], [first, ...others] = cards('EO SU H8 H7'), said = later => {
    const deal = Deal.restore(RULES, 0, cards(hands.join(' ')), [...before, first, ...no, ...others, ...cards(later)]);
    assert.equal(deal.turn(), 0);
    return Object.fromEntries(customsOf(deal).map(({ kind, right }) => [kind, right.toSorted((a, b) => a - b)]));
  };
  assert.deepEqual(said(''), { 'the player draws': sorted('GO HO EU H9') });
  // Both opponents have no trump any more, but whose partner is who is open.
  assert.deepEqual(said('GO S10 HU E7'), { 'the player draws': sorted('HO EU H9') });
  // The called Sau has shown it.
  assert.deepEqual(said('GO S10 HU E7 G9 GK GA G7 SO E8 HO SK'), { 'stops drawing': sorted('SA S7') });
});

test('nobody teaches when to say Re or a late Tout, so either answer is held against the other', () => {
  const asked = (phase, open) => Object.fromEntries(customsIn({ phase, game: { kind: 'solo', suit: 2, tout: false } }, { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(open.includes(move))) }).map(({ kind, right }) => [kind, right]));
  const TOUT = 55, re = asked('re', [PASS, KONTRA]), tout = asked('tout', [PASS, TOUT]);
  assert.deepEqual([re, tout], [{ 'says Re': [KONTRA], 'says no to Re': [PASS] }, { 'says Tout': [TOUT], 'says no to Tout': [PASS] }]);
  assert.deepEqual(asked('re', [PASS]), {}, 'whoever can only say no');
});

test('nothing is said where there is nothing to choose, or where no custom is about it', () => {
  // The lead of the first trick by whoever plays, and then the question for a Re and for a Tout.
  const { all, moves } = prepared(POSITIONS.find(({ name }) => name === 'the player draws 1')), first = Deal.restore(RULES, 0, all, moves);
  assert.deepEqual(customsOf(first).map(({ kind }) => kind), ['the player draws']);
  assert.deepEqual(brokenBy(customsOf(first), cards('G9')[0]), ['the player draws']);
  assert.deepEqual(brokenBy(customsOf(first), cards('EO')[0]), []);
  const asked = Deal.restore(RULES, 0, all, [PLAY, PASS, PASS, PASS, 35, PASS, PASS, PASS, PASS]);
  assert.equal(asked.view().phase, 'play');
  for (const phase of ['knock', 'over']) assert.deepEqual(customsIn({ ...first.view(), phase }, { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number([PASS, KONTRA].includes(move))) }), []);
});
