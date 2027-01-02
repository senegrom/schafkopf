/** The deals that are over, for whoever looks back at them: beside the evening in the browser's storage, and the same in every window. Those of the real table lie apart from
 * those of the page's own, each kind in a list of its own. Whoever changes something reads what stands there and writes it anew, in one uninterrupted step. No evening
 * needs them, so where they cannot be read or written, that harms nothing. */

/** @typedef {import('./types.ts').Kept} Kept
 * @typedef {import('./types.ts').RealKept} RealKept
 * One list of them in the storage. @typedef {{ key: string, deals: (Kept | RealKept)[] }} List */

export const DEALS_KEY = 'schafkopf.deals.v1', REAL_DEALS_KEY = 'schafkopf.real-deals.v1';
/** So many of each kind are kept, the last ones. */
const MOST = 60;

/** Whether it was told at the real table. @param {Kept | RealKept} kept @returns {kept is RealKept} */
export const isReal = kept => 'entries' in kept;

/** The cards tell one deal from another, and at the real table, where one may be put right afterwards, its name.
 * @param {Kept | RealKept} one @param {Kept | RealKept} other */
export const isSame = (one, other) => (isReal(one) ? isReal(other) && one.name === other.name : !isReal(other) && one.cards.join() === other.cards.join());

/** All of a deal but what was found in it. @param {Kept | RealKept} kept */
export const textOf = kept => JSON.stringify({ ...kept, found: null });

/** Those of one kind. @template {Kept | RealKept} [Of=Kept] */
export class Deals {
  #storage; #key;
  /** One of the real table that the browser had no room for, or did not take. Its bill is gone with the next deal, and nothing else has it. @type {Of | null} */
  #left = null;

  /** @param {Storage | null} storage */
  constructor(storage, key = DEALS_KEY) {
    this.#storage = storage;
    this.#key = key;
  }

