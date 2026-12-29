/** The engine once more, in a worker of its own, for what may take longer than a picture: a deal that is over is counted out with open cards. The worker
 * starts at the first question and gets one after another. What waits, waits here, so that a question which nobody needs any more never reaches it. */
import { deadline } from './awake.js';
import { RULES } from './settings.js';

/** @typedef {import('./types.ts').Reached} Reached
 * @typedef {'off' | 'failed' | 'dropped'} Missing why there is no answer, as the network says it (types.ts)
 * A question, how often a worker has had it, and whoever waits for its answer.
 * @typedef {{ asked: object, id: number, tries: number, take: (reached: Reached[] | null) => void, fail: (missing: Missing, why: string) => void }} Asking */

/** A worker that says nothing for so long is gone. The longest counting takes a slow phone a quarter of it. */
const PATIENCE = 60000;
/** So many workers try a question, one after the other, before it has no answer. */
const TRIES = 2;

/** @param {Missing} missing @param {string} why */
const none = (missing, why) => Object.assign(new Error(why), { missing });

export class Reckoner {
  #create;
  /** @type {Worker | null} */
  #worker = null;
  /** What waits, in the order in which it came. @type {Asking[]} */
  #waiting = [];
  /** The question that the worker has. @type {Asking | null} */
  #running = null;
  #questions = 0;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  #patience;

  /** @param {() => Worker} create */
  constructor(create = () => new Worker(new URL('./reckoner.worker.js', import.meta.url), { type: 'module' })) {
    this.#create = create;
  }

  /** What each open card comes to at this step of a deal that is over, null where that takes too many positions. Whoever has no answer gets an Error with
   * `missing`. A question that the worker has begun ends with the worker as soon as nobody needs it: the longest keep a phone busy for seconds, and another
   * worker is there in a moment.
   * @param {Pick<import('./types.ts').Kept, 'seat' | 'cards' | 'moves'>} kept @param {number} step @param {AbortSignal} signal @returns {Promise<Reached[] | null>} */
  reached({ seat, cards, moves }, step, signal) {
    if (signal.aborted) return Promise.reject(none('dropped', 'Nobody needs the answer'));
    return new Promise((resolve, reject) => {
      const settled = () => signal.removeEventListener('abort', drop);
      /** @type {Asking} */
      const one = {
        asked: { rules: RULES, seat, cards, moves, step }, id: 0, tries: 0,
        take: reached => { settled(); resolve(reached); },
        fail: (missing, why) => { settled(); reject(none(missing, why)); },
      };
      const drop = () => {
        this.#waiting = this.#waiting.filter(other => other !== one);
        if (this.#running === one) this.#letGo();
        one.fail('dropped', 'Nobody needs the answer any more');
        this.#next();
      };
      signal.addEventListener('abort', drop);
      this.#waiting.push(one);
      this.#next();
    });
  }

  /** Lets the worker go, and with it whatever waits. The next question brings another. */
  stop() {
    const all = this.#running ? [this.#running, ...this.#waiting] : this.#waiting;
    this.#waiting = [];
    this.#letGo();
    for (const one of all) one.fail('off', 'The worker was let go');
  }

  /** The worker gets the first question that waits, unless it has one already. */
  #next() {
    const [one, ...others] = this.#waiting;
    if (this.#running || !one) return;
    this.#waiting = others;
    this.#running = one;
    one.id = ++this.#questions;
    one.tries++;
    this.#patience = deadline(PATIENCE, () => this.#fail('It says nothing'));
    try {
      this.#worker ??= this.#begin();
      this.#worker.postMessage({ id: one.id, ...one.asked });
    } catch (error) {
      this.#fail(error instanceof Error ? error.message : String(error));
    }
  }

  #begin() {
    const worker = this.#create();
    worker.onmessage = ({ data: { id, reached, error } }) => {
      const one = this.#running;
      if (id !== one?.id) return;
      if (error !== undefined) return this.#fail(error);
      this.#free();
      one?.take(reached);
      this.#next();
    };
    // Its files did not come, or the browser is too old for it.
    worker.onerror = event => { event.preventDefault?.(); if (this.#worker === worker) this.#fail(event.message || 'The worker did not start'); };
    worker.onmessageerror = () => { if (this.#worker === worker) this.#fail('The worker was not understood'); };
    return worker;
  }

  /** The worker is let go, for one that has failed is of no use any more, and another one tries the question that it had.
   * @param {string} why */
  #fail(why) {
    const one = this.#running;
    this.#letGo();
    if (one && one.tries < TRIES) this.#waiting = [one, ...this.#waiting];
    else if (one) {
      console.warn(`Nothing is counted out: ${why}`);
      one.fail('failed', why);
    }
    this.#next();
  }

  #letGo() {
    this.#worker?.terminate();
    this.#worker = null;
    this.#free();
  }

  #free() {
    clearInterval(this.#patience);
    this.#running = null;
  }
}
