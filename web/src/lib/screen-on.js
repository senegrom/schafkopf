/** Keeps the phone's screen on while somebody tells a game with real cards, or the KI plays on by itself. Between two taps there may be a minute, and a phone that has gone dark asks for more of
 * them than the whole trick.
 * A while after the last one it may go dark all the same. Where the browser cannot do this, or does not want to, nothing happens. */
const LASTS = 5 * 60_000;

export class ScreenOn {
  #device;
  /** What the browser has given for it, or that it was asked. @type {Promise<WakeLockSentinel | null> | null} */
  #lock = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;

  /** @param {Pick<Navigator, 'wakeLock'> | undefined} device */
  constructor(device = globalThis.navigator) {
    this.#device = device;
  }

  /** With every tap, and as the page is seen again: the browser takes back what it has given as soon as nobody sees the page. */
  touch() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.stop(), LASTS);
    if (this.#lock) return;
    const lock = this.#lock = this.#ask(), isOver = () => { if (this.#lock === lock) this.#lock = null; };
    // It hears that one was given back only after another may have been asked for, and that one is not over.
    lock.then(given => { if (given) given.addEventListener('release', isOver, { once: true }); else isOver(); });
  }

  stop() {
    clearTimeout(this.#timer);
    const lock = this.#lock;
    this.#lock = null;
    lock?.then(given => given?.release()).catch(() => {});
  }

  async #ask() {
    try {
      return await this.#device?.wakeLock.request('screen') ?? null;
    } catch {
      return null;
    }
  }
}
