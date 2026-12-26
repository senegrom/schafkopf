/** The set of cards on the screen, and whose pictures are there. Until they are, and where they do not come, the drawn cards stand in. */
import { getContext, setContext } from 'svelte';
import { writable } from 'svelte/store';
import { SETS } from '../cards/sets.js';

/** @typedef {import('./types.ts').CardSet} CardSet */
/** @typedef {import('./types.ts').Pictures} Pictures */

const SHOWN = Symbol('the set on the screen');
/** The screen says once which set it shows, as a function, and every card and sign on it asks.
 * @param {() => CardSet} set */
export const showSet = set => setContext(SHOWN, set);
/** @returns {() => CardSet} */
export const shownSet = () => getContext(SHOWN) ?? (() => SETS[0]);

/** The pictures that can be drawn at once. @type {import('svelte/store').Writable<(Pictures | null)[]>} */
export const ready = writable([]);
/** @type {Map<Pictures, Promise<void>>} */
const loading = new Map();
/** The pictures themselves, by their addresses, for the cards to be drawn from. @type {Map<string, HTMLImageElement>} */
export const held = new Map();

/** Loads the pictures of a set. What did not come is asked for again the next time.
 * @param {CardSet} set @returns {Promise<void>} */
export function loadSet({ pictures }) {
  if (!pictures) return Promise.resolve();
  const known = loading.get(pictures);
  if (known) return known;
  const come = Promise.all([pictures.whole, pictures.figures, pictures.signs].map(async ({ url }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    held.set(url, image);
  })).then(() => ready.update(all => [...all, pictures]), () => { loading.delete(pictures); });
  loading.set(pictures, come);
  return come;
}

/** Loads what is missing of all sets, one after another. */
export async function loadSets() {
  for (const set of SETS) await loadSet(set);
}
