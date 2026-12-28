/** The phone's own way back closes what fills the window, and not the game: as long as that is open the history has one entry more. Whoever leaves it by a button
 * takes the entry away again, or the next press on the way back would do nothing. */

/** How our entry is told from the one below it, in its state. */
const MARK = 'fills';

export class WayBack {
  #window;
  #onBack;
  #isOpen = false;

  /** `onBack` hears that somebody has gone back over what is open. @param {() => void} onBack @param {Pick<Window, 'history' | 'addEventListener' | 'removeEventListener'>} view */
  constructor(onBack, view = window) {
    this.#window = view;
    this.#onBack = onBack;
    view.addEventListener('popstate', this.#came);
    this.#came();
  }

  open() {
    if (this.#isOpen) return;
    this.#isOpen = true;
    this.#window.history.pushState({ [MARK]: true }, '');
  }

  close() {
    if (!this.#isOpen) return;
    this.#isOpen = false;
    if (this.#isOurs) this.#window.history.back();
  }

  dispose() {
    this.#window.removeEventListener('popstate', this.#came);
  }

  get #isOurs() {
    return Boolean(this.#window.history.state?.[MARK]);
  }

  /** Another entry of the history has come up. Our own with nothing open is one that was left over, as where the page was loaded again meanwhile, or somebody went
   * forward to it: there is nothing to be seen there. */
  #came = () => {
    if (this.#isOurs) {
      if (!this.#isOpen) this.#window.history.back();
    } else if (this.#isOpen) {
      this.#isOpen = false;
      this.#onBack();
    }
  };
}
