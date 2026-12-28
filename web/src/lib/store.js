/** The evening in the browser's storage: the cards as they were dealt and every move, so that a better player, another shuffle or new words break
 * no save. One window plays at a time, the one that wrote last. */
import { giveWay } from './deals.js';

/** @typedef {import('./types.ts').Saved} Saved */

export const SAVE_KEY = 'schafkopf.table.v1';
export const FORMAT = 1;

export class Store {
  /** A newer version of the page has written the record. It is left alone, and the page asks for that version. */
  newer = false;

  #storage; #on;
  /** The record as this window read it or wrote it last. @type {string | null} */
  #last = null;
  /** Read, and not yet given up to another window. */
  #open = false;

  /** `conflict`: another window plays, and this one has to stop. `warning`: nothing is saved here.
   * @param {Storage | null} storage @param {{ conflict(): void, warning(): void }} on */
  constructor(storage, on) {
    this.#storage = storage;
    this.#on = on;
  }

  /** @returns {Saved | null} */
  read() {
    this.#open = true;
    try {
      if (!this.#storage) throw new Error('no storage');
      this.#last = this.#storage.getItem(SAVE_KEY);
    } catch {
      this.#storage = null;
      this.#on.warning();
      return null;
    }
    const record = parsed(this.#last);
    this.newer = record?.format > FORMAT;
    if (this.newer) this.#on.warning();
    return isWhole(record) ? record : null;
  }

  /** Compares and writes in one uninterrupted step, so no second window comes in between.
   * @param {Saved} record */
  save(record) {
    if (!this.#open || !this.#storage || this.newer) return;
    const storage = this.#storage, text = JSON.stringify(record), write = () => storage.setItem(SAVE_KEY, text);
    try {
      if (this.#isTaken()) return;
      try { write(); } catch { giveWay(storage, write); }
      this.#last = text;
    } catch {
      this.#on.warning();
    }
  }

  /** Another window has written, says the browser.
   * @param {StorageEvent} event */
  changed(event) {
    if (!this.#open || (event.key !== SAVE_KEY && event.key !== null)) return;
    try {
      this.#isTaken();
    } catch {
      this.#on.warning();
    }
  }

  /** Takes the game from the window that has it, for this page to go on with it once it is loaded again. The same record with a blank after it is another
   * text, so the other window stops at once and makes no move meanwhile. What a newer version has written is left alone here too. */
  take() {
    try {
      const text = this.#storage?.getItem(SAVE_KEY);
      if (text && !(parsed(text)?.format > FORMAT)) this.#storage?.setItem(SAVE_KEY, `${text} `);
    } catch { /* Nothing is kept here, so no other window has the game. */ }
  }

  close() {
    this.#open = false;
  }

  /** Whether another window has written since; then this one stops. */
  #isTaken() {
    if (!this.#storage || this.#storage.getItem(SAVE_KEY) === this.#last) return false;
    this.close();
    this.#on.conflict();
    return true;
  }
}

/** @param {string | null} text */
function parsed(text) {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

/** Whether the evening can go on from this record. Its cards and moves are the engine's to judge.
 * @param {Saved | null} record */
const isWhole = record => record?.format === FORMAT && Number.isSafeInteger(record.deal) && record.deal > 0 && [0, 1, 2, 3].includes(record.seat)
  && Array.isArray(record.totals) && record.totals.length === 4 && record.totals.every(Number.isSafeInteger);
