/** Puts the words of words.de.js into index.html and the manifest, where they stand as {{name}}. */
import { PAGE } from '../src/lib/words.de.js';

const fill = (text, written) => text.replace(/\{\{(\w+)\}\}/g, (_, name) => {
  if (!Object.hasOwn(PAGE, name)) throw new Error(`words.de.js has no PAGE.${name}`);
  return written(PAGE[name]);
});

export const fillHtml = html => fill(html, word => word.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'));
export const fillJson = json => fill(json, word => JSON.stringify(word).slice(1, -1));

export function pageWords() {
  return { name: 'schafkopf-words', transformIndexHtml: { order: 'pre', handler: fillHtml } };
}
