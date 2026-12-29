/** What has become certain while you keep count (`newsOf` in counting.js), told in the line one thing after another, each for a moment. Whose trick it is goes first: while a full
 * trick lies there the news waits. Once it is your turn only the newest is told, so that the line soon says that; everything stands at the names and in the fields all the same. */

/** @typedef {import('./types.ts').News} News */

/** So long one of them stands there, in milliseconds. One that had to go before it could be read comes once more. */
const STANDS = 2000, READ = 1000;
/** So many wait at most. */
const MOST = 3;

export class Teller {
  #onChange;
  /** @type {News[]} */
  #waiting = [];
  /** What stands there. @type {News | null} */
  #now = null;
  #since = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;

  /** @param {(news: News | null) => void} onChange */
  constructor(onChange) {
    this.#onChange = onChange;
  }

  /** With every picture. `added` is what has become certain with the move that led to it, the most important first.
   * @param {News[]} added @param {{ isFull: boolean, isYours: boolean }} stands whether a full trick lies there, and whether you have to play */
  look(added, { isFull, isYours }) {
    if (isFull) {
      if (this.#now && performance.now() - this.#since < READ) this.#waiting.unshift(this.#now);
      this.#waiting = [...this.#waiting, ...added].slice(-MOST);
      return this.#tell(null);
    }
    if (isYours && added.length) return this.#only(added[0]);
    this.#waiting = [...this.#waiting, ...added].slice(-MOST);
    if (isYours) this.#waiting = this.#now ? [] : this.#waiting.slice(-1);
    if (!this.#now) this.#next();
  }

  /** Nothing more of it, as the line has something else to say. */
  drop() {
    this.#waiting = [];
    this.#tell(null);
  }

  /** @param {News} news */
  #only(news) {
    this.#waiting = [];
    this.#tell(news);
  }

  #next() {
    this.#tell(this.#waiting.shift() ?? null);
  }

  /** @param {News | null} news */
  #tell(news) {
    clearTimeout(this.#timer);
    if (news) {
      this.#since = performance.now();
      this.#timer = setTimeout(() => this.#next(), STANDS);
    }
    if (news === this.#now) return;
    this.#now = news;
    this.#onChange(news);
  }
}
