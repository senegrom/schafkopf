/** The built engine in Node. */
import { readFileSync } from 'node:fs';
import * as built from '../../src/wasm/schafkopf.js';
import { reviewOf } from './made-up-review.js';

const { default: init, Deal } = built;
await init({ module_or_path: readFileSync(new URL('../../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

/** One that was built before there was a `Review` has it made of its `Deal`. */
const Review = built.Review ?? reviewOf(Deal);

export { Deal, Review };
