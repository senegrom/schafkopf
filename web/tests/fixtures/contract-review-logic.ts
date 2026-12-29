/** What the page may count on from the logic of the review, held to types.ts. It is only checked, never run (types.test.js). */
import { FILES } from '../../network/files.js';
import { advise, kiName } from '../../src/lib/advise.js';
import { Deals as BuiltDeals } from '../../src/lib/deals.js';
import { Networks } from '../../src/lib/networks.js';
import { Reviewer as BuiltReviewer } from '../../src/lib/review.js';
import type { TableSession } from '../../src/lib/session.js';
import type { Deals, Held, Kept, Reckoner, Reviewer, Settings } from '../../src/lib/types.ts';

declare const storage: Storage | null, session: TableSession, settings: Settings, reckoner: Reckoner;
declare let held: Held;

const AllDeals: typeof Deals = BuiltDeals, Reviewing: typeof Reviewer = BuiltReviewer;
const networks = new Networks({ storage, base: 'https://test.invalid/', settings: () => settings, isHidden: () => false, onChange: () => reviewer.look() });
const deals = new AllDeals(storage), reviewer: Reviewer = new Reviewing({
  advise: (seen, how) => advise(asked => networks.large.answer(asked, how), seen), status: () => networks.review, net: kiName(FILES.large), needs: () => networks.lookBack(true), reckoner, deals,
  onChange: review => { held = { ...held, review }; },
});
/** The deal on the table, once it is over. */
const kept: Kept | null = session.kept();
if (kept) deals.add(kept);
if (kept && reviewer.has(kept)) { session.hold('sheet', true); reviewer.open(kept); }
networks.bring();
networks.leave();
reviewer.close();
networks.lookBack(false);
void held;

// @ts-expect-error A deal that goes on is none that could be kept.
deals.add(session.kept());
