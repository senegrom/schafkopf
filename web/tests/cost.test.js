import assert from 'node:assert/strict';
import test from 'node:test';
import { costsIn, isUnjudged, isWeighed } from '../src/lib/cost.js';

const one = (trick, less, error = 0) => costsIn(trick, [{ card: 9, less, error }])[9];

test('what is told of a counted point is the part of it that is paid in that trick, in whole points', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(trick => one(trick, 20)), [14, 14, 14, 17, 17, 20]);
  assert.deepEqual([one(1, 10.7), one(1, 10.8), one(6, 7.49), one(6, 7.5)], [7, 8, 7, 8]);
});

test('a card has cost something only from two points on, and where what was counted is one and a half times its error or more', () => {
  assert.deepEqual([one(6, 1.49), one(6, 1.5), one(1, 2.14), one(1, 2.15), one(4, 1.76), one(4, 1.77)], [0, 2, 0, 2, 0, 2], 'two points as they are told');
  assert.deepEqual([one(6, 15, 10), one(6, 14.9, 10), one(1, 15, 10), one(1, 14.9, 10), one(6, 200, 134)], [15, 0, 11, 0, 0], 'by the error of what was counted, and not of what is told');
});

test('no card is ever told to be better than the KI\'s, however sure the counting is of it', () => {
  for (const less of [-.1, -3, -40, -500]) for (const error of [0, 1, 100]) for (const trick of [1, 4, 6]) assert.equal(Object.is(one(trick, less, error), 0), true, `${less} +- ${error}`);
  assert.deepEqual(costsIn(1, [{ card: 3, less: 30, error: 1 }, { card: 5, less: -30, error: 1 }, { card: 31, less: 0, error: 0 }]), { 3: 21, 5: 0, 31: 0 }, 'and each card has its own');
});

test('it can be known from the second trick on, and never of a word', () => {
  assert.deepEqual([null, 0, 1, 2, 3, 4, 5, 6].map(isWeighed), [false, false, true, true, true, true, true, true]);
});

test('a step is not judged as long as something is to come that changes what is told of your own card', () => {
  const step = more => isUnjudged({ asking: false, weighing: false, like: null, ...more });
  assert.deepEqual([step(), step({ asking: true }), step({ like: 'other', weighing: true }), step({ like: 'same', weighing: true }), step({ like: 'far' })], [false, true, true, false, false]);
});
