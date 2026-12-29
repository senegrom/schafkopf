/** The networks that this page has, each in a worker of its own: the small one for the opponents in the middle, and the large one for the strong ones, for your
 * tips, and for you as you look back at a deal, which both never come from another. Whoever has tips against opponents that are not strong has both at once, and
 * the table goes first: the large one begins only when the small one is there, or has failed, and neither keeps the other waiting after that. */
import { FILES } from '../../network/files.js';
import { markStart, wasCutOff } from './heavy-start.js';
import { areKept, noteUsed } from './kept-files.js';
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
  /** What the deal that you look back at has to do with the large one: nothing while none is open; it is sought on the device; it is not there, and so only on offer; or
   * it is needed. @type {'closed' | 'sought' | 'offered' | 'needed'} */
  #back = 'closed';
  /** You have asked for it there. So it comes to its end though the deal is closed meanwhile, and the next one finds it on the device. */
  #isAsked = false;
  /** The large one was found on the device, where it stays as long as this page does. */
  #isThere = false;
  /** The notes for the service worker, one after another. */
  #noted = Promise.resolve();

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
    this.#isGivenUp = wasCutOff(parts.storage);
    this.small = new NetworkClient(status => this.#changed(status), parts.create);
    this.large = new NetworkClient(status => { this.#mark(); this.#changed(status); }, parts.create);
  }

  /** Those that are needed for what you have chosen, that of the table first. @returns {NetworkName[]} */
  get #chosen() {
    const { opponent, tips } = this.#parts.settings(), plays = PLAYS[opponent], chosen = new Set(plays ? [plays] : []);
    if (tips !== 'aus') chosen.add('large');
    return [...chosen];
  }

  /** And as you look back at a deal. */
  get #needed() {
    const chosen = this.#chosen;
    return (this.#back === 'needed' || this.#isAsked) && !chosen.includes('large') ? [...chosen, /** @type {const} */ ('large')] : chosen;
  }

  /** How it stands with the network of the chosen opponents. */
  get table() {
    return this.#standing(PLAYS[this.#parts.settings().opponent]);
  }

  /** How it stands with the large one for your tips. */
  get tips() {
    return this.#standing(this.#parts.settings().tips === 'aus' ? null : 'large');
  }

  /** How it stands with the large one for the deal that you look back at. Where it is on offer that has a `size`, and where it comes because you have taken that it is
   * `isAsked`.
   * @returns {NetworkStatus} */
  get review() {
    if (this.#back === 'closed') return OFF;
    if (this.#needed.includes('large')) return this.#isAsked && !this.#chosen.includes('large') ? { ...this.#standing('large'), isAsked: true } : this.#standing('large');
    return this.#back === 'sought' ? { state: 'loading', part: 0 } : { ...OFF, size: FILES.large.bytes };
  }

  /** What the large one costs whoever chooses it, in bytes: nothing once it was found on the device (`weigh`). */
  get costs() {
    return this.#isThere ? 0 : FILES.large.bytes;
  }

  /** Looks whether it is on the device: to be called as somebody opens a sheet that says what it costs. */
  async weigh() {
    if (this.#isThere || !await this.#seek()) return;
    this.#parts.onChange();
  }

  async #seek() {
    return this.#isThere ||= await areKept([FILES.runtime, FILES.large], this.#parts.base);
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
    if (needed.includes('large')) this.#load();
    else this.large.stop();
    this.#note();
    this.#parts.onChange();
  }

  /** You look back at a deal that needs the large one, or have closed it again. For that it comes by itself where it is on the device. Anywhere else it is a download,
   * which is for you to say.
   * @param {boolean} isOpen */
  async lookBack(isOpen) {
    if (isOpen && this.#back !== 'closed') return;
    this.#back = !isOpen ? 'closed' : this.#needed.includes('large') ? 'needed' : 'sought';
    if (!isOpen) this.#letGo();
    this.#parts.onChange();
    if (this.#back !== 'sought') return;
    const isThere = await this.#seek();
    // The deal may be closed by now.
    if (this.#back !== 'sought') return;
    this.#back = isThere ? 'needed' : 'offered';
    if (isThere) this.#load();
    this.#parts.onChange();
  }

  /** You have said so, there; or that it be tried once more. */
  bring() {
    if (this.#back === 'closed') return;
    [this.#back, this.#isAsked, this.#isGivenUp] = ['needed', this.large.status.state !== 'ready', false];
    this.#load();
    this.#parts.onChange();
  }

  /** You have thought better of it: it comes no further, and is on offer again. What has come of it stays on the device. */
  leave() {
    if (!this.#isAsked) return;
    [this.#back, this.#isAsked] = [this.#back === 'closed' ? 'closed' : 'offered', false];
    this.#letGo();
    this.#parts.onChange();
  }

  /** Loads the large one, unless the page was closed over it. */
  #load() {
    if (!this.#isGivenUp) this.#afterSmall(() => this.large.start('large'));
  }

  /** Nobody may need the large one any more. */
  #letGo() {
    if (this.#needed.includes('large')) return;
    this.#then = null;
    this.large.stop();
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
    [this.#then, this.#back, this.#isAsked] = [null, 'closed', false];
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
    if (this.#isAsked && this.large.status.state === 'ready') {
      this.#isAsked = false;
      this.#letGo();
    }
    this.#parts.onChange();
  }

  /** Marks that the large one has come and gets ready. */
  #mark() {
    const { state, part } = this.large.status;
    markStart(this.#parts.storage, state === 'loading' && part === 1 && !this.#parts.isHidden());
  }

  /** A new version of the game brings along what you have chosen here, but not what this phone has no room for. What only a deal needs that you look back at is a
   * download anew then, and yours to say. */
  #note() {
    this.#noted = this.#noted.then(() => {
      const chosen = this.#chosen.filter(name => name !== 'large' || !this.#isGivenUp);
      return noteUsed(chosen, chosen.filter(name => (name === 'large' ? this.large : this.small).status.state === 'ready'), this.#parts.base);
    });
  }
}
