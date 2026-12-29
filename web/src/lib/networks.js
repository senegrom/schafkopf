/** The networks that this page has, each in a worker of its own: the small one for the opponents in the middle, and the large one for the strong ones and for
 * your tips, which never come from another. Whoever has tips against opponents that are not strong has both at once, and the table goes first: the large one
 * begins only when the small one is there, or has failed, and neither keeps the other waiting after that. */
import { markStart, wasCutOff } from './heavy-start.js';
import { noteUsed } from './kept-files.js';
import { NetworkClient } from './network-client.js';

/** @typedef {import('./types.ts').NetworkStatus} NetworkStatus
 * @typedef {import('./types.ts').NetworkName} NetworkName
 * `storage` holds the mark of heavy-start.js, `base` is the folder of the page, and `onChange` is told of every change in how it stands.
 * @typedef {{ storage: Storage | null, base: string, settings: () => Pick<import('./types.ts').Settings, 'opponent' | 'tips'>, isHidden: () => boolean,
 *   onChange: () => void, create?: () => Worker }} Parts */

/** Whose moves which network makes. The engine's own player needs none. @type {Record<import('./types.ts').Settings['opponent'], NetworkName | null>} */
const PLAYS = { gross: 'large', klein: 'network', einfach: null };
/** @type {NetworkStatus} */
const OFF = { state: 'off', part: 0 };

export class Networks {
  small; large;
  #parts;
  /** The browser has closed the page over the large one, so that it is only loaded again as you choose it, or if that turns out to be not so: heavy-start.js. */
  #isGivenUp;
  /** How the large one goes on once the small one is there or has failed. @type {(() => void) | null} */
  #then = null;
  /** The notes for the service worker, one after another. */
  #noted = Promise.resolve();

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
    this.#isGivenUp = wasCutOff(parts.storage);
    this.small = new NetworkClient(status => this.#changed(status), parts.create);
    this.large = new NetworkClient(status => { this.#mark(); this.#changed(status); }, parts.create);
  }

  /** Those that are needed, that of the table first. @returns {NetworkName[]} */
  get #needed() {
    const { opponent, tips } = this.#parts.settings(), plays = PLAYS[opponent], needed = new Set(plays ? [plays] : []);
    if (tips !== 'aus') needed.add('large');
    return [...needed];
  }

  /** How it stands with the network of the chosen opponents. */
  get table() {
    return this.#standing(PLAYS[this.#parts.settings().opponent]);
  }

  /** How it stands with the large one for your tips. */
  get tips() {
    return this.#standing(this.#parts.settings().tips === 'aus' ? null : 'large');
  }

  /** @param {NetworkName | null} name @returns {NetworkStatus} */
  #standing(name) {
    if (name !== 'large') return name ? this.small.status : OFF;
    if (this.#isGivenUp) return { state: 'failed', part: 0, isGivenUp: true };
    return this.#then ? { state: 'loading', part: 0 } : this.large.status;
  }

  /** Loads what the settings need, and lets go of the rest: to be called at the start and after every choice. `isChosen`: you have just chosen something that
   * needs the large one, and so it is tried again even if the page was closed over it. */
  serve(isChosen = false) {
    const needed = this.#needed;
    if (isChosen || !wasCutOff(this.#parts.storage)) this.#isGivenUp = false;
    this.#then = null;
    if (needed.includes('network')) this.small.start('network');
    else this.small.stop();
    if (!needed.includes('large')) this.large.stop();
    else if (!this.#isGivenUp) this.#afterSmall(() => this.large.start('large'));
    this.#note();
    this.#parts.onChange();
  }

  /** What they lacked may be there again, as when the connection or the player comes back. */
  retry() {
    this.small.retry();
    if (!this.#then) this.#afterSmall(() => this.large.retry());
    // That the large one waits now neither of them says.
    this.#parts.onChange();
  }

  /** Another window has written something. If the mark is gone that was there as this one opened, it was that of a page which was only getting ready, and nobody
   * has closed it. */
  changed() {
    if (this.#isGivenUp && !wasCutOff(this.#parts.storage)) this.serve();
  }

  /** Lets both go. */
  stop() {
    this.#then = null;
    this.small.stop();
    this.large.stop();
  }

  /** To be called as the page is hidden or seen again: a page that nobody sees may be closed at any time, and not for want of memory alone. */
  seen() {
    if (this.large.status.state === 'loading') this.#mark();
  }

  /** The large one waits for the small one that is on its way, unless it is there or on its way itself. @param {() => void} goOn */
  #afterSmall(goOn) {
    const isWaiting = this.small.status.state === 'loading' && !['loading', 'ready'].includes(this.large.status.state);
    if (isWaiting) this.#then = goOn; else goOn();
  }

  /** One of them stands otherwise. @param {NetworkStatus} status */
  #changed({ state }) {
    const goOn = this.small.status.state === 'loading' ? null : this.#then;
    if (goOn) this.#then = null;
    goOn?.();
    if (state === 'ready') this.#note();
    this.#parts.onChange();
  }

  /** Marks that the large one has come and gets ready. */
  #mark() {
    const { state, part } = this.large.status;
    markStart(this.#parts.storage, state === 'loading' && part === 1 && !this.#parts.isHidden());
  }

  /** A new version of the game brings along what is used here, but not what this phone has no room for. */
  #note() {
    this.#noted = this.#noted.then(() => {
      const needed = this.#needed.filter(name => name !== 'large' || !this.#isGivenUp);
      return noteUsed(needed, needed.filter(name => (name === 'large' ? this.large : this.small).status.state === 'ready'), this.#parts.base);
    });
  }
}
