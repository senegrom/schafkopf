/** The deals that are over, for whoever looks back at them: beside the evening in the browser's storage, and the same in every window. Whoever changes
 * something reads what stands there and writes it anew, in one uninterrupted step. The evening does not need them, so where they cannot be read or
 * written, that harms nothing. */

/** @typedef {import('./types.ts').Kept} Kept */

export const DEALS_KEY = 'schafkopf.deals.v1';
/** So many are kept, the last ones. */
const MOST = 60;

/** The cards tell one deal from another. @param {Pick<Kept, 'cards'>} one @param {Pick<Kept, 'cards'>} other */
export const isSame = (one, other) => one.cards.join() === other.cards.join();

export class Deals {
  #storage;

  /** @param {Storage | null} storage */
  constructor(storage) {
    this.#storage = storage;
  }

  /** In the order in which they were played. */
  all() {
    return read(this.#storage);
  }

  /** Keeps a deal that is over, once: also if the page is loaded again at its bill, or another window has it too.
   * @param {Kept} kept */
  add(kept) {
    const all = this.all();
    if (!all.some(other => isSame(other, kept))) write(this.#storage, [...all, kept]);
  }

  /** Keeps what was found in a deal, as long as that is kept itself.
   * @param {Kept} kept @param {import('./types.ts').Found} found */
  found(kept, found) {
    const all = this.all(), one = all.find(other => isSame(other, kept));
    if (one) write(this.#storage, all.map(other => (other === one ? { ...one, found } : other)));
  }
}

/** Where the browser has no room for the evening and the deals, the evening comes first: it is written without them, and then as many of them as still fit.
 * @param {Storage} storage @param {() => void} writeEvening */
export function giveWay(storage, writeEvening) {
  const deals = read(storage);
  storage.removeItem(DEALS_KEY);
  try {
    writeEvening();
  } finally {
    write(storage, deals);
  }
}

/** Where there is no room for all of that, what was found goes first, since it can be found again, and then the oldest deals, a quarter at a time. What cannot
 * be written at all leaves everything as it stands.
 * @param {Storage | null} storage @param {Kept[]} deals */
function write(storage, deals) {
  let last = deals.slice(-MOST);
  for (let isBare = false; last.length; isBare = true) {
    try {
      storage?.setItem(DEALS_KEY, JSON.stringify(last));
      return;
    } catch { /* The browser is full, or takes nothing. */ }
    last = isBare ? last.slice(Math.ceil(last.length / 4)) : last.map(kept => ({ ...kept, found: null }));
  }
}

/** Each deal is looked at by itself, so that one that cannot be read costs only itself.
 * @param {Storage | null} storage @returns {Kept[]} */
function read(storage) {
  try {
    const all = JSON.parse(storage?.getItem(DEALS_KEY) ?? '[]');
    return Array.isArray(all) ? all.filter(isWhole).map(kept => ({ ...kept, tipped: kept.tipped === true, found: kept.found ?? null })) : [];
  } catch {
    return [];
  }
}

/** Whether these are whole numbers from 0 on, below this one. @param {unknown} list @param {number} below */
const areBelow = (list, below) => Array.isArray(list) && list.every(n => Number.isInteger(n) && n >= 0 && n < below);

/** Whether the moves can be made is the engine's to judge. @param {any} kept */
const isWhole = kept => Number.isSafeInteger(kept?.deal) && kept.deal > 0 && [0, 1, 2, 3].includes(kept.seat) && Number.isSafeInteger(kept.paid)
  && areBelow(kept.cards, 32) && kept.cards.length === 32 && new Set(kept.cards).size === 32 && areBelow(kept.moves, 59);
