/** The set of cards on the screen, and whose pictures are there. Until they are, and where they do not come, the drawn cards stand in. */
import { getContext, setContext } from 'svelte';
import { get, writable } from 'svelte/store';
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
/** The pictures themselves, by their addresses, for the cards to be drawn from. @type {Map<string, HTMLImageElement>} */
export const held = new Map();
/** Those that are here or on their way. @type {Map<string, Promise<HTMLImageElement>>} */
const files = new Map();

/** One picture, asked for once, and again the next time if it did not come. @param {string} url */
function load(url) {
  const known = files.get(url);
  if (known) return known;
  /** @type {Promise<HTMLImageElement>} */
  const file = new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => { held.set(url, image); resolve(image); };
    image.onerror = () => { files.delete(url); reject(new Error(`${url} did not come`)); };
    image.src = url;
  });
  files.set(url, file);
  return file;
}

/** Loads the pictures of a set. What did not come is asked for again the next time. Those of the set that is `played` with are decoded as well before
 * they are drawn, as a large one takes a moment; the others only when they are drawn, because each set takes over 20 MB of memory then.
 * @param {CardSet} set @param {boolean} [played] @returns {Promise<void>} */
export async function loadSet({ pictures }, played = false) {
  if (!pictures) return;
  try {
    const images = await Promise.all([pictures.whole, pictures.figures, pictures.signs].map(({ url }) => load(url)));
    if (played) await Promise.all(images.map(image => image.decode()));
    if (!get(ready).includes(pictures)) ready.update(all => [...all, pictures]);
  } catch { /* The drawn cards stand in until the next time. */ }
}

/** Loads what is missing of all sets, one after another. @param {CardSet} [played] */
export async function loadSets(played) {
  for (const set of SETS) await loadSet(set, set === played);
}
