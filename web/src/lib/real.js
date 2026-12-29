/** An evening with real cards: the game that was just played, told tap by tap, and what everybody has by now. What a game costs, what of it cannot have been and what is
 * still to be told says the engine (`price` in types.ts), so here is only what a tap changes, and what is kept.
 *
 * The totals and the last bills lie in the browser's storage, beside the evening of the game and apart from it. More than one window may have them open: each change is
 * made to what lies there at that moment and written in the same step, so that no window takes away what another one has written. What cannot be written stays
 * here, and is made again as soon as it can.
 *
 * A deal of the real table that has ended early (real-table.js) is told on the same sheet, with all that is known of it there already, and what is told beside that is
 * kept too. What was being told by hand waits meanwhile. The bill of such a deal has the deal's name, by which it is found again: written once more, it takes the
 * place of the one before. */

import { giveWay } from './deals.js';

/** @typedef {import('./types.ts').Told} Told
 * @typedef {import('./types.ts').Ledger} Ledger
 * @typedef {import('./types.ts').Written} Written
 * @typedef {Omit<import('./types.ts').Evening, 'format'>} Kept
 * @typedef {(kept: Kept) => Kept} Change
 * @typedef {ConstructorParameters<typeof import('./types.ts').RealEvening>[0]} Parts
 * What was said of the Augen: how many there were; or only that whoever played has won (true) or lost (false), which is all that a first tap on either side says; or nothing.
 * @typedef {number | boolean | null} Said
 * One that lies on the sheet again after its bill was taken back is still the game of the same deal.
 * @typedef {{ told: Told, said: Said, deal?: string }} Game */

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
/** @type {Game} */
const NO_GAME = { told: UNTOLD, said: null };
/** @type {Kept} */
const NOTHING = { totals: [0, 0, 0, 0], bills: [] };

/** A game that was played to its end, as somebody would tell it here. What counts by itself in a Sie nobody has to tell.
 * @param {import('./types.ts').Bill} bill @param {import('./types.ts').Game} game @returns {Told} */
export function toldOf({ side, points, tricks, parts }, { kind, tout }) {
  const [declarer, partner] = side, isCounted = !tout && kind !== 'sie', part = (/** @type {import('./types.ts').Part} */ what) => parts.find(part => part.what === what);
  return { ...UNTOLD, declarer, kind, partner: partner ?? null, points: isCounted ? points[0] : null, runs: kind === 'sie' ? 0 : part('laufende')?.count ?? 0, tout, schwarz: isCounted && tricks.includes(0), all: tout ? tricks[0] === 8 : null,
    kontra: Boolean(part('kontra')), re: Boolean(part('re')) };
}

export class RealEvening {
  /** What is on the sheet (types.ts). @type {Ledger} */
  state;

