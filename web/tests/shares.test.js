import assert from 'node:assert/strict';
import test from 'node:test';
import { isNear, shares } from '../src/lib/shares.js';
import { chance } from './fixtures/evening.js';

const MOVES = 59;
const mask = (...open) => Uint8Array.from({ length: MOVES }, (_, move) => Number(open.includes(move)));
/** What the network says of some moves, and `others` of the rest. */
const ratings = (numbers, others = -Infinity) => Float32Array.from({ length: MOVES }, (_, move) => numbers[move] ?? others);
const near = (found, wanted) => assert.ok(found.length === wanted.length && found.every(({ part }, at) => Math.abs(part - wanted[at]) < 1e-6), JSON.stringify([found, wanted]));

test('the open moves share a whole, the largest part first, and a closed one has none of it, whatever the network says of it', () => {
  const said = { 3: Math.log(.35), 7: Math.log(.57), 12: Math.log(.08) };
  for (const others of [-Infinity, 0, 99]) {
    const found = shares(ratings(said, others), mask(3, 7, 12));
    assert.deepEqual(found.map(({ move }) => move), [7, 3, 12]);
    near(found, [.57, .35, .08]);
  }
});

test('only the distances count, so that no number is too large or too small', () => {
  for (const more of [1000, -1000]) near(shares(ratings({ 0: more + 1, 32: more }), mask(0, 32)), [.7310586, .2689414]);
  assert.deepEqual(shares(ratings({ 32: -400, 33: 400 }), mask(32, 33)), [{ move: 33, part: 1 }, { move: 32, part: 0 }]);
  assert.deepEqual(shares(ratings({ 5: -7 }), mask(5)), [{ move: 5, part: 1 }]);
});

test('the first is the move that the network plays, and of two alike the one with the lower number, as in the training', () => {
  assert.deepEqual(shares(ratings({ 9: 2, 4: 2, 30: 2, 1: 1 }), mask(1, 4, 9, 30)).map(({ move }) => move), [4, 9, 30, 1]);
  const random = chance(5);
  for (let round = 0; round < 500; round += 1) {
    const open = mask(...Array.from({ length: 1 + Math.floor(random() * 12) }, () => Math.floor(random() * MOVES)));
    // In tenths, so that some are alike, and also so close that their parts are.
    const numbers = Float32Array.from({ length: MOVES }, () => (round % 2 ? Math.floor(random() * 10) / 10 : random() * 1e-20));
    const found = shares(numbers, open), best = [...open.keys()].filter(move => open[move]).reduce((best, move) => (numbers[move] > numbers[best] ? move : best));
    assert.equal(found[0].move, best);
    assert.deepEqual(found.map(({ move }) => move).toSorted((a, b) => a - b), [...open.keys()].filter(move => open[move]));
    assert.ok(Math.abs(found.reduce((sum, { part }) => sum + part, 0) - 1) < 1e-9);
    assert.ok(found.every(({ part }, at) => part >= 0 && (at === 0 || part <= found[at - 1].part)));
  }
});

test('numbers that are none are no answer', () => {
  for (const [said, open] of [[{ 3: NaN, 4: 1 }, [3, 4]], [{}, [3, 4]], [{ 3: Infinity }, [3, 4]], [{ 3: 1 }, []]]) assert.throws(() => shares(ratings(said), mask(...open)), /no open move/);
  assert.throws(() => shares(new Float32Array(0), mask(3, 4)), /no open move/);
});

test('a second choice is nearly as good if it is at most ten hundredths behind, as they are written', () => {
  const asShares = parts => parts.map((part, move) => ({ move, part }));
  assert.deepEqual([[.45, .35, .2], [.454, .346, .2], [.55, .45], [.46, .35, .19], [.9, .1], [1]].map(parts => isNear(asShares(parts))), [true, true, true, false, false, false]);
});
