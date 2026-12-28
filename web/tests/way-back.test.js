import assert from 'node:assert/strict';
import test from 'node:test';
import { WayBack } from '../src/lib/way-back.js';

/** A window as far as its history goes. As in a browser a step back comes later than it was asked for (`settle`), and a new entry takes the place of those ahead. */
function browser(entries = [null], at = entries.length - 1) {
  const heard = new Set(), waiting = [];
  const go = by => { if (entries[at + by] === undefined) return; at += by; for (const listener of heard) listener({ state: entries[at] }); };
  return {
    history: { get state() { return entries[at]; }, pushState(state) { entries = [...entries.slice(0, at + 1), state]; at++; }, back() { waiting.push(-1); } },
    addEventListener: (type, listener) => { assert.equal(type, 'popstate'); heard.add(listener); }, removeEventListener: (type, listener) => { heard.delete(listener); },
    settle() { while (waiting.length) go(waiting.shift()); }, press(by) { this.settle(); go(by); this.settle(); },
    get listeners() { return heard.size; }, get where() { return [at, entries.length]; },
  };
}
const opened = (...given) => { const view = browser(...given), backs = []; return { view, backs, way: new WayBack(() => backs.push(view.where), view) }; };

test('the way back closes what is open, and the next one leaves the game', () => {
  const { view, backs, way } = opened(['elsewhere', null]);
  way.open();
  assert.deepEqual([view.where, backs], [[2, 3], []]);
  view.press(-1);
  assert.deepEqual([view.where, backs.length], [[1, 3], 1]);
  view.press(-1);
  assert.deepEqual([view.history.state, backs.length], ['elsewhere', 1]);
});

test('left by a button it takes its entry away, and says nothing', () => {
  const { view, backs, way } = opened(['elsewhere', null]);
  way.open();
  way.close();
  view.settle();
  assert.deepEqual([view.where[0], backs], [1, []]);
  view.press(-1);
  assert.equal(view.history.state, 'elsewhere', 'one press is enough');
});

test('opened or closed twice it is so once', () => {
  const { view, backs, way } = opened();
  way.close();
  way.open();
  way.open();
  assert.deepEqual(view.where, [1, 2]);
  way.close();
  way.close();
  view.settle();
  assert.deepEqual([view.where[0], backs], [0, []]);
});

test('opened again before the last entry is gone it stays open, and is closed by one press', () => {
  const { view, backs, way } = opened();
  way.open();
  way.close();
  way.open();
  view.settle();
  assert.deepEqual(backs, []);
  view.press(-1);
  assert.deepEqual([view.where[0], backs.length], [0, 1]);
});

test('an entry that is left over from before the page was loaded again goes at once, and so does one to which somebody goes forward', () => {
  const stale = browser(), first = new WayBack(() => {}, stale);
  first.open();
  first.dispose();
  assert.equal(stale.listeners, 0);
  const backs = [], way = new WayBack(() => backs.push(true), stale);
  stale.settle();
  assert.deepEqual([stale.where[0], backs], [0, []]);
  way.open();
  stale.press(-1);
  stale.press(1);
  assert.deepEqual([stale.where[0], backs.length], [0, 1], 'nothing is open there');
});