  #parts;
  #game = NO_GAME;
  /** The deal at the real table that the sheet is about, null for a game that is told by hand; and such a one while it waits. @type {Ledger['early']} */
  #early = null;
  #byHand = NO_GAME;
  /** The game as it was before the number that is being typed. @type {Game | null} */
  #before = null;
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
    this.state = this.#picture({ news: null, asks: false, ...this.#look() });
  }

  /** @template {keyof Told} Part @param {Part} part @param {Told[Part]} value */
  tell(part, value) {
    this.#tell(this.#game, part, value);
  }

  /** On its way to 120 the field says 1 and 12, and what does not go with these is not gone for good: each digit is told to the game as it was before the first one.
   * @param {number | null} points @param {boolean} goesOn */
  type(points, goesOn) {
    const before = goesOn && this.#before || this.#game;
    if (this.#tell(before, 'points', points)) this.#before = before;
  }

  /** @param {'points' | 'runs'} part @param {boolean} up */
  step(part, up) {
    const next = beside(this.#game, part, up, this.state.priced.laufende);
    if (next !== null) this.#tell(this.#game, part, next);
    else if (part === 'runs' && this.#game.told.kind === null) this.#show({ news: { what: 'lacks', part: 'kind' } });
  }

  /** Gives back whether the game is written down now. */
  write() {
    this.#lookAgain();
    const { told, priced: { lacks, price }, asks } = this.state, early = this.#early, last = this.#last, deal = early?.deal ?? this.#game.deal;
    if (lacks) this.#show({ news: { what: 'lacks', part: lacks } });
    if (!price) return false;
    // Somebody may have told by hand what the real table has as well.
    if (asks !== 'twice' && last && Boolean(last.deal) !== Boolean(deal) && isSame(last.told, told)) {
      this.#show({ asks: 'twice' });
      return false;
    }
    this.#add({ told, paid: price.paid, deal });
    if (deal) this.#parts.onBill?.(deal, told, price.paid);
    if (early) this.#lookAgain();
    else this.#lay(NO_GAME, { news: { what: 'written' }, ...this.#look() });
    return true;
  }

  /** A game that was entered card by card (real-table.js). Whatever is being told here stays on the sheet.
   * @param {Told} told @param {string} deal */
  add(told, deal) {
    const { price } = this.#parts.price(told);
    if (price) this.#add({ told, paid: price.paid, deal });
    this.#lookAgain();
  }

  /** Takes the bill of such a deal back, whatever it says by now; or without a name for the deal the last one that says the same.
   * @param {Told | null} told @param {string} [deal] */
  drop(told, deal) {
    this.#lookAgain();
    const paid = told && this.#parts.price(told).price?.paid, bill = this.#all.bills.findLast(other => (deal ? other.deal === deal : isSame(other, { told, paid })));
    if (!bill) return false;
    // What was put right by hand after such a deal was written is what its sheet says from then on.
    this.#changes.push(kept => {
      const left = without(kept, bill), { early } = left;
      return deal && early?.known?.deal === deal ? { ...left, early: { ...early, told: bill.told } } : left;
    });
    this.#lookAgain();
    return true;
  }

  /** Lays a deal that has ended early on the sheet, as far as it was told here before if it still stands as it did then; or with null again what is told by hand.
   * @param {Ledger['early']} early */
  lay(early) {
    if (isSame(this.#early, early)) return;
    if (!this.#early) this.#byHand = this.#game;
    this.#early = early;
    const looked = this.#look(), kept = this.#all.early, told = early && kept && isSame(kept.known, early) ? this.#read(kept.told, false) : null;
    this.#lay(early ? { told: told ?? early.told, said: told && saidOf(told.points) } : this.#byHand, looked);
  }

  back() {
    if (this.state.begun) return this.#empty();
    const bill = this.#last, told = this.state.last?.told;
    if (!bill) return this.#show({ news: { what: 'nothing' } });
    this.#changes.push(kept => without(kept, bill));
    this.#lay(told ? { told, said: saidOf(told.points), deal: bill.deal } : NO_GAME, { news: { what: 'back' }, ...this.#look() });
  }

  /** @param {boolean} on */
  ask(on) {
    const { begun, last, totals } = this.state;
    // Before the first game is written there is no more to lose than what is told of it.
    if (on && begun && !last && totals.every(total => total === 0)) this.#empty();
    else this.#show({ asks: on });
  }

  restart() {
    this.#changes = [() => NOTHING];
    this.#lay(NO_GAME, this.#look());
  }

  /** @param {Pick<StorageEvent, 'key'>} event */
  changed({ key }) {
    if (key === REAL_KEY || key === null) this.#lookAgain();
  }

  dispose() {
    clearTimeout(this.#timer);
  }

  /** The bill of a deal that has one already takes its place, and is no more to be written from the sheet.
   * @param {Written} bill */
  #add({ deal, ...bill }) {
    const written = deal ? { ...bill, deal } : bill, isIt = (/** @type {Game} */ game) => deal !== undefined && game.deal === deal;
    this.#changes.push(kept => {
      const before = kept.bills.find(other => deal !== undefined && other.deal === deal), { totals, bills } = before ? without(kept, before) : kept;
      return { ...kept, totals: totals.map((total, place) => total + bill.paid[place]), bills: [...bills, written].slice(-BILLS) };
    });
    if (isIt(this.#byHand)) this.#byHand = NO_GAME;
    if (isIt(this.#game)) this.#game = NO_GAME;
  }

  /** What was found in the storage last, with what has changed here since. */
  get #all() {
    return this.#changes.reduce((kept, change) => change(kept), this.#kept);
  }

  /** What everybody has may be something else by now, and the game on the sheet stays as it is. */
  #lookAgain() {
    const { news, asks } = this.state;
    this.#show({ news, asks, ...this.#look() });
  }

  /** Tells one part of this game, or says why it cannot be, and gives back which of the two.
   * @param {Game} before @param {keyof Told} part @param {Told[keyof Told]} value */
  #tell(before, part, value) {
    const game = this.#with(before, part, value);
    this.#lay(game ?? before, { news: game ? null : { what: 'cannot', part } });
    return game !== null;
  }

  /** The game with this told as well, of the Augen perhaps only who has won. What does not go with it any more is asked anew. Null if it is this that cannot be.
   * @param {Game} game @param {keyof Told} part @param {Told[keyof Told]} value @returns {Game | null} */
  #with(game, part, value) {
    const { told: before } = game;
    let { said } = game;
    /** @type {Told} */
    let told = { ...before, [part]: value };
    if (part === 'points') {
      said = /** @type {Said} */ (value);
      told.points = typeof said === 'boolean' ? augenOf(said, told.schwarz) : said;
    }
    // Two play together in a Rufspiel alone.
    if (part === 'partner' && value !== null) told.kind ??= 'ruf';
    for (;;) {
      // Augen that nobody has counted come and go with the Schwarz.
      if (told.schwarz !== before.schwarz) told = { ...told, points: augenOf(said, told.schwarz) };
      const { cannot } = this.#parts.price(told);
      if (!cannot) return { ...game, told, said };
      if (cannot === part) return null;
      told = { ...told, [cannot]: UNTOLD[cannot] };
    }
  }

  /** Takes off the sheet what is told of a game and not written, but for what the real table knows. */
  #empty() {
    this.#lay(this.#early ? { told: this.#early.told, said: null } : NO_GAME, { news: { what: 'cleared' } });
  }

  /** Another game on the sheet, or the same one told further.
   * @param {Game} game @param {Partial<Ledger>} change */
  #lay(game, change) {
    this.#game = game;
    this.#before = null;
    const known = this.#early;
    if (known) this.#changes.push(kept => ({ ...kept, early: { known, told: game.told } }));
    this.#show({ ...change, ...known ? this.#look() : {} });
  }

  /** Another picture. With it goes what was only said for a moment, and a question that nobody has answered.
   * @param {Partial<Ledger>} change */
  #show({ news = null, asks = false, ...change }) {
    clearTimeout(this.#timer);
    if (news) this.#timer = setTimeout(() => this.#show({}), STANDS);
    this.state = this.#picture({ ...this.state, ...change, news, asks });
    this.#parts.onChange(this.state);
  }

  /** @param {Omit<Ledger, 'told' | 'begun' | 'priced' | 'open' | 'early'>} rest @returns {Ledger} */
  #picture(rest) {
    const game = this.#game, early = this.#early, { told } = game, from = early?.told ?? UNTOLD, priced = this.#parts.price(told), parts = /** @type {(keyof Told)[]} */ (Object.keys(UNTOLD));
    const can = (/** @type {keyof Told} */ part, /** @type {Told[keyof Told]} */ value = true) => value !== null && this.#with(game, part, value) !== null;
    /** @returns {[boolean, boolean]} */
    const either = (/** @type {'points' | 'runs'} */ part) => [can(part, beside(game, part, false, priced.laufende)), can(part, beside(game, part, true, priced.laufende))];
    return { ...rest, early, told, begun: parts.some(part => told[part] !== from[part]), priced,
      open: { tout: can('tout'), schwarz: can('schwarz'), kontra: can('kontra'), re: can('re'), points: either('points'), runs: either('runs') } };
  }

  /** What everybody has by now. It is read anew each time, and what has changed here is written in the same step, so that no other window comes in between.
   * @returns {Pick<Ledger, 'totals' | 'last' | 'saved' | 'newer'>} */
  #look() {
    const { storage } = this.#parts;
    let saved = storage !== null, newer = false;
    try {
      const record = parsed(storage?.getItem(REAL_KEY) ?? null);
      this.#kept = sound(record);
      // What a newer version has written is left alone.
      newer = record?.format > FORMAT;
      saved &&= !newer;
    } catch {
      saved = false;
    }
    const changes = this.#changes, kept = this.#all;
    if (saved && changes.length) {
      // As soon as it is written it may come back as another window's, and is not to be made twice.
      this.#changes = [];
      const write = () => storage?.setItem(REAL_KEY, JSON.stringify({ format: FORMAT, ...kept }));
      try {
        try { write(); } catch { giveWay(/** @type {Storage} */ (storage), write); }
        this.#kept = kept;
      } catch {
        this.#changes = changes;
        saved = false;
      }
    }
    this.#last = kept.bills.at(-1) ?? null;
    return { totals: kept.totals, last: this.#last && { ...this.#last, told: this.#read(this.#last.told) }, saved, newer };
  }

  /** The game of a bill that is kept, if the engine finds one in it; or one that is still being told, if it can have been.
   * @param {Told} told */
  #read(told, isWhole = true) {
    try {
      const { price, cannot } = this.#parts.price(told);
      return (isWhole ? price : !cannot) ? told : null;
    } catch {
      return null;
    }
  }
}

