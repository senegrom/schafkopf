import assert from 'node:assert/strict';
import test from 'node:test';
import { clockFor } from './fixtures/clock.js';
import { MadeUpDeal } from './fixtures/made-up-deal.js';
import { walk } from './fixtures/walk.js';

// More of them for a longer look: EVENINGS=5000 node --test tests/session-chance.test.js
const EVENINGS = Number(process.env.EVENINGS ?? 200);

test('in whatever order things happen, the game stays whole and goes on', async t => {
  const seen = {};
  for (let evening = 1; evening <= EVENINGS; evening += 1) {
    const clock = clockFor(t), errors = t.mock.method(console, 'error', () => {});
    await walk(clock, evening, seen, MadeUpDeal).catch(error => { throw new Error(`evening ${evening}`, { cause: error }); });
    assert.deepEqual([MadeUpDeal.alive, clock.timers], [0, 0], `evening ${evening} leaves nothing behind`);
    assert.ok(errors.mock.calls.every(({ arguments: [error] }) => error.message === 'lost'), 'nothing goes wrong but what the walk has made up');
    // The clock notes every call, which would fill the memory in the end, and only this lets go of it.
    t.mock.reset();
  }
  if (EVENINGS < 100) return;
  const rare = ['kontra', 're', 'tout', 'kept back', 'conflict', 'reload', 'thrown', 'full', 'bill', 'silence', 'late answer', 'failed answer', 'held answer', 'two windows', 'restart',
    'warned', 'warned before the word', 'behind a tip', ...['there', 'quiet', 'being weighed', 'asked', 'loading', 'failed', 'late', 'passed', 'broken', 'single', 'turn', 'over the last trick', 'followed'].map(what => `tip ${what}`), 'wish', 'sleep', 'other opponents',
    ...['choose', 'time', 'restart', 'reload', 'conflict', 'tips'].map(what => `taken back: ${what}`),
    'review', 'review of a deal thrown in', 'review once more', 'another deal', ...['same', 'other', 'far', 'passed', 'tout'].map(what => `like ${what}`), 'left out', 'slow KI', 'being weighed', 'weighed', 'it has cost something', 'too long', 'not counted', 'sleep over a review', 'reload over a review',
    'other opponents under a review', 'no room', ...['back', 'look', 'reload', 'conflict'].map(what => `review taken back: ${what}`)];
  assert.deepEqual(rare.filter(what => !(seen[what] >= EVENINGS / 40)), [], `the walk has been everywhere: ${JSON.stringify(seen)}`);
});
