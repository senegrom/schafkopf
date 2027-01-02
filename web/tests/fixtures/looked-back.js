/** A deal that is over, looked back at until nothing more is to come, by the page's own parts: with the answers of this network, and with the engine's counting but without
 * its worker. */
import { FILES } from '../../network/files.js';
import { adviceFrom, kiName } from '../../src/lib/advise.js';
import { Deals, isReal } from '../../src/lib/deals.js';
import { Reviewer } from '../../src/lib/review.js';
import { RULES } from '../../src/lib/settings.js';
import { Review } from './engine.js';
import { reckonerInNode } from './reckoner-in-node.js';

const READY = { state: 'ready', part: 1 };
/** What the reckoner's worker does. */
export const reckoner = {
  ...reckonerInNode,
  async reached(kept, step) {
    const review = isReal(kept) ? Review.real(RULES, kept.seat, kept.hand, kept.entries) : Review.of(RULES, kept.seat, kept.cards, kept.moves);
    try { return review.reached(step, 20_000_000); } finally { review.free(); }
  },
};

/** What the page is told in the end. `counter` counts the cards out, for the KI and for whoever looks back, and `deals` are where what is found is kept. */
export async function lookedBack(kept, answer, counter = reckoner, { deals = new Deals(null), status = READY } = {}) {
  let now = null, hasAll = () => {};
  const all = new Promise(done => { hasAll = done; }), reviewer = new Reviewer({
    advise: adviceFrom({ network: { answer, status: READY }, reckoner: counter }), status: () => status, net: kiName(FILES.large), needs() {}, reckoner: counter, deals,
    onChange(reviewed) { now = reviewed ?? now; if (now?.steps.every(({ asking, weighing, counting, seeking }) => !asking && !weighing && !counting && !seeking)) hasAll(); },
  }, Review);
  reviewer.open(kept);
  await all;
  reviewer.close();
  return now;
}
