import assert from 'node:assert/strict';
import test from 'node:test';
import { markStart, wasCutOff } from '../src/lib/heavy-start.js';
import { browser } from './fixtures/storage.js';

test('a start that was marked and never ended is known at the next one, until it is let go of', () => {
  const site = browser(), page = site.window();
  assert.equal(wasCutOff(page), false);
  markStart(page, true);
  // The page is closed here, and opened again.
  const next = site.window();
  assert.equal(wasCutOff(next), true);
  markStart(next, false);
  assert.deepEqual([wasCutOff(next), site.records.size], [false, 0]);
});

test('a browser that keeps nothing has no mark, and nothing breaks', () => {
  const refuses = () => { throw new DOMException('Denied.', 'SecurityError'); };
  for (const storage of [null, { getItem: refuses, setItem: refuses, removeItem: refuses }]) {
    for (const isStarting of [true, false]) markStart(storage, isStarting);
    assert.equal(wasCutOff(storage), false);
  }
});
