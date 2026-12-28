/** An evening with real cards: the game that was just played, told tap by tap, and what everybody has by now. What a game costs, what of it cannot have been and what is
 * still to be told says the engine (`price` in types.ts), so here is only what a tap changes, and what is kept.
 *
 * The totals and the last bills lie in the browser's storage, beside the evening of the game and apart from it. More than one window may have them open: each change is
 * made to what lies there at that moment and written in the same step, so that no window takes away what another one has written. What cannot be written stays
 * here, and is made again as soon as it can. */

/** @typedef {import('./types.ts').Told} Told
 * @typedef {import('./types.ts').Real} Real
 * @typedef {import('./types.ts').Written} Written
 * @typedef {Omit<import('./types.ts').Evening, 'format'>} Kept
 * @typedef {(kept: Kept) => Kept} Change
 * @typedef {ConstructorParameters<typeof import('./types.ts').RealEvening>[0]} Parts */

export const REAL_KEY = 'schafkopf.real.v1';
const FORMAT = 1;
/** So many bills are kept, and can be taken back. */
const BILLS = 10;
/** How long news stand, in milliseconds. */
const STANDS = 2000;
/** With so many Augen a game is won, and so many there are. */
const WINS = 61, ALL = 120;

/** @type {Told} */
export const UNTOLD = { declarer: null, kind: null, partner: null, points: null, runs: 0, tout: false, schwarz: false, all: null, kontra: false, re: false };
/** @type {Kept} */
const NOTHING = { totals: [0, 0, 0, 0], bills: [] };

export class RealEvening {
  /** What is on the sheet (types.ts). @type {Real} */
  state;

  #parts;
  /** What this window last found in the storage, or wrote there. */
  #kept = NOTHING;
  /** What it has changed since. @type {Change[]} */
  #changes = [];
  /** The last bill, as it is kept. @type {Written | null} */
  #last = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
    this.state = this.#picture({ told: UNTOLD, news: null, asks: false, ...this.#look() });
  }

  /** @template {keyof Told} Part @param {Part} part @param {Told[Part]} value */
  tell(part, value) {
    /** @type {Told} */
    let told = { ...this.state.told, [part]: value };
    let { cannot } = this.#parts.price(told);
    while (cannot) {
      if (cannot === part) return this.#show({ news: { what: 'cannot', part } });
      told = { ...told, [cannot]: UNTOLD[cannot] };
      ({ cannot } = this.#parts.price(told));
    }
    // Whoever says Schwarz before the Augen has mostly won.
    if (part === 'schwarz' && value && told.points === null) told = { ...told, points: ALL };
    this.#show({ told });
  }

  /** @param {'points' | 'runs'} part @param {boolean} up */
  step(part, up) {
    const { told, priced } = this.state, next = beside(told, part, up, priced.laufende);
    if (next !== null) this.tell(part, next);
    else if (part === 'runs' && told.kind === null) this.#show({ news: { what: 'lacks', part: 'kind' } });
  }

  write() {
    const { told, priced: { lacks, price } } = this.state;
    if (lacks) this.#show({ news: { what: 'lacks', part: lacks } });
    if (!price) return;
    const bill = { told, paid: price.paid };
    this.#changes.push(({ totals, bills }) => ({ totals: totals.map((total, place) => total + bill.paid[place]), bills: [...bills, bill].slice(-BILLS) }));
    this.#show({ told: UNTOLD, news: { what: 'written' }, ...this.#look() });
  }

  back() {
    const bill = this.#last;
    if (!bill) return this.#show({ news: { what: 'nothing' } });
    this.#changes.push(kept => without(kept, bill));
    this.#show({ told: this.state.last?.told ?? UNTOLD, ...this.#look() });
  }

  /** @param {boolean} on */
  ask(on) {
    this.#show({ asks: on });
  }

  restart() {
    this.#changes = [() => NOTHING];
    this.#show({ told: UNTOLD, ...this.#look() });
  }

  /** @param {Pick<StorageEvent, 'key'>} event */
  changed({ key }) {
    const { news, asks } = this.state;
    if (key === REAL_KEY || key === null) this.#show({ news, asks, ...this.#look() });
  }

  dispose() {
    clearTimeout(this.#timer);
  }

  /** Another picture. With it goes what was only said for a moment, and a question that nobody has answered.
   * @param {Partial<Real>} change */
  #show({ news = null, asks = false, ...change }) {
    clearTimeout(this.#timer);
    if (news) this.#timer = setTimeout(() => this.#show({}), STANDS);
    this.state = this.#picture({ ...this.state, ...change, news, asks });
    this.#parts.onChange(this.state);
  }

  /** @param {Omit<Real, 'priced' | 'open'>} rest @returns {Real} */
  #picture(rest) {
    const { told } = rest, priced = this.#parts.price(told);
    const can = (/** @type {keyof Told} */ part, /** @type {number | boolean | null} */ value = true) => value !== null && this.#parts.price({ ...told, [part]: value }).cannot !== part;
    /** @returns {[boolean, boolean]} */
    const either = (/** @type {'points' | 'runs'} */ part) => [can(part, beside(told, part, false, priced.laufende)), can(part, beside(told, part, true, priced.laufende))];
    return { ...rest, priced, open: { tout: can('tout'), schwarz: can('schwarz'), kontra: can('kontra'), re: can('re'), points: either('points'), runs: either('runs') } };
  }

  /** What everybody has by now. It is read anew each time, and what has changed here is written in the same step, so that no other window comes in between.
   * @returns {Pick<Real, 'totals' | 'last' | 'saved'>} */
  #look() {
    const { storage } = this.#parts;
    let saved = storage !== null;
    try {
      const record = parsed(storage?.getItem(REAL_KEY) ?? null);
      this.#kept = sound(record);
      // What a newer version has written is left alone.
      saved &&= !(record?.format > FORMAT);
    } catch {
      saved = false;
    }
    const changes = this.#changes, kept = changes.reduce((kept, change) => change(kept), this.#kept);
    if (saved && changes.length) {
      // As soon as it is written it may come back as another window's, and is not to be made twice.
      this.#changes = [];
      try {
        storage?.setItem(REAL_KEY, JSON.stringify({ format: FORMAT, ...kept }));
        this.#kept = kept;
      } catch {
        this.#changes = changes;
        saved = false;
      }
    }
    this.#last = kept.bills.at(-1) ?? null;
    return { totals: kept.totals, last: this.#last && { ...this.#last, told: this.#game(this.#last.told) }, saved };
  }

  /** The game of a bill that is kept, if the engine finds one in it.
   * @param {Told} told */
  #game(told) {
    try {
      return this.#parts.price(told).price && told;
    } catch {
      return null;
    }
  }
}

