/** A deal that is over, looked back at until nothing more is to come, by the page's own parts: with the answers of this network, and with the engine's counting but without
 * its worker. */
import { FILES } from '../../network/files.js';
import { advise } from '../../src/lib/advise.js';
import { Deals } from '../../src/lib/deals.js';
import { Reviewer } from '../../src/lib/review.js';
import { RULES } from '../../src/lib/settings.js';
import { Review } from './engine.js';

/** What the reckoner's worker does. */
const reckoner = {
  async reached({ seat, cards, moves }, step) {
    const review = Review.of(RULES, seat, cards, moves);
    try { return review.reached(step, 20_000_000); } finally { review.free(); }
  },
};

/** What the page is told in the end. */
export async function lookedBack(kept, ratings) {
  let now = null, hasAll = () => {};
  const all = new Promise(done => { hasAll = done; }), reviewer = new Reviewer({
    advise: seen => advise(ratings, seen), status: () => ({ state: 'ready', part: 1 }), net: FILES.large.sha256.slice(0, 12), needs() {}, reckoner, deals: new Deals(null),
    onChange(reviewed) { now = reviewed ?? now; if (now?.steps.every(({ asking, counting }) => !asking && !counting)) hasAll(); },
  }, Review);
  reviewer.open(kept);
  await all;
  reviewer.close();
  return now;
}
