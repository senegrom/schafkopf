/** What stands behind a tip: what the built engine says of a card, of a hand and of a yes is held to a second reading of the rules (fixtures/by-the-rules.js),
 * card by card through whole deals, from all four seats. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cardDoes } from '../src/lib/words.de.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { gameOf, handIn, nameOf, read } from './fixtures/by-the-rules.js';
import { card, cards } from './fixtures/cards.js';
import { chance } from './fixtures/evening.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const RULES = { farbwenz: false, geier: false, kontra: true, partnerRe: true, klopfen: false, ruf: 20, solo: 50, extra: 10 };
const NO = 32, YES = 33, RUF_GRAS = 35, KONTRA = 57, PLACES = [0, 1, 2, 3], DECK = Array.from({ length: 32 }, (_, one) => one);
const isCard = move => move < NO;

/** Plays deals to their end and shows each before every move: the same one from the four seats, the moves so far, and the tricks by seat, the last of them
 * on the table. In one of three deals the table plays every game there is, and in every other one the cards and the games come by chance. */
function playThrough(count, look) {
  const random = chance(count), below = n => Math.floor(random() * n);
  for (let n = 0; n < count; n++) {
    const rules = { ...RULES, farbwenz: n % 3 === 0, geier: n % 3 === 0 }, first = Deal.fresh(rules, 0, below(2 ** 32), below(2 ** 32)), dealt = first.record().cards;
    const deals = [first, ...[1, 2, 3].map(seat => Deal.restore(rules, seat, dealt, []))], moves = [], tricks = [];
    const next = () => {
      const { mask } = first.question(), open = [...mask.keys()].filter(move => mask[move]), isAsked = ['kontra', 're', 'tout'].includes(first.view().phase);
      if (n % 2 && !isAsked) return first.plain(random());
      return open.includes(NO) && random() < 0.7 ? NO : open[below(open.length)];
    };
    while (first.turn() >= 0) {
      if (!tricks.length || !tricks.at(-1).cards.includes(null)) tricks.push({ led: null, cards: [null, null, null, null] });
      look({ deals, rules, dealt, moves, tricks });
      const move = next(), seat = first.turn(), table = tricks.at(-1);
      for (const deal of deals) deal.play(move);
      moves.push(move);
      if (isCard(move)) {
        table.led ??= seat;
        table.cards[seat] = nameOf(move);
      }
    }
    for (const deal of deals) deal.free();
  }
}

test('what a card does is what the rules say, whoever holds it, and nothing is said of a card that may not go', () => {
  const seen = {};
  playThrough(240, ({ deals, tricks }) => {
    for (const [seat, deal] of deals.entries()) {
      const { game, declarer, hand, said } = deal.view(), open = deal.choices().filter(isCard).map(nameOf), who = word => said.find(one => one.word === word)?.place ?? null;
      const byPlace = trick => ({ led: trick.led === null ? 0 : (trick.led - seat + 4) % 4, cards: PLACES.map(place => trick.cards[(seat + place) % 4]) });
      const known = open.length && { game, declarer, kontra: who('kontra'), re: who('re'), hand: hand.map(nameOf), open, tricks: tricks.map(byPlace) };
      for (const one of DECK) {
        const facts = deal.facts(one), expected = known ? read(known, nameOf(one)) : null;
        assert.deepEqual(facts, expected, `${nameOf(one)} in ${JSON.stringify(known)}`);
        for (const code of facts ? [String(facts.about), ...facts.does.map(({ what }) => what)] : []) seen[code] = (seen[code] ?? 0) + 1;
      }
    }
  });
  const codes = ['null', 'comes', 'safe', 'higher', 'ruffed', 'under', 'top', 'takes', 'open', 'misses', 'ours', 'oursOpen', 'robs', 'seeks', 'draws', 'runs', 'smears', 'gives', 'adds', 'lowest', 'least', 'frees', 'fresh'];
  assert.deepEqual(codes.filter(code => !(seen[code] >= 20)), [], `each of them has come up often enough: ${JSON.stringify(seen)}`);
  assert.equal(Object.keys(seen).length, codes.length);
});

