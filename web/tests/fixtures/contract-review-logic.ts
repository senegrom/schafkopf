/** What the page may count on from the logic of the review, held to types.ts. It is only checked, never run (types.test.js). */
import { FILES } from '../../network/files.js';
import { advise } from '../../src/lib/advise.js';
import { Deals as BuiltDeals } from '../../src/lib/deals.js';
import { worseIn } from '../../src/lib/measured.js';
import { Reviewer as BuiltReviewer } from '../../src/lib/review.js';
import type { TableSession } from '../../src/lib/session.js';
import type { Deals, Held, Kept, NetworkClient, Reckoner, Reviewer } from '../../src/lib/types.ts';

declare const storage: Storage | null, session: TableSession, network: NetworkClient, reckoner: Reckoner;
declare let held: Held;

const AllDeals: typeof Deals = BuiltDeals, Reviewing: typeof Reviewer = BuiltReviewer;
const deals = new AllDeals(storage), reviewer: Reviewer = new Reviewing({
  advise: (seen, how) => advise(asked => network.ratings(asked, how), seen), status: () => network.status, net: () => FILES.network.sha256.slice(0, 12), worse: () => worseIn('network'), reckoner, deals,
  onChange: review => { held = { ...held, review }; },
});
/** The deal on the table, once it is over. */
const kept: Kept | null = session.kept();
if (kept) deals.add(kept);
if (kept && reviewer.has(kept)) { session.hold('sheet', true); reviewer.open(kept); }
reviewer.look();
reviewer.close();
void held;

// @ts-expect-error A deal that goes on is none that could be kept.
deals.add(session.kept());
