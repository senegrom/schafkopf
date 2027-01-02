/** How the page puts the list of earlier deals together, by the types of its parts. It is only checked, never run (types.test.js). */
import { Auditor as BuiltAuditor } from '../../src/lib/auditor.js';
import { Deals as BuiltDeals, isReal, REAL_DEALS_KEY } from '../../src/lib/deals.js';
import { earlierOf } from '../../src/lib/earlier.js';
import type { Advise, Auditor, Deals, Earlier, EarlierPicture, Held, Kept, NetworkStatus, OnEarlier, RealKept, Reviewer } from '../../src/lib/types.ts';

declare const storage: Storage | null, advise: Advise, status: NetworkStatus, reviewer: Reviewer;
declare let held: Held;

const AllDeals: typeof Deals = BuiltDeals, Auditing: typeof Auditor = BuiltAuditor, deals: Deals<Kept> = new AllDeals(storage), dealsThere = new AllDeals<RealKept>(storage, REAL_DEALS_KEY);
const auditor: Auditor = new Auditing({ advise, status: () => status, net: '904600c3960f 1', deals, onChange: (round, isLost = false) => { if (held.earlier) held = { ...held, earlier: { ...held.earlier, all: auditor.all(), round, isLost } }; } });
new Auditing({ advise, status: () => status, net: '', deals: dealsThere, onChange() {} });
const earlier: Earlier = { all: auditor.all(), only: false, round: null, isLost: false, top: 0 }, drawn: EarlierPicture = earlierOf(earlier, 55e6);
const on: OnEarlier = { look: kept => { if (!isReal(kept)) { auditor.rest(true); reviewer.open(kept); } }, only() {}, recount: isOn => { if (isOn) auditor.start(); else auditor.halt(); }, scrolled() {} };
on.look(drawn.rows[0].kept, drawn.rows[0].key);
auditor.look();
auditor.rest(false);
void auditor.isOn;

// @ts-expect-error What he finds has to be kept somewhere, or he would go on for ever.
new Auditing({ advise, status: () => status, net: '', deals: { all: () => [] }, onChange() {} });
