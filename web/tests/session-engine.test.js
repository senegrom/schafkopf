import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RULES } from '../src/lib/settings.js';
import init, { Deal } from '../src/wasm/schafkopf.js';
import { clockFor } from './fixtures/clock.js';
import { assertReloads, chance, doubles } from './fixtures/evening.js';
import { walk } from './fixtures/walk.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

const EVENINGS = Number(process.env.EVENINGS ?? 60);

test('the session plays with the built engine as it does with the made-up deal', async t => {
  const clock = clockFor(t), seen = {};
  for (let evening = 1; evening <= EVENINGS; evening += 1) {
    await walk(clock, evening, seen, Deal).catch(error => { throw new Error(`evening ${evening}`, { cause: error }); });
    assert.equal(clock.timers, 0, `evening ${evening} leaves nothing behind`);
  }
  const rare = ['selbst', 'haette', 'kontra', 're', 'tout', 'full', 'bill', 'thrown', 'conflict', 'reload', 'silence'];
  assert.deepEqual(rare.filter(what => !seen[what]), [], `the walk has been everywhere: ${JSON.stringify(seen)}`);
});

test('a page loaded again in any picture shows that picture', async t => {
  const clock = clockFor(t), plain = deal => deal.plain(0.4);
  for (const seed of [3, 4, 5]) {
    const seen = await assertReloads(clock, { players: [null, plain, doubles, plain], random: chance(seed), Deal });
    assert.deepEqual(seen, ['bill -> full', 'play -> full', 'play -> named', 'say -> dealt']);
  }
});

test('the rules of the page leave out what it has no words for', () => {
  assert.deepEqual([RULES.farbwenz, RULES.geier, RULES.klopfen], [false, false, false]);
});
