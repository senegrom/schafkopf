/** The engine that is built for the page has every function that types.ts lists, those too that a deal may lack until everybody has them. What they give is
 * held to types.ts in engine.test.js, since the built module says no more of it than that it is anything. This is only checked, never run (types.test.js). */
import { Deal as Built } from '../../src/wasm/schafkopf.js';
import type { Deal, Seen } from '../../src/lib/types.ts';

declare const built: Built;
const deal: Required<Deal> = built, seen: Seen = built;
const made: Pick<typeof Deal, 'fresh' | 'restore'> = Built;
void [deal, seen, made];
