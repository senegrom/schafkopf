/** The network as a player at the table: a worker loads it and answers one question after another. Until it is ready, and wherever it fails, `play` has no
 * move, and the session lets the careful player move in its place. */
import { FILES } from '../../network/files.js';
import { deadline } from './awake.js';

/** @typedef {{ state: 'off' | 'loading' | 'ready' | 'failed', part: number }} NetworkStatus `part` is how much of its files has come. */

/** Who waits for longer than this gets the careful player's move. A phone needs a second or so for a large network. */
const PATIENCE = 5000;
/** So many answers in a row that failed or came too late, and the network is let go for this visit. */
const TOO_OFTEN = 3;
/** Where it did not start it is tried again at the next move after this time: always if its files were not to be had, and otherwise, as on a phone that has
 * too little memory for it just now, until it has failed so many times. */
const AGAIN = 60000, TRIES = 3;
/** On its way it says how much of its files has come. If nothing is heard for so long, it stands still. A download may be silent for a minute
 * (kept-files.js), and to make itself ready a slow phone needs some seconds. */
const STANDSTILL = 90000;

export class NetworkPlayer {
  #create; #onStatus;
  /** @type {Worker | null} */
  #worker = null;
  /** @type {NetworkStatus} */
  #status = { state: 'off', part: 0 };
  /** The question that is being answered. @type {{ id: number, open: Uint8Array, take: (move: number) => void, fail: (error: Error) => void } | null} */
  #asked = null;
  #questions = 0;
  #failures = 0;
  /** How often it did not start, or broke, though its files were there. */
  #tries = 0;
  /** When that was, or its files were not to be had; null if there is nothing to be tried again. @type {number | null} */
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

  /** Loads the network, unless it is there or on its way. */
  start() {
    if (this.#worker) return;
    this.#tries = 0;
    this.#begin();
  }

  #begin() {
    this.#failedAt = null;
    this.#failures = 0;
    this.#say('loading', 0);
    this.#listen();
    try {
      const worker = this.#create();
      this.#worker = worker;
      worker.onmessage = ({ data }) => { if (this.#worker === worker) this.#hear(data); };
      // The worker's own files did not come, or the browser is too old for it.
      worker.onerror = event => { event.preventDefault?.(); if (this.#worker === worker) this.#breakDown(new Error(event.message || 'The worker did not start')); };
      worker.onmessageerror = () => { if (this.#worker === worker) this.#breakDown(new Error('The worker was not understood')); };
      worker.postMessage({ files: FILES, base: document.baseURI, loader: new URL('../../runtime/ort-wasm-simd-threaded.mjs', import.meta.url).href });
    } catch (error) {
      this.#breakDown(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /** Lets the network go, and frees what it holds. */
  stop() {
    this.#end(new Error('The network was let go'));
    this.#failedAt = null;
    this.#say('off', 0);
  }

  /** What it lacked may be there again, as when the connection comes back. */
  retry() {
    if (this.#failedAt !== null) this.#begin();
  }

  /** The network's move for the player whose turn it is, or NaN at once while it has none.
   * @type {import('./types.ts').Player} */
  play = (deal, signal) => {
    if (this.#failedAt !== null && Date.now() - this.#failedAt > AGAIN) this.#begin();
    if (this.#status.state !== 'ready' || !this.#worker) return NaN;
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
      this.#asked = { id, open, fail, take: move => settle(() => resolve(move)) };
      signal.addEventListener('abort', drop, { once: true });
      worker.postMessage({ id, planes, mask }, [planes.buffer, mask.buffer]);
    });
  };

  /** @param {any} data */
  #hear(data) {
    if (data.loading !== undefined) {
      this.#listen();
      this.#say('loading', data.loading);
    } else if (data.ready) {
      clearInterval(this.#silence);
      this.#say('ready', 1);
    } else if (data.failed !== undefined) this.#breakDown(new Error(data.failed), data.isMissing);
    else if (data.id === this.#asked?.id) {
      const { open, take, fail } = this.#asked, error = data.error ?? (open[data.move] ? null : `Move ${data.move} is not open`);
      if (error === null) {
        this.#failures = 0;
        take(data.move);
      } else {
        this.#miss(error);
        fail(new Error(error));
      }
    }
  }

  /** An answer that failed or did not come in time.
   * @param {string} why */
  #miss(why) {
    if (++this.#failures >= TOO_OFTEN) this.#fail(new Error(why));
  }

  /** From now on something has to be heard of it, until it is ready. */
  #listen() {
    clearInterval(this.#silence);
    this.#silence = deadline(STANDSTILL, () => this.#breakDown(new Error('It stands still')));
  }

  /** It did not start, or broke, and may work another time.
   * @param {Error} error */
  #breakDown(error, isMissing = false) {
    if (!isMissing) this.#tries++;
    this.#fail(error);
    if (this.#tries < TRIES) this.#failedAt = Date.now();
  }

  /** @param {Error} error */
  #fail(error) {
    console.warn(`The network does not play: ${error.message}`);
    this.#end(error);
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
