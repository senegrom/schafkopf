import assert from 'node:assert/strict';
import test from 'node:test';
import * as reviews from '../gallery/reviews.js';
import { pastOf } from '../src/lib/past.js';
import { reasonFor } from '../src/lib/reasons.js';
import { gameOf, wordsOf } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { because } from '../src/lib/words.de.js';
import { isSame, nameOf } from './fixtures/by-the-rules.js';
import { Review } from './fixtures/engine.js';
import { lookedBack } from './fixtures/looked-back.js';
import { networkInNode } from './fixtures/network-in-node.js';

// The parts of the review together, all but the page itself: the large network and the engine's counting are asked about the deals of the gallery. What follows
// from the cards has to be what the gallery shows of these deals. What the KI says there one of its versions did say once; here the review is held to the one that
// the page has now.
const { answer } = await networkInNode('large'), READY = { state: 'ready', part: 1 }, NO = 32, YES = 33, NAME = 34, KONTRA = 57;
const openIn = mask => [...mask.keys()].filter(move => mask[move]);

/** What follows from the cards alone at a step. Between no trick and all of them the gallery does not say how many a card brings. */
const byTheCards = ({ at, kind, trick, move, view, open, facts, hands, points, after, reached, lies }) =>
  ({ at, kind, trick, move, view, open, facts, hands, points, after, lies, reached: reached?.map(({ card, points, paid, all }) => [card, points, paid, all]).toSorted(([a], [b]) => a - b) ?? null });

/** What the network says to this question: how much it is for each open move, the first of them first, and what it says of the other hands. */
async function saysTo({ planes, mask }) {
  const open = openIn(mask), { ratings, hands } = await answer({ planes, mask }), order = open.toSorted((a, b) => ratings[b] - ratings[a]), weights = open.map(one => Math.exp(ratings[one] - ratings[order[0]])), all = weights.reduce((sum, weight) => sum + weight, 0);
  return { order, hands, partOf: one => weights[open.indexOf(one)] / all };
}
/** The mark for your move at this step and the KI's own one, from nothing but what the network says and the engine counts; `asked` is the deal at an earlier step. */
async function saysOf(deal, { move, kind, view, hands: lying }, asked) {
  const before = kind === 'name' ? await saysTo(deal.beforeYes()) : null, lead = view.repeats ? await saysTo(asked.question()) : null, hasSaid = lead?.order[0] === KONTRA;
  if (before && before.partOf(YES) < .01) return ['passed', null];
  // Whoever plays by it has said no before the lead wherever it is asked once more, so a Kontra or a Re there is its word for this as well.
  const { order, hands, partOf } = hasSaid ? lead : await saysTo(deal.question()), counts = view.won.reduce((sum, won) => sum + won, 0) > 1 && kind === 'card', bestOf = all => (counts ? deal.best(all, hands).card : all[0]), its = bestOf(order), others = [...lying.slice(1).flat(), ...view.trick?.cards ?? []].filter(card => card !== null).map(nameOf);
  if (move === its || kind === 'card' && isSame(view.game, others, nameOf(move), nameOf(its))) return ['same', its];
  if (kind === 'name' && gameOf(move - NAME).tout && partOf(move) < .01) return ['tout', its];
  const isFar = its === order[0] ? partOf(move) < .05 && partOf(its) >= .6 : bestOf([move, ...order.filter(one => one !== move)]) !== move;
  return [isFar ? 'far' : 'other', its];
}

for (const [name, { kept, over, bill, steps }] of Object.entries(reviews)) test(`of ${name} the review says what the gallery shows of the cards, and what the large network says now`, { timeout: 60_000 }, async () => {
  const now = await lookedBack(kept, answer), review = Review.of(RULES, kept.seat, kept.cards, kept.moves);
  assert.deepEqual([now.over, now.bill, now.steps.map(byTheCards)], [over, bill, steps.map(byTheCards)]);
  for (const [nth, step] of now.steps.entries()) {
    const deal = review.at(nth), { kind, like, advice } = step, first = now.steps.findIndex(other => other.kind === kind), asked = review.at(first), [mark, its] = await saysOf(deal, step, asked);
    // The reason is that of a tip, but for a rule that the move which was made keeps as well.
    const reason = advice && reasonFor(step.view, deal.question(), step, like === 'same' ? null : step.move), why = reason ? ` ${because(reason)}` : '';
    deal.free();
    asked.free();
    assert.deepEqual([like, advice?.move ?? null, step.reason], [mark, its, reason], `step ${nth}`);
    assert.ok(!reason || advice.by === 'ki', 'and there is none where counting has decided');
    // And that stands there.
    const says = pastOf({ ...now, on: nth }, null, READY).says.map(({ words }) => words).filter(words => /\bdie KI\b/i.test(words)), wanted = mark === 'passed' ? '„Weiter“' : wordsOf(its, step);
    assert.ok(says.length === 1 && (mark === 'same' && its === step.move ? says[0] === `Wie die KI.${why}` : says[0].includes(wanted) && says[0].endsWith(why) && says[0].startsWith('Wie die KI') === (mark === 'same')), `step ${nth}, ${mark}: ${says}`);
  }
  // After a lost deal it begins at the last card without which it would still have been won.
  const hasLost = ({ move, reached }) => bill?.paid[0] < 0 && reached?.some(({ paid }) => paid > 0) && reached.find(({ card }) => card === move).paid < 0;
  const at = [now.steps.findLastIndex(hasLost), now.steps.findIndex(({ like }) => like === 'far'), now.steps.findIndex(({ counts }) => counts)].find(nth => nth >= 0);
  assert.equal(now.on, at, 'where it begins');
  assert.deepEqual(now.steps.filter(({ tells }) => !tells).map(({ move, like }) => [move, like]).filter(([move, like]) => move !== NO || like !== 'same'), [], 'nothing but a word that nobody gets wrong is left out');
  review.free();
});
