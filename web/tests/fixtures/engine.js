/** The built engine in Node. */
import { readFileSync } from 'node:fs';
import init, { Deal, Review } from '../../src/wasm/schafkopf.js';

await init({ module_or_path: readFileSync(new URL('../../src/wasm/schafkopf_bg.wasm', import.meta.url)) });
export { Deal, Review };
