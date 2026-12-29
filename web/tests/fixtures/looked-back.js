/** A deal that is over, looked back at until nothing more is to come, by the page's own parts: with the answers of this network, and with the engine's counting but without
 * its worker. */
import { FILES } from '../../network/files.js';
import { adviceFrom, kiName } from '../../src/lib/advise.js';
import { Deals } from '../../src/lib/deals.js';
import { Reviewer } from '../../src/lib/review.js';
import { RULES } from '../../src/lib/settings.js';
import { Review } from './engine.js';
import { reckonerInNode } from './reckoner-in-node.js';

const READY = { state: 'ready', part: 1 };
/** What the reckoner's worker does. */
const reckoner = {
  ...reckonerInNode,
  async reached({ seat, cards, moves }, step) {
    const review = Review.of(RULES, seat, cards, moves);
    try { return review.reached(step, 20_000_000); } finally { review.free(); }
  },
};

/** What the page is told in the end. */
export async function lookedBack(kept, answer) {
  let now = null, hasAll = () => {};
  const all = new Promise(done => { hasAll = done; }), reviewer = new Reviewer({
    advise: adviceFrom({ network: { answer, status: READY }, reckoner }), status: () => READY, net: kiName(FILES.large), needs() {}, reckoner, deals: new Deals(null),
    onChange(reviewed) { now = reviewed ?? now; if (now?.steps.every(({ asking, counting }) => !asking && !counting)) hasAll(); },
  }, Review);
  reviewer.open(kept);
  await all;
  reviewer.close();
  return now;
}
