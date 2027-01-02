/** The engine once more, in a worker of its own, for what may take longer than a picture: a card of the strong opponents or of your tip is counted out there, and
 * a deal that is over with open cards. It gets one question after another, those of the table first, then a tip's, then those about a deal that is over. What waits,
 * waits here, so that a question which nobody needs any more never reaches it. One that it has begun ends with the worker as soon as nobody needs it, or the table
 * or a tip comes before it: the longest keep a phone busy for seconds, and another worker is there in a moment. */
import { deadline } from './awake.js';
import { isReal } from './deals.js';
import { RULES } from './settings.js';

/** @typedef {import('./types.ts').Counted} Counted
 * @typedef {import('./types.ts').Reached} Reached
 * @typedef {'off' | 'failed' | 'late' | 'dropped'} Missing why there is no answer, as the network says it (types.ts)
 * What is asked, whose question it is (`How.rank`), how long the worker may be silent over it and how many workers try it, one after the other; `isExtra`: no card hangs on
 * it; and whoever waits for the answer.
 * @typedef {{ asked: object, rank: number, patience: number, tries: number, isExtra?: boolean, id: number, take: (answer: any) => void, fail: (missing: Missing, why: string) => void }} Asking */

/** Whose question goes first is `How.rank`, and of a deal that is over what the KI would have played goes before all else that is counted there. */
const TIP = 1, LOOKS_BACK = 3;
/** The table waits for a card no longer than for its network. The longest counting of a deal that is over takes a slow phone a quarter of a minute. */
const PATIENCE = 5000, FOR_LONG = 60000;
/** Whoever looks back at a deal has nobody else to ask, so a second worker tries again what the first one failed at. For a card there is the engine on the page. */
const TRIES = 2;
/** Whatever it was that failed, a file that did not come, or a phone with too little memory just now, may be over later. So a card has it tried again after this
 * time, and after twice as long each time that it fails once more, up to the longest. */
