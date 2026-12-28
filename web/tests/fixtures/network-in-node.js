/** A network of the page in Node: its own worker with the real runtime and the real files, for the tests and the browser checks that hold the page to it. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FILES } from '../../network/files.js';

const web = new URL('../../', import.meta.url).href;

// Two workers share the names of one here: whoever hears an answer finds by its number who has asked.
const waiting = new Map();
let workers = 0, id = 0;

/** Loads a worker with one of the networks and asks it one question after another. The next one is only loaded once this one is there. `isAlone` is for a
 * browser without a service worker. */
export async function networkInNode(name = 'network', files = FILES, isAlone = false) {
  const said = [];
  let settle;
  const ready = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  globalThis.self = { postMessage: data => {
    said.push(data);
    if (data.ready) settle.resolve();
    else if (data.failed !== undefined) settle.reject(new Error(data.failed));
    else if (data.id !== undefined) {
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error === undefined) resolve(data); else reject(new Error(data.error));
    }
  } };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, options) => (String(url).startsWith('file:') ? new Response(await readFile(fileURLToPath(url))) : real(url, options));
  await import(`../../src/lib/network.worker.js?${++workers}`);
  const { onmessage } = self;
  onmessage({ data: { files, name, base: web, loader: new URL('runtime/ort-wasm-simd-threaded.mjs', web).href, isAlone } });
  await ready;
  /** What the network says for the player whose turn it is. */
  const says = deal => new Promise((resolve, reject) => {
    const { planes, mask } = deal.question();
    waiting.set(++id, { resolve, reject });
    onmessage({ data: { id, planes, mask } });
  });
  return { said, says, ask: async deal => (await says(deal)).move };
}
