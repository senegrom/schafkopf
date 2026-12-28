/** Which tips are held back, by what was measured of the network that would give them. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { FILES } from '../network/files.js';
import { CUSTOMS } from '../scripts/help-positions.mjs';
import { asModule } from '../scripts/measure-help.mjs';
import { NAMED_ANYHOW } from '../src/lib/customs.js';
import { errsTooOften, isHeldBack, worseIn, worseOf } from '../src/lib/measured.js';
import { MEASURED } from '../src/lib/measurements.js';

/** All that a tip can break: the customs, and what is held against the other answer because there is none. */
const KINDS = [...CUSTOMS, 'says Re', 'says no to Re', 'says Tout', 'says no to Tout', NAMED_ANYHOW], won = tricks => ({ won: [tricks, 0, 0, 0] });

test('whatever a tip can break has its numbers for both networks of the page, and which are held back follows from these alone', () => {
  for (const name of ['network', 'large']) {
    const own = MEASURED[FILES[name].sha256.slice(0, 12)];
    assert.deepEqual(Object.keys(own).toSorted(), KINDS.toSorted(), name);
    for (const [kind, { play, positions }] of Object.entries(own)) {
      assert.ok(play === null || play.length === 3 && play.every(Number.isFinite) && play[1] >= 0 && Number.isInteger(play[2]) && play[2] > 1, `${name}, ${kind}: ${play}`);
      assert.ok(positions.every(numbers => numbers.length === 2 && numbers.every(Number.isFinite) && numbers[1] >= 0), `${name}, ${kind}: ${positions}`);
    }
    assert.deepEqual(worseIn(name), KINDS.filter(kind => isHeldBack(own[kind])).toSorted((a, b) => Object.keys(own).indexOf(a) - Object.keys(own).indexOf(b)), name);
    assert.deepEqual(worseIn(name), worseOf(FILES[name].sha256), name);
  }
  assert.equal(readFileSync(new URL('../src/lib/measurements.js', import.meta.url), 'utf8'), asModule(MEASURED), 'nobody has written into them by hand');
  assert.equal(worseOf('0'.repeat(64)), null);
  assert.equal(worseOf('constructor'.padEnd(64, '0')), null);
});

test('whole deals hold a tip back, or clear it, where they tell by two errors; else one position does; and where much may be lost for all that is known there is none', () => {
  const held = (play, ...positions) => isHeldBack({ play, positions });
  assert.deepEqual([held([-5, 2, 90]), held([-5, 2, 90], [8, 1])], [true, true], 'worse, whatever the positions say');
  assert.deepEqual([held([5, 2, 90]), held([5, 2, 90], [-8, 1])], [false, false], 'better, whatever they say');
  // As with the large network's own cards on a sure trick of its side: 1.5 errors better in whole deals, and 7 worse in a position.
  assert.deepEqual([held([4.86, 3.26, 144], [-5.86, .82]), held([4.86, 3.26, 144], [-1.5, .82]), held([4.86, 3.26, 144])], [true, false, false]);
  assert.deepEqual([held([-1, 1.4, 400]), held([-1, 1.4, 400], [2, 1], [-3, 1])], [false, true], 'one of several is enough');
  assert.deepEqual([held([-1.88, 10.16, 64]), held([-1, 2.1, 300]), held([-.9, 2, 300]), held([1.88, 10.16, 64]), held([18, 23, 32]), held([48, 23, 32])], [true, true, false, true, true, false], 'whether it may be worse by more than five points, for all that is known');
  assert.equal(held(null), true, 'what hardly ever came up');
  assert.equal(held(null, [3, 1]), true);
  assert.deepEqual([held([0, 0, 40]), held([-20, 0, 2])], [false, true]);
});

test('a tip is held back where it breaks one of these customs, in what is said and in the first four tricks, and against any custom where nothing was measured', () => {
  const held = (breaks, worse, tricks = 0) => errsTooOften(breaks, worse, won(tricks));
  assert.deepEqual([held(['smears'], ['smears', 'seeks']), held(['calls', 'seeks'], ['smears', 'seeks']), held(['calls'], ['smears', 'seeks']), held([], ['smears'])], [true, true, false, false]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7].map(tricks => held(['smears'], ['smears'], tricks)), [true, true, true, true, false, false, false]);
  assert.deepEqual([held(['calls'], null), held([], null), held(['calls'], null, 4)], [true, false, false]);
  assert.equal(errsTooOften(['smears'], ['smears'], { won: [1, 1, 1, 1] }), false, 'whoever has them');
});