/** The next number above or below the one that is told, or null if there is none. The first tap says that the game was won, or lost; with Schwarz there are all of the
 * Augen or none; and of the Laufende none, or as many as count. What is too high the engine refuses.
 * @param {Told} told @param {'points' | 'runs'} part @param {boolean} up @param {[number, number] | null} laufende */
function beside({ points, runs, schwarz }, part, up, laufende) {
  if (part === 'runs') {
    if (!laufende || !up && !runs) return null;
    return up ? Math.max(laufende[0], runs + 1) : runs > laufende[0] ? runs - 1 : 0;
  }
  const next = (schwarz ? [0, ALL] : points === null ? [WINS - 1, WINS] : [points - 1, points + 1])[up ? 1 : 0];
  return next < 0 || next === points ? null : next;
}

/** @param {string | null} text */
function parsed(text) {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

/** What can be read of a record. Its games are the engine's to judge.
 * @param {any} record @returns {Kept} */
function sound(record) {
  const isFour = (/** @type {any} */ numbers) => Array.isArray(numbers) && numbers.length === 4 && numbers.every(Number.isSafeInteger);
  if (record?.format !== FORMAT || !isFour(record.totals)) return NOTHING;
  return { totals: record.totals, bills: Array.isArray(record.bills) ? record.bills.filter((/** @type {any} */ bill) => isFour(bill?.paid)).slice(-BILLS) : [] };
}

/** Without this bill, unless another window has taken it back already.
 * @param {Kept} kept @param {Written} bill @returns {Kept} */
function without({ totals, bills }, bill) {
  const text = JSON.stringify(bill), at = bills.findLastIndex(other => JSON.stringify(other) === text);
  return at < 0 ? { totals, bills } : { totals: totals.map((total, place) => total - bill.paid[place]), bills: bills.filter((_, index) => index !== at) };
}