const AGAIN = 60000, LONGEST = 30 * AGAIN;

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
  /** How often in a row it has failed since the last answer, and when it did last. */
  #failures = 0;
  #failedAt = 0;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  #patience;

  /** @param {() => Worker} create */
  constructor(create = () => new Worker(new URL('./reckoner.worker.js', import.meta.url), { type: 'module' })) {
    this.#create = create;
  }

  /** There will soon be something to count for the table: the worker starts now, so that nobody waits for that as well. */
  wake() {
    if (this.#worker || this.#isDown) return;
    try {
      this.#begin();
    } catch (error) {
      this.#fail(textOf(error));
    }
  }

  /** What counting makes of a card (`Deal.best`). Without an answer it is an Error with `missing`, at once as long as the last failure is no longer ago than its time.
   * @param {import('./types.ts').Position} position @param {number[]} order @param {Float32Array | null} hands @param {import('./types.ts').How} how
   * @returns {Promise<Counted>} */
  best(position, order, hands, { rank, signal }) {
    if (this.#isDown) return Promise.reject(none(signal.aborted ? 'dropped' : 'failed', 'It has failed a moment ago'));
    return this.#ask({ what: 'best', ...position, order, hands }, { rank, signal, patience: PATIENCE, tries: 1 });
  }

  /** How much less each of the others would bring than the first of `order` (`Deal.apart`), for your tip or for whoever looks back at a deal that is over, null where that takes too many
   * positions. Without an answer it is an Error with `missing`. Where it fails for a tip, the cards of the table are counted out all the same.
   * @param {import('./types.ts').Position} position @param {number[]} order @param {Float32Array | null} hands @param {import('./types.ts').How} how @returns {Promise<import('./types.ts').Less[] | null>} */
  apart(position, order, hands, { rank, signal }) {
    const isTip = rank <= TIP;
    return this.#ask({ what: 'apart', ...position, order, hands }, { rank: isTip ? TIP : LOOKS_BACK, signal, patience: FOR_LONG, tries: TRIES, isExtra: isTip });
  }

  /** When this card would have been better than `beside`, the one of the KI (`Deal.onlyIf`), for whoever looks back at a deal that is over, null where there is no such case. Without an answer it is an Error with `missing`.
   * @param {import('./types.ts').Position} position @param {number} card @param {number} beside @param {Float32Array | null} hands @param {import('./types.ts').How} how @returns {Promise<import('./types.ts').Only | null>} */
  onlyIf(position, card, beside, hands, { signal }) {
    return this.#ask({ what: 'onlyIf', ...position, card, beside, hands }, { rank: LOOKS_BACK, signal, patience: FOR_LONG, tries: TRIES });
  }

  /** What each open card comes to at this step of a deal that is over, null where that takes too many positions. Without an answer it is an Error with `missing`.
   * @param {import('./types.ts').Kept | import('./types.ts').RealKept} kept @param {number} step @param {AbortSignal} signal @returns {Promise<Reached[] | null>} */
  reached(kept, step, signal) {
    const dealt = isReal(kept) ? { hand: kept.hand, entries: kept.entries } : { cards: kept.cards, moves: kept.moves };
    return this.#ask({ what: 'reached', rules: RULES, seat: kept.seat, ...dealt, step }, { rank: LOOKS_BACK, signal, patience: FOR_LONG, tries: TRIES });
  }

  /** Lets the worker go, and with it whatever waits. The next question brings another. */
  stop() {
    const all = this.#running ? [this.#running, ...this.#waiting] : this.#waiting;
    this.#waiting = [];
    this.#failures = 0;
    this.#letGo();
    for (const one of all) one.fail('off', 'The worker was let go');
  }

  get #isDown() {
    return this.#failures > 0 && Date.now() - this.#failedAt < Math.min(AGAIN * 2 ** (this.#failures - 1), LONGEST);
  }

  /** @param {object} asked @param {{ rank: number, signal: AbortSignal, patience: number, tries: number, isExtra?: boolean }} how @returns {Promise<any>} */
  #ask(asked, { signal, ...how }) {
    if (signal.aborted) return Promise.reject(none('dropped', 'Nobody needs the answer'));
    return new Promise((resolve, reject) => {
      const settled = () => signal.removeEventListener('abort', drop);
      /** @type {Asking} */
      const one = {
        ...how, asked, id: 0,
        take: answer => { settled(); resolve(answer); },
        fail: (missing, why) => { settled(); reject(none(missing, why)); },
      };
      const drop = () => {
        this.#waiting = this.#waiting.filter(other => other !== one);
        if (this.#running === one) {
          this.#letGo();
          // At the table somebody else may need the next one in a moment. He has begun to ask the network already, so there will be nobody who wakes it.
          if (one.rank <= TIP) this.wake();
        }
        one.fail('dropped', 'Nobody needs the answer any more');
        this.#next();
      };
      signal.addEventListener('abort', drop);
      this.#waiting.push(one);
      this.#next();
    });
  }

  /** The worker gets the most urgent question, of equals the first that came. One that it has already it keeps, unless the table or a tip goes before it: then that
   * one waits once more. */
  #next() {
    const [first, ...others] = this.#waiting;
    if (!first) return;
    const one = others.reduce((one, other) => (other.rank < one.rank ? other : one), first), last = this.#running;
    if (last && (last.rank <= one.rank || one.rank > TIP)) return;
    this.#waiting = this.#waiting.filter(other => other !== one);
    if (last) {
      this.#letGo();
      this.#waiting.unshift(last);
    }
    this.#running = one;
    one.id = ++this.#questions;
    this.#patience = deadline(one.patience, () => this.#fail('It says nothing', 'late'));
    try {
      const worker = this.#worker ?? this.#begin();
      worker.postMessage({ id: one.id, ...one.asked });
    } catch (error) {
      this.#fail(textOf(error));
    }
  }

  #begin() {
    const worker = this.#create();
    worker.onmessage = ({ data: { id, answer, error } }) => {
      const one = this.#running;
      if (!one || id !== one.id) return;
      if (error !== undefined) return this.#fail(error);
      this.#failures = 0;
      this.#free();
      one.take(answer);
      this.#next();
    };
    // Its files did not come, or the browser is too old for it.
    worker.onerror = event => { event.preventDefault?.(); if (this.#worker === worker) this.#fail(event.message || 'The worker did not start'); };
    worker.onmessageerror = () => { if (this.#worker === worker) this.#fail('The worker was not understood'); };
    this.#worker = worker;
    return worker;
  }

  /** The worker is let go, for one that has failed is of no use any more. What it had, another one may try; and nobody at the table waits for that one, who all have
   * the engine on the page.
   * @param {string} why @param {Missing} missing */
  #fail(why, missing = 'failed') {
    const one = this.#running;
    if (!one?.isExtra) {
      this.#failures++;
      this.#failedAt = Date.now();
    }
    this.#letGo();
    const cannotWait = this.#waiting.filter(({ rank }) => rank < LOOKS_BACK);
    this.#waiting = this.#waiting.filter(({ rank }) => rank === LOOKS_BACK);
    if (one && --one.tries > 0) this.#waiting.unshift(one);
    else {
      console.warn(`The worker counts nothing out: ${why}`);
      one?.fail(missing, why);
    }
    for (const other of cannotWait) other.fail('failed', why);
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

/** @param {unknown} error */
const textOf = error => (error instanceof Error ? error.message : String(error));