/** So many Augen stand there for what was said of them. Whoever says Schwarz before anything else has mostly won.
 * @param {Said} said @param {boolean} schwarz */
function augenOf(said, schwarz) {
  if (typeof said === 'number') return said;
  if (schwarz) return said === false ? 0 : ALL;
  return said === null ? null : said ? WINS : WINS - 1;
}

/** What was said of the Augen of a game that was written. Whether somebody had counted to 61, or only tapped that it was won, nobody knows any more.
 * @param {number | null} points @returns {Said} */
const saidOf = points => (points === WINS || points === WINS - 1 ? points === WINS : points);

/** What the next tap on either side of a number says, or null if there is nowhere to go. Of Augen that nobody has counted it says that the game was won, or lost, and with
 * Schwarz there are all of them or none; and of the Laufende none, or as many as count. What is too high the engine refuses.
 * @param {Game} game @param {'points' | 'runs'} part @param {boolean} up @param {[number, number] | null} laufende @returns {Said} */
function beside({ told: { points, runs, schwarz }, said }, part, up, laufende) {
  if (part === 'runs') {
    if (!laufende || !up && !runs) return null;
    return up ? Math.max(laufende[0], runs + 1) : runs > laufende[0] ? runs - 1 : 0;
  }
  if ((schwarz || typeof said !== 'number') && points !== augenOf(up, schwarz)) return up;
  return schwarz || points === null || !up && !points ? null : points + (up ? 1 : -1);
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
  const { early } = record;
  return { ...typeof early === 'object' && early ? { early } : {}, totals: record.totals, bills: Array.isArray(record.bills) ? record.bills.filter((/** @type {any} */ bill) => isFour(bill?.paid)).slice(-BILLS) : [] };
}

/** @param {unknown} one @param {unknown} other */
const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/** Without this bill, unless another window has taken it back already.
 * @param {Kept} kept @param {Written} bill @returns {Kept} */
function without(kept, bill) {
  const { totals, bills } = kept;
  const at = bills.findLastIndex(other => isSame(other, bill));
  return at < 0 ? kept : { ...kept, totals: totals.map((total, place) => total - bill.paid[place]), bills: bills.filter((_, index) => index !== at) };
}
