/** How the page puts the real table together, by its types. It is only checked, never run (types.test.js). */
import { RealTable as Built, TABLE_KEY } from '../../src/lib/real-table.js';
import type { Entry, Real, RealEvening, RealState, RealTable, Rules } from '../../src/lib/types.ts';
import { Real as Engine } from '../../src/wasm/schafkopf.js';

declare const rules: Rules, storage: Storage | null, evening: RealEvening;
declare let now: RealState;

const Table: typeof RealTable = Built;
const table: RealTable = new Table({ Real: Engine as unknown as typeof Real, rules, storage, evening, now: () => Date.now(), onChange: state => { now = state; } });
const key: string = TABLE_KEY, first: Entry | undefined = table.state.asks?.open[0], wasOpen: boolean = table.wasOpen;
table.open(true);
table.deals(2);
table.tap(4);
table.tell({ place: 1, move: 33 });
table.early(true);
table.finish();
table.changed(new StorageEvent('storage', { key }));
const asked: number | null = table.peek(table.state.mine[0].state.at, seen => seen.question().mask.length);
void [first, wasOpen, asked, now!];

// @ts-expect-error Somebody sits at each of four places, and nobody at a fifth.
table.deals(4);
// @ts-expect-error Help is not told how the cards lie that nobody has seen.
table.peek(1, seen => seen.record());
