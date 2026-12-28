import assert from 'node:assert/strict';
import test from 'node:test';
import * as reviews from '../gallery/reviews.js';
import { pastOf } from '../src/lib/past.js';
import { wordsOf } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { Review } from './fixtures/engine.js';
import { lookedBack } from './fixtures/looked-back.js';
import { networkInNode } from './fixtures/network-in-node.js';

// The parts of the review together, all but the page itself: the large network and the engine's counting are asked about the deals of the gallery. What follows
// from the cards has to be what the gallery shows of these deals. What the KI says there one of its versions did say once; here the review is held to the one that
// the page has now.
const { answer } = await networkInNode('large'), READY = { state: 'ready', part: 1 }, PASS = 32;
const openIn = mask => [...mask.keys()].filter(move => mask[move]), best = (numbers, open) => open.reduce((best, move) => (numbers[move] > numbers[best] ? move : best));

/** What follows from the cards alone at a step. Between no trick and all of them the gallery does not say how many a card brings. */
const byTheCards = ({ at, kind, trick, move, view, open, facts, hands, points, after, reached }) =>
  ({ at, kind, trick, move, view, open, facts, hands, points, after, reached: reached?.map(({ card, points, paid, all }) => [card, points, paid, all]).toSorted(([a], [b]) => a - b) ?? null });

/** The mark for your move at this step of the deal and the KI's own one, from nothing but what the network says and the engine counts. */
async function saysOf(deal, move) {
  const before = deal.beforeYes(), asked = deal.question(), open = openIn(asked.mask);
  if (before && best((await answer(before)).ratings, openIn(before.mask)) === PASS) return ['passed', null];
  const { ratings, hands } = await answer(asked), order = open.toSorted((a, b) => ratings[b] - ratings[a]), its = deal.counted(order, hands);
  const weights = open.map(one => Math.exp(ratings[one] - ratings[order[0]])), partOf = one => weights[open.indexOf(one)] / weights.reduce((sum, weight) => sum + weight, 0);
  return [move === its ? 'same' : its === order[0] && partOf(move) < .05 && partOf(its) >= .6 ? 'far' : 'other', its];
}

for (const [name, { kept, over, bill, steps }] of Object.entries(reviews)) test(`of ${name} the review says what the gallery shows of the cards, and what the large network says now`, { timeout: 60_000 }, async () => {
  const now = await lookedBack(kept, answer), review = Review.of(RULES, kept.seat, kept.cards, kept.moves);
  assert.deepEqual([now.over, now.bill, now.steps.map(byTheCards)], [over, bill, steps.map(byTheCards)]);
  for (const [nth, step] of now.steps.entries()) {
    const deal = review.at(nth), { move, like, advice } = step, [mark, its] = await saysOf(deal, move);
    deal.free();
    assert.deepEqual([like, advice?.move ?? null], [mark, its], `step ${nth}`);
    // And that stands there.
    const says = pastOf({ ...now, on: nth }, null, READY).says.map(({ words }) => words).filter(words => /\bdie KI\b/i.test(words));
    assert.ok(says.length === 1 && (mark === 'same' ? says[0] === 'Wie die KI.' : says[0].includes(mark === 'passed' ? '„Weiter“' : wordsOf(its, step))), `step ${nth}, ${mark}: ${says}`);
  }
  const at = [({ like }) => like === 'far', ({ counts }) => counts].map(is => now.steps.findIndex(is)).find(nth => nth >= 0);
  assert.equal(now.on, at, 'where it begins');
  review.free();
});
