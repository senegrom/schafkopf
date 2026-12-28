/** A network, off the page's thread. The page says once which one, and where its files are, and then asks for one move after another: what the player whose
 * turn it is knows, and which moves are open to him. What comes back is the open move that the network rates highest. */
import * as ort from 'onnxruntime-web/wasm';
import { keptFiles, notePlayed } from './kept-files.js';
import { unpack } from './network-pack.js';

// More threads would need headers that the page's host does not send.
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const CARDS = 32;
/** @type {import('onnxruntime-web/wasm').InferenceSession} */
let session;
/** So many planes the network has learned from. The engine may make more of them, always at the end. */
let known = 0;
// One after another: the runtime cannot do two at once.
/** @type {Promise<void>} */
let last = Promise.resolve();

/** @typedef {import('./kept-files.js').KeptFile} KeptFile
 * @typedef {KeptFile & { planes: number, moves: number }} Network
 * @param {{ files: { network: Network, large: Network, runtime: KeptFile }, name: 'network' | 'large', base: string, loader: string, isAlone?: boolean }} said */
async function load({ files, name, base, loader, isAlone }) {
  const network = files[name];
  const [wasm, packed] = await keptFiles([files.runtime, network], base, part => self.postMessage({ loading: part }), isAlone ? Object.values(files) : null);
  ort.env.wasm.wasmPaths = { mjs: loader };
  ort.env.wasm.wasmBinary = wasm;
  session = await ort.InferenceSession.create(unpack(packed), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  known = network.planes;
  // The first run takes by far the longest, and nobody at the table should wait for it.
  await says(new Uint8Array(known * CARDS), new Uint8Array(network.moves).fill(1));
  await notePlayed(name, base);
}

/** The open moves, the one that the network rates highest first; and from a network that says so who it thinks holds each card, three numbers a card, for the
 * others from the next to play on.
 * @param {Uint8Array} planes @param {Uint8Array} mask @returns {Promise<import('./network-player.js').Said>} */
async function says(planes, mask) {
  const seen = new ort.Tensor('uint8', planes.subarray(0, known * CARDS), [1, known, CARDS]), legal = new ort.Tensor('uint8', mask, [1, mask.length]);
  const said = await session.run({ planes: seen, legal });
  const ratings = /** @type {Float32Array} */ (said.moves.data), hands = /** @type {Float32Array | undefined} */ (said.hands?.data);
  const order = [...mask.keys()].filter(move => mask[move] && ratings[move] > -Infinity).sort((a, b) => ratings[b] - ratings[a]);
  for (const tensor of [seen, legal, ...Object.values(said)]) tensor.dispose();
  if (!order.length) throw new Error('The network rates no open move');
  return { move: order[0], order, hands };
}

self.onmessage = ({ data }) => {
  last = last.then(async () => {
    try {
      if (data.files) {
        await load(data);
        self.postMessage({ ready: true });
      } else self.postMessage({ id: data.id, ...await says(data.planes, data.mask) });
    } catch (error) {
      self.postMessage(data.files ? { failed: String(error) } : { id: data.id, error: String(error) });
    }
  });
};
