/** The network that is chosen, for whoever asks it: a worker loads it and answers one question after another. What waits, waits here, so that a question
 * which nobody needs any more never reaches the worker. The table is asked for first, then a tip, then a deal that is over. */
import { FILES } from '../../network/files.js';
import { deadline } from './awake.js';

/** @typedef {import('./types.ts').NetworkStatus} NetworkStatus
 * @typedef {import('./types.ts').Question} Question
 * @typedef {import('./types.ts').Missing} Missing
 * @typedef {'network' | 'large'} Name which network, as network/files.js calls the small one and the large one
 * A question, and whoever waits for its answer.
 * @typedef {{ asked: Question, rank: number, id: number, take: (ratings: Float32Array) => void, fail: (missing: Missing, why: string) => void }} Asking */

/** An answer after so long is none. A phone needs a second or so for a large network. */
const PATIENCE = 5000;
/** So many answers in a row that failed or came too late, and the network is let go. */
const TOO_OFTEN = 3;
/** Whatever it was that failed, files that were not to be had, a phone with too little memory just now or with too much to do, may be over later. So it is
 * tried again at the next question after this time, and after twice as long each time that it fails once more, up to the longest. */
const AGAIN = 60000, LONGEST = 30 * AGAIN;
/** On its way it says how much of its files has come. If nothing is heard for so long, it stands still. A download may be silent for a minute
 * (kept-files.js), and to make itself ready a slow phone needs some seconds. */
const STANDSTILL = 90000;

/** The open move that the network rates highest, or -1 if it rates none of them.
 * @param {Float32Array} ratings @param {Uint8Array} open */
export function best(ratings, open) {
  let best = -1;
  for (let move = 0; move < open.length; move++) if (open[move] && ratings[move] > (best < 0 ? -Infinity : ratings[best])) best = move;
  return best;
}

/** @param {Missing} missing @param {string} why */
const none = (missing, why) => Object.assign(new Error(why), { missing });

export class NetworkClient {
  #create; #onStatus;
  /** @type {Worker | null} */
  #worker = null;
  /** @type {Name} */
  #name = 'network';
  /** @type {NetworkStatus} */
  #status = { state: 'off', part: 0 };
  /** What waits, in the order in which it came. @type {Asking[]} */
  #waiting = [];
  /** The question that the worker has. @type {Asking | null} */
  #running = null;
  #questions = 0;
  /** How many answers in a row failed or came too late. A network that was let go for them has a single chance when it is tried again. */
  #late = 0;
  /** How often in a row it has failed as a whole, and when it did last; null while it is there, on its way or not wanted. */
  #failures = 0;
  /** @type {number | null} */
  #failedAt = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  #silence;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  #patience;

  /** @param {(status: NetworkStatus) => void} onStatus @param {() => Worker} create */
  constructor(onStatus, create = () => new Worker(new URL('./network.worker.js', import.meta.url), { type: 'module' })) {
    this.#onStatus = onStatus;
    this.#create = create;
  }

  get status() {
    return this.#status;
  }

