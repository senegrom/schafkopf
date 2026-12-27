import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { FILES } from '../network/files.js';
import { unpack } from '../src/lib/network-pack.js';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { networkInNode } from './fixtures/network-in-node.js';

const read = path => readFile(new URL(path, import.meta.url));
/** A file of the network, here or wherever it is hosted. */
const fetched = async ({ url }) => (/^https:/.test(url) ? Buffer.from(await (await fetch(url)).arrayBuffer()) : read(`../${url}`));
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

test('the files of the network are those on its list, which says too what travels of them', async () => {
  for (const listed of Object.values(FILES)) {
    const file = await fetched(listed);
    assert.deepEqual([file.length, sha256(file)], [listed.bytes, listed.sha256], listed.url);
    assert.ok(Math.abs(gzipSync(file).length / listed.travels - 1) < .02, `${listed.url} travels with ${listed.travels} bytes`);
  }
});

test('the runtime is of the same release as the JavaScript that calls it, and the licence says where its sources are and what else is in it', async () => {
  const { version } = JSON.parse(await read('../node_modules/onnxruntime-web/package.json')), { dependencies } = JSON.parse(await read('../package.json'));
  const runtime = await fetched(FILES.runtime), licence = (await read('../public/LICENSE.txt')).toString();
  assert.ok(runtime.includes(`\0${version}\0`), `the runtime is not of ${version}`);
  assert.equal(dependencies['onnxruntime-web'], version, 'pinned, since a newer one would not fit');
  assert.ok(licence.includes(`https://github.com/microsoft/onnxruntime/tree/v${version}\n`));
  // What gives each away inside the runtime, and what the licence has to say of it.
  for (const [trace, notice] of [['Eigen', /^ {2}- Eigen, .*:\n {4}https:\/\/gitlab\.com\/libeigen\/eigen\/-\/tree\/[0-9a-f]{40}$/m], ['\0Result not representable\0Not a tty\0', /^ {2}- musl, .*: Copyright \(c\) 2005-2020 Rich\n {4}Felker, et al\.$/m]]) {
    assert.ok(runtime.includes(trace), trace);
    assert.match(licence, notice);
  }
});

test('the worker plays every decision of the recorded deals as the training did, from the same planes', async t => {
  const network = await networkInNode();
  assert.equal(network.said.findLast(message => message.loading !== undefined).loading, 1, 'all of it has come');
  assert.deepEqual(network.said[0], { loading: 0, size: Math.ceil((FILES.network.travels + FILES.runtime.travels) / 1e6) }, 'and before that it was said how much has to');
  const deals = JSON.parse(await read('./fixtures/network-deals.json'));
  let asked = 0, kontra = 0, took = 0;
  for (const { seed, decisions } of deals) {
    const deal = Deal.fresh(RULES, 0, Math.floor(seed / 2 ** 32), seed % 2 ** 32), left = [...decisions];
    while (deal.turn() >= 0) {
      const { planes, mask } = deal.question(), open = [...mask].flatMap((can, move) => (can ? [move] : []));
      let [move] = open;
      // A move with nothing to choose is not in the sample.
      if (open.length > 1) {
        const [seen, played] = left.shift(), which = `deal ${seed}, decision ${decisions.length - left.length}`, begun = performance.now();
        assert.equal(sha256(planes), seen, `${which}: the planes`);
        move = await network.ask(deal);
        took += performance.now() - begun;
        asked++;
        assert.equal(move, played, `${which}, open are ${open}`);
        kontra += move === 57 ? 1 : 0;
      }
      deal.play(move);
    }
    assert.equal(left.length, 0, `deal ${seed} has no more decisions`);
    deal.free();
  }
  assert.ok(kontra > 0, 'somebody says Kontra in the sample');
  t.diagnostic(`${asked} decisions, ${(took / asked).toFixed(1)} ms each`);
});
