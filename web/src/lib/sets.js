/** The set of cards on the screen, and whose pictures are there. Until they are, and where they do not come, the drawn cards stand in. */
import { getContext, setContext } from 'svelte';
import { writable } from 'svelte/store';
import { SETS } from '../cards/sets.js';

/** @typedef {import('./types.ts').CardSet} CardSet */

const SHOWN = Symbol('the set on the screen');
/** The screen says once which set it shows, as a function, and every card and sign on it asks.
 * @param {() => CardSet} set */
export const showSet = set => setContext(SHOWN, set);
/** @returns {() => CardSet} */
export const shownSet = () => getContext(SHOWN) ?? (() => SETS[0]);

/** The sets whose pictures can be drawn at once. @type {import('svelte/store').Writable<CardSet[]>} */
export const ready = writable([]);
/** @type {Map<CardSet, Promise<void>>} */
const loading = new Map();
/** The pictures themselves: what nobody holds, a browser may let go and decode again. @type {HTMLImageElement[]} */
const held = [];

/** Loads the pictures of a set. What did not come is asked for again the next time.
 * @param {CardSet} set @returns {Promise<void>} */
export function loadSet(set) {
  const { pictures } = set, known = loading.get(set);
  if (known || !pictures) return known ?? Promise.resolve();
  const come = Promise.all([pictures.whole, pictures.figures, pictures.signs].map(async ({ url }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    held.push(image);
  })).then(() => ready.update(sets => [...sets, set]), () => { loading.delete(set); });
  loading.set(set, come);
  return come;
}

/** Loads what is missing of all sets, one after another. */
export async function loadSets() {
  for (const set of SETS) await loadSet(set);
}
