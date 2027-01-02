/** How the page puts the real table together, by its types. It is only checked, never run (types.test.js). */
import { pastOf } from '../../src/lib/past.js';
import { RealTable as Built, TABLE_KEY } from '../../src/lib/real-table.js';
import { Deals as BuiltDeals, REAL_DEALS_KEY } from '../../src/lib/deals.js';
import { Reviewer as BuiltReviewer } from '../../src/lib/review.js';
import type { Advise, Deals, Entry, NetworkStatus, Past, Real, RealEvening, RealKept, RealState, RealTable, Reckoner, Reviewed, Reviewer, Rules } from '../../src/lib/types.ts';
import { Real as Engine } from '../../src/wasm/schafkopf.js';

declare const rules: Rules, storage: Storage | null, evening: RealEvening, advise: Advise, status: NetworkStatus, reckoner: Reckoner;
declare let now: RealState, reviewed: Reviewed | null;

const Table: typeof RealTable = Built, AllDeals: typeof Deals = BuiltDeals, Reviewing: typeof Reviewer = BuiltReviewer, deals: Deals<RealKept> = new AllDeals<RealKept>(storage, REAL_DEALS_KEY);
const table: RealTable = new Table({ Real: Engine as unknown as typeof Real, rules, storage, evening, deals, now: () => Date.now(), onChange: state => { now = state; } });
const key: string = TABLE_KEY, first: Entry | undefined = table.state.asks?.open[0], wasOpen: boolean = table.wasOpen;
table.open(true);
table.deals(2);
table.tap(4);
table.tell({ place: 1, move: 33 });
table.early(true);
table.finish();
table.changed(new StorageEvent('storage', { key }));
const asked: number | null = table.peek(table.state.mine[0].state.at, seen => seen.question().mask.length);
/** Its deals are looked back at as those of the page's own table are, and each goes on to others of its kind. */
const reviewer: Reviewer = new Reviewing({ advise, status: () => status, net: '', needs() {}, reckoner, deals, onChange: review => { reviewed = review; } }), kept: RealKept | null = table.kept();
if (kept && reviewer.has(kept)) reviewer.open(kept);
table.tipped();
const drawn: Past | null = reviewed! && pastOf(reviewed, null, status);
void [first, wasOpen, asked, now!, drawn];

// @ts-expect-error A deal of the page's own table has no name here, and is kept among others.
deals.add({ deal: 1, seat: 0, cards: [], moves: [], paid: 0, tipped: false, found: null });

// @ts-expect-error Somebody sits at each of four places, and nobody at a fifth.
table.deals(4);
// @ts-expect-error Help is not told how the cards lie that nobody has seen.
table.peek(1, seen => seen.record());
