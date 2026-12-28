/** The network as a player at the table: a worker loads it and answers one question after another. Until it is ready, and wherever it fails, `play` has no
 * move, and the session lets the careful player move in its place. */
import { FILES } from '../../network/files.js';
import { deadline } from './awake.js';

/** @typedef {{ state: 'off' | 'loading' | 'ready' | 'failed', part: number }} NetworkStatus `part` is how much of its files has come.
 * @typedef {'network' | 'large'} Name which network, as network/files.js calls the small one and the large one.
 * @typedef {{ move: number, order: number[], hands?: Float32Array }} Said its move, all open ones in the order in which it likes them, and who it thinks holds
 * each card, if it learned to say so. */

/** Who waits for longer than this gets the careful player's move. A phone needs a second or so for a large network. */
const PATIENCE = 5000;
/** So many answers in a row that failed or came too late, and the network is let go. */
const TOO_OFTEN = 3;
/** Whatever it was that failed, files that were not to be had, a phone with too little memory just now or with too much to do, may be over later. So it is
 * tried again at the next move after this time, and after twice as long each time that it fails once more, up to the longest. */
const AGAIN = 60000, LONGEST = 30 * AGAIN;
/** On its way it says how much of its files has come. If nothing is heard for so long, it stands still. A download may be silent for a minute
 * (kept-files.js), and to make itself ready a slow phone needs some seconds. */
const STANDSTILL = 90000;

export class NetworkPlayer {
  #create; #onStatus;
  /** @type {Worker | null} */
  #worker = null;
  /** @type {Name} */
  #name = 'network';
  /** @type {NetworkStatus} */
  #status = { state: 'off', part: 0 };
  /** The question that is being answered. @type {{ id: number, open: Uint8Array, take: (said: Said) => void, fail: (error: Error) => void } | null} */
  #asked = null;
  #questions = 0;
  /** How many of its answers in a row failed or came too late. One that was let go for them has a single chance when it is tried again. */
  #late = 0;
  /** How often in a row it has failed as a whole, and when it did last; null while it is there, on its way or not wanted. */
  #failures = 0;
  /** @type {number | null} */
  #failedAt = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  #silence;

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
    this.#end(new Error('Another network was chosen'));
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
      worker.onerror = event => { event.preventDefault?.(); if (this.#worker === worker) this.#fail(new Error(event.message || 'The worker did not start')); };
      worker.onmessageerror = () => { if (this.#worker === worker) this.#fail(new Error('The worker was not understood')); };
      const loader = new URL('../../runtime/ort-wasm-simd-threaded.mjs', import.meta.url).href;
      worker.postMessage({ files: FILES, name: this.#name, base: document.baseURI, loader, isAlone: !globalThis.navigator?.serviceWorker });
    } catch (error) {
      this.#fail(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /** Lets the network go, and frees what it holds. */
  stop() {
    this.#end(new Error('The network was let go'));
    this.#failedAt = null;
    this.#say('off', 0);
  }

  /** What it lacked may be there again, as when the connection or the player comes back. */
  retry() {
    if (this.#failedAt === null) return;
    this.#failures = 0;
    this.#begin();
  }

  /** What the network says for the player whose turn it is, or null at once while it has nothing to say.
   * @param {Pick<import('./types.ts').Deal, 'question'>} deal @param {AbortSignal} signal @returns {Promise<Said> | null} */
  says = (deal, signal) => {
    if (this.#failedAt !== null && Date.now() - this.#failedAt > Math.min(AGAIN * 2 ** (this.#failures - 1), LONGEST)) this.#begin();
    if (this.#status.state !== 'ready' || !this.#worker) return null;
    const { planes, mask } = deal.question(), open = mask.slice(), id = ++this.#questions, worker = this.#worker;
    return new Promise((resolve, reject) => {
      const settle = (/** @type {() => void} */ then) => {
        clearInterval(timer);
        signal.removeEventListener('abort', drop);
        this.#asked = null;
        then();
      };
      const fail = (/** @type {Error} */ error) => settle(() => reject(error));
      const drop = () => fail(new Error('The deal has changed'));
      const timer = deadline(PATIENCE, () => { this.#miss('It answers too late'); fail(new Error('It answers too late')); });
      this.#asked = { id, open, fail, take: said => settle(() => resolve(said)) };
      signal.addEventListener('abort', drop, { once: true });
      worker.postMessage({ id, planes, mask }, [planes.buffer, mask.buffer]);
    });
  };

  /** Its move alone, or NaN at once while it has none.
   * @param {Pick<import('./types.ts').Deal, 'question'>} deal @param {AbortSignal} signal @returns {number | Promise<number>} */
  play = (deal, signal) => this.says(deal, signal)?.then(({ move }) => move) ?? NaN;

  /** @param {any} data */
  #hear(data) {
    if (data.loading !== undefined) {
      this.#listen();
      this.#say('loading', data.loading);
    } else if (data.ready) {
      clearInterval(this.#silence);
      this.#say('ready', 1);
    } else if (data.failed !== undefined) this.#fail(new Error(data.failed));
    else if (data.id === this.#asked?.id) {
      const { open, take, fail } = this.#asked, error = data.error ?? (open[data.move] ? null : `Move ${data.move} is not open`);
      if (error === null) {
        this.#late = this.#failures = 0;
        take(data);
      } else {
        this.#miss(error);
        fail(new Error(error));
      }
    }
  }

  /** An answer that failed or did not come in time.
   * @param {string} why */
  #miss(why) {
    if (++this.#late >= TOO_OFTEN) this.#fail(new Error(why));
  }

  /** From now on something has to be heard of it, until it is ready. */
  #listen() {
    clearInterval(this.#silence);
    this.#silence = deadline(STANDSTILL, () => this.#fail(new Error('It stands still')));
  }

  /** It is let go for now.
   * @param {Error} error */
  #fail(error) {
    console.warn(`The network does not play: ${error.message}`);
    this.#end(error);
    this.#failures++;
    this.#failedAt = Date.now();
    this.#say('failed', 0);
  }

  /** @param {Error} error */
  #end(error) {
    clearInterval(this.#silence);
    this.#worker?.terminate();
    this.#worker = null;
    this.#asked?.fail(error);
  }

  /** @param {NetworkStatus['state']} state @param {number} part */
  #say(state, part) {
    if (state === this.#status.state && Math.floor(part * 100) === Math.floor(this.#status.part * 100)) return;
    this.#status = { state, part };
    this.#onStatus(this.#status);
  }
}
