import test from 'node:test';
import assert from 'node:assert/strict';
import { ScreenOn } from '../src/lib/screen-on.js';
import { settled } from './fixtures/clock.js';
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

test('the phone is kept from going dark once, however often it is asked and however fast that changes, and is let go for good', async () => {
  const given = new Set();
  let asked = 0;
  const screenOn = new ScreenOn({ wakeLock: { async request() {
    asked += 1;
    const lock = Object.assign(new EventTarget(), { async release() { given.delete(lock); lock.dispatchEvent(new Event('release')); } });
    given.add(lock);
    return lock;
  } } });
  for (const does of ['touch', 'touch', 'stop', 'touch']) screenOn[does]();
  await settled();
  screenOn.touch();
  assert.deepEqual([asked, given.size], [2, 1]);
  // The browser takes it back as nobody sees the page, and the next touch asks anew.
  for (const lock of given) await lock.release();
  screenOn.touch();
  await settled();
  assert.deepEqual([asked, given.size], [3, 1]);
  screenOn.stop();
  await settled();
  assert.equal(given.size, 0);
  for (const device of [undefined, {}]) { const without = new ScreenOn(device); without.touch(); await settled(); without.touch(); without.stop(); }
});