  /** In the order in which they were played. @returns {Of[]} */
  all() {
    const all = /** @type {Of[]} */ (read(this.#storage, this.#key)), left = this.#left;
    return left && !all.some(other => isSame(other, left)) ? [...all, left] : all;
  }

  /** Keeps a deal that is over, once: also if the page is loaded again at its bill, or another window has it too. One that was put right since takes its own place.
   * @param {Of} kept */
  add(kept) {
    const all = this.all(), before = all.find(other => isSame(other, kept));
    if (before && (!isReal(kept) || textOf(before) === textOf(kept))) return;
    const isWritten = this.#write(before ? all.map(other => (other === before ? kept : other)) : [...all, kept]);
    this.#left = isWritten || !isReal(kept) ? null : kept;
  }

  /** A deal of this name is none that is over, or goes on after all. @param {string} name */
  drop(name) {
    const all = this.all(), rest = all.filter(kept => !isReal(kept) || kept.name !== name);
    if (rest.length === all.length) return;
    this.#left = null;
    this.#write(rest);
  }

  /** The bill of this one, which had ended early, says something else by now. @param {string} name @param {import('./types.ts').Told} told @param {number} paid */
  billed(name, told, paid) {
    const all = this.all(), one = all.find(kept => isReal(kept) && kept.name === name);
    if (!one || !isReal(one) || !one.told || JSON.stringify([one.told, one.paid]) === JSON.stringify([told, paid])) return;
    this.#write(all.map(other => (other === one ? { ...one, told, paid } : other)));
  }

  /** Keeps what was found in a deal, as long as that is kept itself, and is still what it was.
   * @param {Of} kept @param {import('./types.ts').Found} found */
  found(kept, found) {
    const all = this.all(), one = all.find(other => isSame(other, kept)), isIt = !one || !isReal(one) || !isReal(kept) || JSON.stringify([one.hand, one.entries]) === JSON.stringify([kept.hand, kept.entries]);
    if (!one || !isIt) return;
    const now = { ...one, found: together(one.found, found) }, isWritten = this.#write(all.map(other => (other === one ? now : other)));
    if (!isWritten && one === this.#left) this.#left = now;
  }

  /** @param {(Kept | RealKept)[]} deals */
  #write(deals) {
    return write(this.#storage, [{ key: this.#key, deals }]);
  }
}

/** What was found in a deal with what is kept of it by then: somebody in another window may have come further, and what the same KI has said there stays wherever this one lacks it.
 * @param {import('./types.ts').Found | null} kept @param {import('./types.ts').Found} found @returns {import('./types.ts').Found} */
function together(kept, found) {
  if (!Array.isArray(kept?.steps) || !Array.isArray(found?.steps) || kept.net !== found.net || kept.steps.length !== found.steps.length) return found;
  return { ...found, steps: found.steps.map((step, nth) => {
    const other = kept.steps[nth], hasMore = other?.like && (!step?.like || other.costs && !step.costs), reached = step?.reached ?? other?.reached;
    // Where a card's points come from hangs on nothing but these, and may have been looked for in either window.
    const one = hasMore ? other : step, often = step?.often ?? other?.often ?? null, only = step?.only ?? other?.only ?? null;
    return one && { ...one, reached, ...(often && { often }), ...(only && { only }) };
  }) };
}

/** Where the browser has no room for an evening and the deals, the evening comes first: it is written without any of them, and then as many of them as still fit.
 * @param {Storage} storage @param {() => void} writeEvening */
export function giveWay(storage, writeEvening) {
  const lists = [DEALS_KEY, REAL_DEALS_KEY].map(key => ({ key, deals: read(storage, key) }));
  for (const { key } of lists) storage.removeItem(key);
  try {
    writeEvening();
  } finally {
    write(storage, lists.filter(({ deals }) => deals.length));
  }
}

/** Where there is no room for all of that, what was found goes first, since it can be found again: of the oldest deal of each list, then of the next, so that the newest keep theirs. And then
 * the oldest deals go, a quarter of each list at a time. What cannot be written at all leaves everything as it stands. Gives back whether something is written.
 * @param {Storage | null} storage @param {List[]} lists */
function write(storage, lists) {
  if (!storage) return false;
  let last = lists.map(({ key, deals }) => ({ key, deals: deals.slice(-MOST) }));
  const isEmpty = last.every(({ deals }) => !deals.length);
  while (isEmpty || last.some(({ deals }) => deals.length)) {
    try {
      for (const { key, deals } of last) storage.setItem(key, JSON.stringify(deals));
      return true;
    } catch { /* The browser is full, or takes nothing. */ }
    if (isEmpty) return false;
    const isBare = last.every(({ deals }) => deals.every(({ found }) => !found));
    last = last.map(({ key, deals }) => {
      const oldest = deals.find(({ found }) => found);
      return { key, deals: isBare ? deals.slice(Math.ceil(deals.length / 4)) : deals.map(kept => (kept === oldest ? { ...kept, found: null } : kept)) };
    });
  }
  return false;
}

/** Each deal is looked at by itself, so that one that cannot be read costs only itself.
 * @param {Storage | null} storage @param {string} key @returns {(Kept | RealKept)[]} */
function read(storage, key) {
  try {
    const all = JSON.parse(storage?.getItem(key) ?? '[]');
    return Array.isArray(all) ? all.filter(key === REAL_DEALS_KEY ? isWholeThere : isWhole).map(kept => ({ ...kept, tipped: kept.tipped === true, found: kept.found ?? null })) : [];
  } catch {
    return [];
  }
}

/** Whether these are whole numbers from 0 on, below this one. @param {unknown} list @param {number} below */
const areBelow = (list, below) => Array.isArray(list) && list.every(n => Number.isInteger(n) && n >= 0 && n < below), PLACES = [0, 1, 2, 3];
/** Whether these are so many cards, each once. @param {any} cards @param {number} many */
const areCards = (cards, many) => areBelow(cards, 32) && cards.length === many && new Set(cards).size === many;
/** @param {any} kept */
const isNumbered = kept => Number.isSafeInteger(kept?.deal) && kept.deal > 0 && PLACES.includes(kept.seat) && Number.isSafeInteger(kept.paid);

/** Whether the moves can be made is the engine's to judge. @param {any} kept */
const isWhole = kept => isNumbered(kept) && areCards(kept.cards, 32) && areBelow(kept.moves, 59);

/** And so it is whether all of this can have been told. @param {any} kept */
const isWholeThere = kept => isNumbered(kept) && typeof kept.name === 'string' && areCards(kept.hand, 8) && Array.isArray(kept.entries)
  && kept.entries.every((/** @type {any} */ entry) => (entry?.place === null || PLACES.includes(entry?.place)) && Number.isInteger(entry?.move) && entry.move >= 0) && (kept.told === null || isTold(kept.told));

/** Whether the bill of a deal that has ended early can be read. @param {any} told */
const isTold = told => PLACES.includes(told?.declarer) && typeof told.kind === 'string' && [null, ...PLACES].includes(told.partner) && (told.points === null || areBelow([told.points], 121));
