/** How the page puts the evening with real cards together, by its types. It is only checked, never run (types.test.js). */
import { REAL_KEY, RealEvening as Evening, UNTOLD } from '../../src/lib/real.js';
import type { Held, Ledger, Priced, price as Price, RealEvening, Rules, Told } from '../../src/lib/types.ts';
import { realLine } from '../../src/lib/words.de.js';
import { price as built } from '../../src/wasm/schafkopf.js';

declare const rules: Rules, storage: Storage | null;
declare let held: Held;

const price: typeof Price = built, answer: Priced = price(rules, UNTOLD);
const Built: typeof RealEvening = Evening;
const evening: RealEvening = new Built({ price: told => price(rules, told), storage, onChange: real => { held = { ...held, real }; }, onBill: (deal: string, its: Told, paid: number[]) => { void [deal, its, paid]; } });
const now: Ledger = evening.state, told: Told = now.told, line: string = realLine(now), key: string = REAL_KEY;
evening.tell('declarer', 2);
evening.tell('points', null);
evening.step('runs', true);
evening.lay(null);
evening.changed(new StorageEvent('storage', { key: REAL_KEY }));
void [answer, told, line, key];

// @ts-expect-error Somebody sits at each of four places, and nobody at a fifth.
evening.tell('declarer', 4);
// @ts-expect-error A Kontra was said or not.
evening.tell('kontra', 1);
// @ts-expect-error Only the two numbers go up and down.
evening.step('all', true);
