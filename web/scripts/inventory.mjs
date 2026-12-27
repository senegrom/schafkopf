/** What the service worker of the built page stores: some files always, and the pictures of every set of cards but the first once they are asked for. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { filesOf } from '../src/lib/card-pictures.js';

export async function inventory() {
  const worker = await readFile(new URL('../dist/sw.js', import.meta.url), 'utf8');
  const [always, later] = ['FILES', 'LATER'].map(list => JSON.parse(new RegExp(`^const ${list} = (.*);$`, 'm').exec(worker)[1]));
  return { worker, always, later,
    /** The entries of a set's pictures, found by their contents. */
    ofSet: set => Promise.all(filesOf(set).map(async url => {
      const hash = createHash('sha256').update(await readFile(new URL(url))).digest('hex');
      return [...always, ...later].find(entry => entry.hash === hash);
    })) };
}

/** Waits until these files are all on the device. The page is asked again and again from here: not every driver waits for a promise in it. */
export async function untilStored(page, entries) {
  const areStored = () => page.evaluate(async hashes => {
    if (!(await navigator.serviceWorker.getRegistration())?.active) return false;
    const cache = await caches.open('schafkopf-offline-v1:/schafkopf/');
    return (await Promise.all(hashes.map(hash => cache.match(new URL(`__offline_content__/${hash}`, location.href).href)))).every(Boolean);
  }, entries.map(({ hash }) => hash));
  for (const end = Date.now() + 60000; !await areStored(); await new Promise(done => setTimeout(done, 100))) if (Date.now() > end) throw new Error('the game is not stored within a minute');
}