  /** Loads this network, unless it is there or on its way. Another one is let go first: a phone has hardly room for two.
   * @param {Name} name */
  start(name) {
    if (this.#worker && this.#name === name) return;
    this.#end('loading', 'Another network was chosen');
    this.#name = name;
    this.#late = this.#failures = 0;
    this.#begin();
  }

  #begin() {
    this.#failedAt = null;
    this.#say('loading', 0);
    this.#listen();
    try {
      const worker = this.#create();
      this.#worker = worker;
      worker.onmessage = ({ data }) => { if (this.#worker === worker) this.#hear(data); };
      // The worker's own files did not come, or the browser is too old for it.
      worker.onerror = event => { event.preventDefault?.(); if (this.#worker === worker) this.#fail(event.message || 'The worker did not start'); };
      worker.onmessageerror = () => { if (this.#worker === worker) this.#fail('The worker was not understood'); };
      const loader = new URL('../../runtime/ort-wasm-simd-threaded.mjs', import.meta.url).href;
      worker.postMessage({ files: FILES, name: this.#name, base: document.baseURI, loader, isAlone: !globalThis.navigator?.serviceWorker });
    } catch (error) {
      this.#fail(error instanceof Error ? error.message : String(error));
    }
  }

  /** Lets the network go, and frees what it holds. */
  stop() {
    this.#end('off', 'The network was let go');
    this.#failedAt = null;
    this.#say('off', 0);
  }

  /** What it lacked may be there again, as when the connection or the player comes back. */
  retry() {
    if (this.#failedAt === null) return;
    this.#failures = 0;
    this.#begin();
  }

  /** What the network says of all moves, a number each and the highest for the best. Whoever has no answer gets an Error with `missing`, at once while the
   * network is not there. One that has failed is tried again by the first question after its time.
   * @param {Question} asked @param {import('./types.ts').How} how @returns {Promise<Float32Array>} */
  ratings(asked, { rank, signal }) {
    if (signal.aborted) return Promise.reject(none('dropped', 'Nobody needs the answer'));
    if (this.#failedAt !== null && Date.now() - this.#failedAt > Math.min(AGAIN * 2 ** (this.#failures - 1), LONGEST)) this.#begin();
    const { state } = this.#status;
    if (state !== 'ready') return Promise.reject(none(state, `The network is ${state}`));
    return new Promise((resolve, reject) => {
      const settled = () => signal.removeEventListener('abort', drop);
      /** @type {Asking} */
      const one = {
        asked, rank, id: 0,
        take: ratings => { settled(); resolve(ratings); },
        fail: (missing, why) => { settled(); reject(none(missing, why)); },
      };
      // What the worker has begun it brings to its end, but for nobody.
      const drop = () => { this.#waiting = this.#waiting.filter(other => other !== one); one.fail('dropped', 'Nobody needs the answer any more'); };
      signal.addEventListener('abort', drop);
      this.#waiting.push(one);
      this.#next();
    });
  }

  /** The worker gets the most urgent question, of equals the first that came, unless it has one already. */
  #next() {
    const worker = this.#worker, [first, ...others] = this.#waiting;
    if (!worker || this.#running || !first) return;
    const one = others.reduce((one, other) => (other.rank < one.rank ? other : one), first), { planes, mask } = one.asked;
    this.#waiting = this.#waiting.filter(other => other !== one);
    this.#running = one;
    one.id = ++this.#questions;
    this.#giveTime();
    worker.postMessage({ id: one.id, planes, mask });
  }

  /** From now on the worker has its time for the question. After that the next one goes to it, whether it is done or not, so that nobody waits for ever. */
  #giveTime() {
    clearInterval(this.#patience);
    this.#patience = deadline(PATIENCE, () => this.#miss('late', 'It answers too late'));
  }

  /** @param {any} data */
  #hear(data) {
    if (data.loading !== undefined) {
      this.#listen();
      this.#say('loading', data.loading, data.size ?? this.#status.size);
    } else if (data.ready) {
      clearInterval(this.#silence);
      this.#say('ready', 1, 0);
    } else if (data.failed !== undefined) this.#fail(data.failed);
    else if (data.id === this.#running?.id) this.#answer(data);
    // It has only now done with a question that was given up, and begins with this one: what that took is not to make this one late.
    else if (this.#running) this.#giveTime();
  }

  /** @param {{ ratings: Float32Array, error?: string }} data */
  #answer({ ratings, error }) {
    const one = this.#running;
    if (!one) return;
    if (error !== undefined) return this.#miss('failed', error);
    if (best(ratings, one.asked.mask) < 0) return this.#miss('failed', 'It rates no open move');
    this.#late = this.#failures = 0;
    this.#free();
    one.take(ratings);
    this.#next();
  }

  /** An answer that failed or did not come in time.
   * @param {Missing} missing @param {string} why */
  #miss(missing, why) {
    const one = this.#running;
    this.#free();
    one?.fail(missing, why);
    if (++this.#late >= TOO_OFTEN) this.#fail(why);
    else this.#next();
  }

  #free() {
    clearInterval(this.#patience);
    this.#running = null;
  }

  /** From now on something has to be heard of it, until it is ready. */
  #listen() {
    clearInterval(this.#silence);
    this.#silence = deadline(STANDSTILL, () => this.#fail('It stands still'));
  }

  /** It is let go for now.
   * @param {string} why */
  #fail(why) {
    console.warn(`The network does not play: ${why}`);
    this.#end('failed', why);
    this.#failures++;
    this.#failedAt = Date.now();
    this.#say('failed', 0);
  }

  /** @param {Missing} missing @param {string} why */
  #end(missing, why) {
    clearInterval(this.#silence);
    this.#worker?.terminate();
    this.#worker = null;
    const all = this.#running ? [this.#running, ...this.#waiting] : this.#waiting;
    this.#free();
    this.#waiting = [];
    for (const one of all) one.fail(missing, why);
  }

  /** @param {NetworkStatus['state']} state @param {number} part @param {number} [size] */
  #say(state, part, size) {
    const { state: before, part: had, size: known } = this.#status;
    if (state === before && Math.floor(part * 100) === Math.floor(had * 100) && size === known) return;
    this.#status = size === undefined ? { state, part } : { state, part, size };
    this.#onStatus(this.#status);
  }
}
