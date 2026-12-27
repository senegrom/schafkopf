/** The network of the page in Node: its own worker with the real runtime and the real files, for the tests and the browser checks that hold the page to it. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FILES } from '../../network/files.js';
import { best } from '../../src/lib/network-client.js';

const web = new URL('../../', import.meta.url).href;

/** Loads the worker once and asks it one question after another. */
export async function networkInNode() {
  const waiting = new Map(), said = [];
  let settle;
  const ready = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  globalThis.self = { postMessage: data => {
    said.push(data);
    if (data.ready) settle.resolve();
    else if (data.failed !== undefined) settle.reject(new Error(data.failed));
    else if (data.id !== undefined) {
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error === undefined) resolve(data.ratings); else reject(new Error(data.error));
    }
  } };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, options) => (String(url).startsWith('file:') ? new Response(await readFile(fileURLToPath(url))) : real(url, options));
  await import('../../src/lib/network.worker.js');
  self.onmessage({ data: { files: FILES, base: web, loader: new URL('runtime/ort-wasm-simd-threaded.mjs', web).href } });
  await ready;
  let id = 0;
  const ratings = ({ planes, mask }) => new Promise((resolve, reject) => { waiting.set(++id, { resolve, reject }); self.onmessage({ data: { id, planes, mask } }); });
  return {
    said, ratings,
    /** The network's move for the player whose turn it is. */
    async ask(deal) {
      const asked = deal.question();
      return best(await ratings(asked), asked.mask);
    },
  };
}
