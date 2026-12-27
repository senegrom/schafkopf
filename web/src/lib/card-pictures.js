/** The set of cards on the screen, and its pictures. Until they are there the last set stays, or on a first visit the drawn cards stand in. */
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

/** The pictures that can be drawn at once: those of one set, as each takes over 20 MB of memory. @type {import('svelte/store').Writable<(Pictures | null)[]>} */
export const ready = writable([]);
/** The pictures themselves, by their addresses, for the cards to be drawn from. @type {Map<string, HTMLImageElement>} */
export const held = new Map();
/** Those that are here or on their way. @type {Map<string, Promise<HTMLImageElement>>} */
const files = new Map();
/** Those that were asked for last. @type {Pictures | null} */
let wanted = null;

/** Where the pictures of a set are. @param {CardSet} set */
export const filesOf = ({ pictures }) => (pictures ? [pictures.whole, pictures.figures, pictures.signs].map(({ url }) => url) : []);

/** One picture, asked for once, and again the next time if it did not come. @param {string} url */
function load(url) {
  const known = files.get(url);
  if (known) return known;
  /** @type {Promise<HTMLImageElement>} */
  const file = new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      // Another set may have been chosen meanwhile, and this one let go.
      if (files.get(url) === file) held.set(url, image);
      resolve(image);
    };
    image.onerror = () => { files.delete(url); reject(new Error(`${url} did not come`)); };
    image.src = url;
  });
  files.set(url, file);
  return file;
}

/** Loads the pictures of the chosen set, and lets those of any other go once these can be drawn. What did not come is asked for again the next time.
 * @param {CardSet} set @returns {Promise<void>} */
export async function loadSet(set) {
  const { pictures } = set, urls = filesOf(set);
  wanted = pictures;
  if (get(ready)[0] !== (pictures ?? undefined)) {
    try {
      // Decoded before they are drawn, as a large one takes a moment.
      await Promise.all(urls.map(url => load(url).then(image => image.decode())));
    } catch { return; /* The cards that lie there stay until the next time. */ }
    if (wanted !== pictures) return;
    ready.set(pictures ? [pictures] : []);
  }
  for (const url of files.keys()) {
    if (urls.includes(url)) continue;
    files.delete(url);
    held.delete(url);
  }
}
