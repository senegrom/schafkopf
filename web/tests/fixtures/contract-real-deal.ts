/** The real table that is built for the page has every function that types.ts lists, and help is given it as it is given a deal. This is only checked, never run
 * (types.test.js); what the functions give is held to types.ts in real-deal.test.js. */
import { Real as Built } from '../../src/wasm/schafkopf.js';
import type { Asks, Entry, Real, Refused, Seen } from '../../src/lib/types.ts';

declare const built: Built;
const real: Real = built, seen: Seen = real, asks: Asks = real;
const made: Pick<typeof Real, 'begin' | 'restore'> = Built;
const refused: Refused | null = real.play({ place: null, move: 32 });
const reason: string | undefined = refused?.reason, next: Entry | undefined = real.open()[0];
void [seen, asks, made, reason, next];

// @ts-expect-error Nobody knows what the others would do with their cards.
real.plain(0);
// @ts-expect-error Whose turn it is stands with what can come next.
real.turn();
