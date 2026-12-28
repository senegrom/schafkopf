import assert from 'node:assert/strict';
import test from 'node:test';
import * as reviews from '../gallery/reviews.js';
import { FILES } from '../network/files.js';
import { advise } from '../src/lib/advise.js';
import { Deals } from '../src/lib/deals.js';
import { pastOf } from '../src/lib/past.js';
import { Reviewer } from '../src/lib/review.js';
import { RULES } from '../src/lib/settings.js';
import { Review } from './fixtures/engine.js';
import { networkInNode } from './fixtures/network-in-node.js';

// The parts of the review together, all but the page itself: the small network and the engine's counting are asked about the deals of the gallery, and what the
// screen draws of their answers has to be what the gallery shows of these deals. Only how sure the KI is of the words in LONG is made up there.
// Which customs the KI breaks to its harm is another list with every measurement (measured.js): here it is the one that the gallery has in mind.
const TO_ITS_HARM = ['calls', 'leaves the trick'];
const network = await networkInNode(), READY = { state: 'ready', part: 1 }, { LONG: _madeUp, ...DEALS } = reviews;
/** What the reckoner's worker does, without the worker. */
const reckoner = {
  async reached({ seat, cards, moves }, step) {
    const review = Review.of(RULES, seat, cards, moves);
    try { return review.reached(step, 20_000_000); } finally { review.free(); }
  },
};

/** Looks back at this deal until nothing more is to come. */
async function lookedBack(kept) {
  let now = null, hasAll = () => {};
  const all = new Promise(done => { hasAll = done; }), ratings = asked => network.ratings(asked);
  const reviewer = new Reviewer({
    advise: (seen, how) => advise(asked => ratings(asked, how), seen), status: () => READY, net: () => FILES.network.sha256.slice(0, 12), worse: () => TO_ITS_HARM, reckoner, deals: new Deals(null),
    onChange(reviewed) { now = reviewed; if (reviewed?.steps.every(({ asking, counting }) => !asking && !counting)) hasAll(); },
  }, Review);
  reviewer.open(kept);
  await all;
  return { now, reviewer };
}

/** The same without its flags, and what stands on them, 0 where there is none: the gallery has the shares in tenths of a hundredth, which may round to another one. */
function apart({ hand, answers, ...past }) {
  const without = ({ flag, ...one }) => ({ ...one, isTip: flag?.kind === 'tip' }), numbers = [...hand, ...answers].map(({ flag }) => (flag ? Number.parseInt(flag.words, 10) || flag.words : 0));
  return [{ ...past, hand: hand.map(without), answers: answers.map(without) }, numbers];
}
const isAsMuch = (one, other) => one === other || Math.abs(one - other) <= 1;

for (const [name, deal] of Object.entries(DEALS)) test(`what the screen draws of ${name} is what the gallery shows, at every step`, { timeout: 60_000 }, async () => {
  const { now } = await lookedBack(deal.kept);
  assert.deepEqual([now.on, now.steps.length], [deal.on, deal.steps.length]);
  for (const on of deal.steps.keys()) {
    const ends = { earlier: true, later: false }, [[drawn, numbers], [shown, others]] = [now, deal].map(reviewed => apart(pastOf({ ...reviewed, on, ...ends }, null, READY)));
    assert.deepEqual(drawn, shown, `step ${on}`);
    assert.ok(numbers.every((number, nth) => isAsMuch(number, others[nth])), `step ${on}: ${numbers} for ${others}`);
  }
});
