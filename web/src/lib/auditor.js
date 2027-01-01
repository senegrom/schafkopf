/** The list of the deals that are over, with what your cards have cost in each, and who goes through those of which nobody knows that yet. He has the KI asked just what a look back at the deal would ask it for
 * that (review.js), the newest deal first, and what comes of it is kept with the deal, as if somebody had looked at it. He begins only as somebody presses for it, tries each deal once, and ends at once at a word.
 * While one of them is looked at he stands still: then whoever looks goes first. */
import { isUnjudged } from './cost.js';
import { textOf } from './deals.js';
import { Reviewer } from './review.js';

/** @typedef {import('./types.ts').Kept | import('./types.ts').RealKept} Kept
 * @typedef {import('./types.ts').Listed} Listed
 * @typedef {ConstructorParameters<typeof import('./types.ts').Auditor>[0]} Parts
 * He has `tried` these since he has begun, by all of them but what was found; `now` is the one that he is at, if the KI is there.
 * @typedef {{ tried: Set<string>, now: string | null }} Round */

/** Nobody looks at the deal meanwhile, so nothing is counted with open cards. */
const reckoner = { reached: () => Promise.reject(new Error('Nobody asks for that here')) };

export class Auditor {
  #parts; #reviewer;
  /** @type {Round | null} */
  #round = null;
  #isResting = false;
  /** What was read of each deal, by all that is kept of it: only what has changed is read anew. @type {Map<string, Listed>} */
  #read = new Map();

  /** @param {Parts} parts @param {ConstructorParameters<typeof Reviewer>[1]} [Engine] */
  constructor(parts, Engine) {
    this.#parts = parts;
    const { advise, status, net, deals } = parts;
    this.#reviewer = new Reviewer({ advise, status, net, needs() {}, reckoner, deals, isBrief: true, onChange: reviewed => this.#heard(reviewed) }, Engine);
  }

  /** The newest first. @returns {Listed[]} */
  all() {
    const last = this.#read;
    this.#read = new Map(this.#parts.deals.all().map(kept => { const text = JSON.stringify(kept); return [text, last.get(text) ?? { ...this.#reviewer.sumUp(kept), key: textOf(kept) }]; }));
    return [...this.#read.values()].reverse();
  }

  /** Whether he goes through them, or will again once nobody looks at one of them. */
  get isOn() {
    return this.#round !== null;
  }

  start() {
    if (this.#round) return;
    this.#round = { tried: new Set(), now: null };
    this.#next();
  }

  /** What he has come to of the deal that he is at is kept too. */
  halt() {
    this.#end();
  }

  /** Somebody looks at one of the deals, or does not any more: then it goes on, with the one that he was at.
   * @param {boolean} isResting */
  rest(isResting) {
    this.#isResting = isResting;
    const round = this.#round;
    if (!round) return;
    if (!isResting) return this.#next();
    this.#leave(round, false);
  }

  /** It stands otherwise with the network. */
  look() {
    const round = this.#round;
    if (!round || this.#isResting) return;
    if (round.now !== null && this.#isThere) this.#reviewer.look();
    else if (round.now === null || this.#isLost) this.#next();
  }

  get #isThere() {
    return this.#parts.status().state === 'ready';
  }
  /** It will not come by itself. */
  get #isLost() {
    return ['failed', 'off'].includes(this.#parts.status().state);
  }

  #next() {
    const round = this.#round;
    if (!round || this.#isResting) return;
    if (this.#isLost) return this.#end(true);
    const left = this.all().filter(({ key, decided, sum }) => decided && !sum && !round.tried.has(key)), [first] = left;
    if (!first) return this.#end();
    const at = { nth: round.tried.size + 1, of: round.tried.size + left.length };
    if (!this.#isThere) return this.#parts.onChange({ ...at, key: null, part: this.#parts.status().part });
    round.now = first.key;
    round.tried.add(first.key);
    this.#parts.onChange({ ...at, key: first.key, part: null });
    // Whoever was told of it may have ended it.
    if (round === this.#round && round.now === first.key) this.#reviewer.open(first.kept);
  }

  /** @param {import('./types.ts').Reviewed | null} reviewed */
  #heard(reviewed) {
    const round = this.#round;
    // Where the KI has gone meanwhile nothing more is to come of this deal either, but that is no reason to go on to the next.
    if (!round || !reviewed || !this.#isThere || reviewed.steps.some(isUnjudged)) return;
    this.#leave(round, true);
    this.#next();
  }

  /** What was found is kept with that. A deal that he `hasDone`, or at least tried, is none for this time. @param {Round} round @param {boolean} hasDone */
  #leave(round, hasDone) {
    if (round.now !== null && !hasDone) round.tried.delete(round.now);
    round.now = null;
    this.#reviewer.close();
  }

  /** @param {boolean} isLost the KI has gone, or did not come */
  #end(isLost = false) {
    const round = this.#round;
    if (!round) return;
    this.#round = null;
    this.#leave(round, true);
    this.#parts.onChange(null, isLost);
  }
}
