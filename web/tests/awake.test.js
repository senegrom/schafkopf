import test from 'node:test';
import assert from 'node:assert/strict';
import { suspendable } from './fixtures/suspended-page.js';

// The clock that counts only the time the page is awake (awake.js), on a page
// whose time the test moves: `pass` awake, `away` suspended.

test('a deadline starts again after an absence, in the middle or at its end, and is over once', () => {
  const page = suspendable(), over = [];
  page.deadline(20000, () => over.push('over'));
  page.pass(15000); page.away(3600000);
  page.pass(19000); assert.deepEqual(over, []);
  page.away(3600000);
  page.pass(19000); assert.deepEqual(over, []);
  page.pass(1000); assert.deepEqual(over, ['over']);
  page.pass(60000); assert.deepEqual(over, ['over']);
});

test('timers that come a little late, as in a busy page, are no absence', () => {
  const page = suspendable({ late: 900 }), over = [];
  page.deadline(20000, () => over.push('over'));
  page.pass(40000);
  assert.deepEqual(over, ['over']);
});
