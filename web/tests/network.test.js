import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { unpack } from '../src/lib/network-pack.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';

const read = path => readFile(new URL(path, import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
await init({ module_or_path: await read('../src/wasm/schafkopf_bg.wasm') });

test('every half becomes the float of the same value, wherever it lies in the file', () => {
  // Three bytes before the halves, so that they lie at an odd address, and two after them.
  const halves = Uint16Array.from({ length: 65536 }, (_, half) => half), whole = 3 + 4 * 65536 + 2;
  const packed = new Uint8Array(16 + 3 + 2 * 65536 + 2), head = new DataView(packed.buffer);
  for (const [at, number] of [whole, 1, 3, 4 * 65536].entries()) head.setUint32(4 * at, number, true);
  packed.set([1, 2, 3], 16);
  packed.set(new Uint8Array(halves.buffer), 19);
  packed.set([4, 5], packed.length - 2);
  const bytes = unpack(packed), floats = new Float32Array(bytes.slice(3, 3 + 4 * 65536).buffer);
  assert.deepEqual([bytes.length, ...bytes.subarray(0, 3), ...bytes.subarray(-2)], [whole, 1, 2, 3, 4, 5]);
  for (const [half, value] of [[0, 0], [1, 2 ** -24], [0x3ff, 1023 * 2 ** -24], [0x400, 2 ** -14], [0x3555, 1365 / 4096], [0x3c00, 1], [0x4248, 3.140625], [0x7bff, 65504], [0x7c00, Infinity], [0xbc00, -1], [0xfbff, -65504]]) assert.equal(floats[half], value, `half ${half.toString(16)}`);
  assert.ok(Object.is(floats[0x8000], -0) && Number.isNaN(floats[0x7e00]));
  for (let half = 1; half < 0x7c00; half++) assert.ok(floats[half] > floats[half - 1] && floats[half | 0x8000] === -floats[half], `half ${half.toString(16)}`);
});

test('the files of the network are those on its list', async () => {
  for (const { url, bytes, sha256: hash } of Object.values(FILES)) {
    const file = await read(`../${url}`);
    assert.deepEqual([file.length, sha256(file)], [bytes, hash], url);
  }
});

test('the worker plays every decision of the recorded deals as the training did, from the same planes', async t => {
  const said = [];
  let next = () => {};
  globalThis.self = { postMessage: message => { said.push(message); next(); } };
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(fileURLToPath(url))));
  await import('../src/lib/network.worker.js');
  const until = found => new Promise((resolve, reject) => {
    next = () => {
      const message = said.find(found), failed = said.find(({ failed, error }) => failed !== undefined || error !== undefined);
      if (message) resolve(message);
      else if (failed) reject(new Error(JSON.stringify(failed)));
    };
    next();
  });
  self.onmessage({ data: { files: FILES, base: new URL('../', import.meta.url).href, loader: new URL('../runtime/ort-wasm-simd-threaded.mjs', import.meta.url).href } });
  await until(message => message.ready);
  assert.equal(said.findLast(message => message.loading !== undefined).loading, 1, 'all of it has come');

  const deals = JSON.parse(await read('./fixtures/network-deals.json'));
  let id = 0, kontra = 0, took = 0;
  for (const { seed, decisions } of deals) {
    const deal = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), left = decisions.slice();
    while (deal.turn() >= 0) {
      const { planes, mask } = deal.question(), open = [...mask].flatMap((can, move) => (can ? [move] : []));
      let move = open[0];
      if (open.length > 1) {
        const [seen, played] = left.shift(), begun = performance.now();
        assert.equal(sha256(planes), seen, `deal ${seed}: the planes of decision ${decisions.length - left.length}`);
        self.onmessage({ data: { id: ++id, planes, mask } });
        ({ move } = await until(message => message.id === id));
        took += performance.now() - begun;
        assert.equal(move, played, `deal ${seed}: decision ${decisions.length - left.length}, open are ${open}`);
        kontra += move === 57 ? 1 : 0;
      }
      deal.play(move);
    }
    assert.equal(left.length, 0);
    deal.free();
  }
  assert.ok(kontra > 0, 'somebody says Kontra in the sample');
  t.diagnostic(`${id} decisions, ${(took / id).toFixed(1)} ms each`);
});
