/** Puts the words of words.de.js into index.html and the manifest, where they stand as {{name}}. */
import { PAGE } from '../src/lib/words.de.js';

/** `quoted` writes a word the way its file needs it, inside quotation marks. */
export function withWords(text, quoted = word => word) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (typeof PAGE[name] !== 'string') throw new Error(`words.de.js has no PAGE.${name}`);
    return quoted(PAGE[name]);
  });
}

export function pageWords() {
  return { name: 'schafkopf-words', transformIndexHtml: { order: 'pre', handler: html => withWords(html) } };
}
