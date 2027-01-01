import assert from 'node:assert/strict';
import test from 'node:test';
import { WayBack } from '../src/lib/way-back.js';

/** A window as far as its history goes. As in a browser a step back comes later than it was asked for (`settle`), and a new entry takes the place of those ahead. */
function browser(entries = [null], at = entries.length - 1) {
  const heard = new Set(), waiting = [];
  const go = by => { if (entries[at + by] === undefined) return; at += by; for (const listener of heard) listener({ state: entries[at] }); };
  return {
    history: { get state() { return entries[at]; }, pushState(state) { entries = [...entries.slice(0, at + 1), state]; at++; }, go(by) { assert.ok(by < 0); waiting.push(by); } },
    addEventListener: (type, listener) => { assert.equal(type, 'popstate'); heard.add(listener); }, removeEventListener: (type, listener) => { heard.delete(listener); },
    settle() { while (waiting.length) go(waiting.shift()); }, press(by) { this.settle(); go(by); this.settle(); },
    get listeners() { return heard.size; }, get where() { return [at, entries.length]; },
  };
}
/** A way back in such a window. What is opened there by a name has that among `backs` once somebody has gone back over it. */
function opened(...given) {
  const view = browser(...given), backs = [], way = new WayBack(view);
  return { view, backs, way, open: (name = 'review') => way.open(() => backs.push(name)) };
}

test('the way back closes what is open, and the next one leaves the game', () => {
  const { view, backs, open } = opened(['elsewhere', null]);
  open();
  assert.deepEqual([view.where, backs], [[2, 3], []]);
  view.press(-1);
  assert.deepEqual([view.where, backs], [[1, 3], ['review']]);
  view.press(-1);
  assert.deepEqual([view.history.state, backs.length], ['elsewhere', 1]);
});

test('left by a button it takes its entry away, and says nothing', () => {
  const { view, backs, way, open } = opened(['elsewhere', null]);
  open();
  way.close();
  view.settle();
  assert.deepEqual([view.where[0], backs], [1, []]);
  view.press(-1);
  assert.equal(view.history.state, 'elsewhere', 'one press is enough');
});

test('what is opened over something else is closed first, by the way back or by a button, and what lies under it stays', () => {
  const { view, backs, way, open } = opened(['elsewhere', null]);
  open();
  open('marks');
  view.press(-1);
  assert.deepEqual([view.where[0], backs], [2, ['marks']]);
  open('marks');
  way.close();
  view.settle();
  assert.deepEqual([view.where[0], backs], [2, ['marks']], 'the review is still there');
  view.press(-1);
  assert.deepEqual([view.where[0], backs], [1, ['marks', 'review']]);
  // Somebody goes back over both at once, as from the browser's own list, and the upper one is told first.
  open();
  open('marks');
  view.press(-2);
  assert.deepEqual([view.where[0], backs.slice(2)], [1, ['marks', 'review']]);
});

test('all of it is closed at once, and nothing is closed twice', () => {
  const { view, backs, way, open } = opened(['elsewhere', null]);
  way.close();
  way.close(0);
  open();
  open('marks');
  way.close(0);
  way.close(0);
  way.close();
  view.settle();
  assert.deepEqual([view.where[0], backs], [1, []]);
});

test('what lies over a list goes at once, with all that is over that, and the list stays and has its own step back', () => {
  const { view, backs, way, open } = opened(['elsewhere', null]);
  for (const name of ['list', 'review', 'marks']) open(name);
  way.close(1);
  view.settle();
  assert.deepEqual([view.where[0], backs], [2, []]);
  way.close(1);
  view.settle();
  assert.deepEqual([view.where[0], backs], [2, []], 'there was nothing more over it');
  view.press(-1);
  assert.deepEqual([view.where[0], backs], [1, ['list']]);
});

test('opened again before the last entry is gone it stays open, and is closed by one press', () => {
  const { view, backs, way, open } = opened();
  open();
  way.close();
  open();
  view.settle();
  assert.deepEqual(backs, []);
  view.press(-1);
  assert.deepEqual([view.where[0], backs.length], [0, 1]);
});

test('entries that are left over from before the page was loaded again go at once, and so does one to which somebody goes forward', () => {
  const stale = browser(), first = new WayBack(stale);
  first.open(() => {});
  first.open(() => {});
  first.dispose();
  assert.deepEqual([stale.listeners, stale.where], [0, [2, 3]]);
  const backs = [], way = new WayBack(stale);
  stale.settle();
  assert.deepEqual([stale.where[0], backs], [0, []]);
  way.open(() => backs.push(true));
  stale.press(-1);
  stale.press(1);
  assert.deepEqual([stale.where[0], backs.length], [0, 1], 'nothing is open there');
});
