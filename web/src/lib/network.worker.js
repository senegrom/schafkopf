/** The network, off the page's thread. The page says once where its files are, and then asks one question after another: what the player whose turn it is
 * knows, and which moves are open to him. What comes back is what the network says of all moves, a number each, and minus infinity for a closed one. */
import * as ort from 'onnxruntime-web/wasm';
import { keptFiles } from './kept-files.js';
import { unpack } from './network-pack.js';

// More threads would need headers that the page's host does not send.
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const CARDS = 32;
/** @type {import('onnxruntime-web/wasm').InferenceSession} */
let session;
// One after another: the runtime cannot do two at once.
/** @type {Promise<void>} */
let last = Promise.resolve();

/** @param {{ files: { network: import('./kept-files.js').KeptFile & { planes: number, moves: number }, runtime: import('./kept-files.js').KeptFile }, base: string, loader: string, isAlone?: boolean }} said */
async function load({ files: { network, runtime }, base, loader, isAlone }) {
  const [wasm, packed] = await keptFiles([runtime, network], base, part => self.postMessage({ loading: part }), isAlone,
    bytes => self.postMessage({ loading: 0, size: Math.ceil(bytes / 1e6) }));
  ort.env.wasm.wasmPaths = { mjs: loader };
  ort.env.wasm.wasmBinary = wasm;
  session = await ort.InferenceSession.create(unpack(packed), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  // The first run takes by far the longest, and nobody at the table should wait for it.
  await rate(new Uint8Array(network.planes * CARDS), new Uint8Array(network.moves).fill(1));
}

/** @param {Uint8Array} planes @param {Uint8Array} mask */
async function rate(planes, mask) {
  const seen = new ort.Tensor('uint8', planes, [1, planes.length / CARDS, CARDS]), legal = new ort.Tensor('uint8', mask, [1, mask.length]);
  const { moves } = await session.run({ planes: seen, legal }), ratings = /** @type {Float32Array} */ (moves.data);
  for (const tensor of [seen, legal, moves]) tensor.dispose();
  return ratings;
}

self.onmessage = ({ data }) => {
  last = last.then(async () => {
    try {
      if (data.files) {
        await load(data);
        self.postMessage({ ready: true });
      } else self.postMessage({ id: data.id, ratings: await rate(data.planes, data.mask) });
    } catch (error) {
      self.postMessage(data.files ? { failed: String(error) } : { id: data.id, error: String(error) });
    }
  });
};