test('a hand is counted by its game, and the question after a yes is the one that comes if the others pass', () => {
  let yes = 0, thin = 0;
  playThrough(60, ({ deals, rules, dealt, moves }) => {
    const [deal] = deals, { phase, holder } = deal.view(), seat = deal.turn();
    if (moves.length % 9 === 0) {
      for (const one of deals) for (let n = 0; n < 23; n++) assert.deepEqual(one.strength(n), handIn(gameOf(n), one.view().hand.map(nameOf)), `game ${n}`);
    }
    const ahead = deal.ifYes();
    if (phase !== 'say' || !deal.question().mask[YES]) {
      assert.equal(ahead, null);
      return;
    }
    const after = Deal.restore(rules, 0, dealt, [...moves, YES]);
    while (after.view().phase === 'say') after.play(NO);
    assert.deepEqual([after.view().phase, after.turn()], ['name', seat]);
    // Nobody calls a Sau with three trumps, nor with four and no Ober, and while nobody has the game "Ich spiele" would mean just that.
    const { trumps, ober } = deals[seat].strength(0), isThin = holder === null && (trumps < 4 || trumps === 4 && ober === 0);
    assert.deepEqual([ahead, deal.isThin()], [after.question(), isThin]);
    after.free();
    yes++;
    thin += Number(isThin);
  });
  assert.ok(yes > 100 && thin > 20, `${yes} times, ${thin} of them too thin`);
});

/** One deal by hand, as the table would talk about it. You deal, the one on the left plays with the Gras-Sau, the one opposite has her, and you say Kontra. */
const HANDS = 'GO G8 H9 HU EU SO E10 E7 H7 GA HK SK EA G7 E8 S7 HA G9 S10 S8 E9 EK SA GK EO G10 HO S9 H8 SU H10 GU';
const TRICKS = ['GO H7 HA EO', 'G10 G8 GA G9', 'HK S10 HO H9', 'S9 HU SK S8', 'EU EA E9 H8', 'SO G7 EK SU', 'E10 E8 SA H10', 'GU E7 S7 GK'];

test('the engine\'s words for a card are the sentences of the table', () => {
  /** Your card, after so many whole tricks and these cards on the table. */
  const says = (whole, table, name) => {
    const played = [...cards(TRICKS.slice(0, whole).join(' ')), ...cards(table)], questions = whole || table ? [played[0], NO, NO, NO, KONTRA, NO, NO, NO, NO] : [];
    const deal = Deal.restore(RULES, 3, cards(HANDS), [YES, NO, NO, NO, RUF_GRAS, NO, NO, NO, NO, ...questions, ...played.slice(1)]), facts = deal.facts(card(name)), { trick } = deal.view();
    deal.free();
    return cardDoes(facts, card(name), trick?.best ?? null).join(' ').replaceAll('\u00a0', ' ');
  };
  assert.equal(says(1, '', 'G10'), 'Sucht die Gras-Sau, sie muss kommen. Gibt 10 Augen mit.');
  assert.equal(says(1, '', 'H8'), '5 höhere sind noch draußen. Zieht Trumpf.');
  assert.equal(says(1, '', 'HO'), 'Kein Gegner kann drüber. Zieht Trumpf.');
  assert.equal(says(1, '', 'S9'), 'Macht dich in Schellen frei.');
  assert.equal(says(2, 'HK S10', 'GU'), 'Sticht, Resi kann noch drüber, 16 Augen.');
  assert.equal(says(2, 'HK S10', 'HO'), 'Sticht sicher, 17 Augen.');
  assert.equal(says(2, 'HK S10', 'H8'), 'Sticht nicht. Kostet am wenigsten Augen.');
  assert.equal(says(4, 'EU EA E9', 'H10'), 'Sticht nicht. Gibt Resi 10 Augen.');
  assert.equal(says(6, 'E10 E8 SA', 'H10'), 'Sticht sicher, 31 Augen. Die kleinste, die sicher reicht.');
});
