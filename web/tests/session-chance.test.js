import assert from 'node:assert/strict';
import test from 'node:test';
import { clockFor } from './fixtures/clock.js';
import { MadeUpDeal } from './fixtures/made-up-deal.js';
import { walk } from './fixtures/walk.js';

// More of them for a longer look: EVENINGS=5000 node --test tests/session-chance.test.js
const EVENINGS = Number(process.env.EVENINGS ?? 120);

test('in whatever order things happen, the game stays whole and goes on', async t => {
  const clock = clockFor(t), seen = {};
  for (let evening = 1; evening <= EVENINGS; evening += 1) {
    await walk(clock, evening, seen, MadeUpDeal).catch(error => { throw new Error(`evening ${evening}`, { cause: error }); });
    assert.deepEqual([MadeUpDeal.alive, clock.timers], [0, 0], `evening ${evening} leaves nothing behind`);
  }
  if (EVENINGS < 100) return;
  const rare = ['kontra', 're', 'tout', 'kept back', 'conflict', 'reload', 'thrown', 'full', 'bill', 'silence', 'late answer', 'failed answer', 'held answer', 'two windows', 'restart'];
  assert.deepEqual(rare.filter(what => !(seen[what] >= EVENINGS / 20)), [], `the walk has been everywhere: ${JSON.stringify(seen)}`);
});
