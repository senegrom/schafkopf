import assert from 'node:assert/strict';
import test from 'node:test';
import * as reviews from '../gallery/reviews.js';
import { pastOf } from '../src/lib/past.js';
import { lookedBack } from './fixtures/looked-back.js';
import { networkInNode } from './fixtures/network-in-node.js';

// The parts of the review together, all but the page itself: the large network and the engine's counting are asked about the deals of the gallery, and what the
// screen draws of their answers has to be what the gallery shows of these deals. Only how sure the KI is of the words in LONG is made up there.
const { ratings } = await networkInNode('large'), READY = { state: 'ready', part: 1 }, { LONG: _madeUp, ...DEALS } = reviews;

/** The same without its flags, and what stands on them, 0 where there is none: the gallery has the shares in tenths of a hundredth, which may round to another one. */
function apart({ hand, answers, ...past }) {
  const without = ({ flag, ...one }) => ({ ...one, isTip: flag?.kind === 'tip' }), numbers = [...hand, ...answers].map(({ flag }) => (flag ? Number.parseInt(flag.words, 10) || flag.words : 0));
  return [{ ...past, hand: hand.map(without), answers: answers.map(without) }, numbers];
}
const isAsMuch = (one, other) => one === other || Math.abs(one - other) <= 1;

for (const [name, deal] of Object.entries(DEALS)) test(`what the screen draws of ${name} is what the gallery shows, at every step`, { timeout: 60_000 }, async () => {
  const now = await lookedBack(deal.kept, ratings);
  assert.deepEqual([now.on, now.steps.length], [deal.on, deal.steps.length]);
  for (const on of deal.steps.keys()) {
    const ends = { earlier: true, later: false }, [[drawn, numbers], [shown, others]] = [now, deal].map(reviewed => apart(pastOf({ ...reviewed, on, ...ends }, null, READY)));
    assert.deepEqual(drawn, shown, `step ${on}`);
    assert.ok(numbers.every((number, nth) => isAsMuch(number, others[nth])), `step ${on}: ${numbers} for ${others}`);
  }
});
