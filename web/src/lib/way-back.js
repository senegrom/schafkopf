/** The phone's own way back closes what fills the window, and not the game: as long as something is open the history has one entry more for it, and another one for what is
 * opened over that. Whoever leaves it by a button takes its entry away again, or the next press on the way back would do nothing. */

/** How our entries are told from the one below them, in their state: by how much is open there. */
const MARK = 'fills';

export class WayBack {
  #window;
  /** What closes each that is open, the uppermost last. @type {(() => void)[]} */
  #open = [];

  /** @param {Pick<Window, 'history' | 'addEventListener' | 'removeEventListener'>} view */
  constructor(view = window) {
    this.#window = view;
    view.addEventListener('popstate', this.#came);
    this.#came();
  }

  /** Something fills the window. @param {() => void} onBack is called as somebody has gone back over it */
  open(onBack) {
    this.#open.push(onBack);
    this.#window.history.pushState({ [MARK]: this.#open.length }, '');
  }

  /** The uppermost was left by a button, or at once all but the lowest so many that stay open. */
  close(stay = this.#open.length - 1) {
    const left = Math.max(0, Math.min(stay, this.#open.length));
    this.#open.length = left;
    if (this.#depth > left) this.#window.history.go(left - this.#depth);
  }

  dispose() {
    this.#window.removeEventListener('popstate', this.#came);
  }

  /** How much was open at the entry of the history that is up now. */
  get #depth() {
    return Number(this.#window.history.state?.[MARK] ?? 0);
  }

  /** Another entry of the history has come up. One of ours with less open is one that was left over, as where the page was loaded again meanwhile, or somebody went
   * forward to it: there is nothing to be seen there. */
  #came = () => {
    if (this.#depth > this.#open.length) this.#window.history.go(this.#open.length - this.#depth);
    else while (this.#open.length > this.#depth) this.#open.pop()?.();
  };
}
