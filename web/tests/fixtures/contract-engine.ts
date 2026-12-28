/** The engine that is built for the page has every function that types.ts lists, and so has the reckoner, who asks it in a worker of its own. What they give is
 * held to types.ts in engine.test.js, since the built module says no more of it than that it is anything. This is only checked, never run (types.test.js). */
import { Reckoner as Counts } from '../../src/lib/reckoner.js';
import '../../src/lib/reckoner.worker.js';
import { Deal as Built, Review as BuiltReview } from '../../src/wasm/schafkopf.js';
import type { Deal, Reckoner, Review, Seen } from '../../src/lib/types.ts';

declare const built: Built, builtReview: BuiltReview;
const deal: Deal = built, seen: Seen = built, review: Review = builtReview;
const made: Pick<typeof Deal, 'fresh' | 'restore'> = Built, of: Pick<typeof Review, 'of'> = BuiltReview;
const Counting: typeof Reckoner = Counts;
void [deal, seen, review, made, of, Counting];
