/** Which tips are held back, by what was measured of the network that would give them. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { FILES } from '../network/files.js';
import { POSITIONS } from '../scripts/help-positions.mjs';
import { errsTooOften, worseIn, worseOf } from '../src/lib/measured.js';

const KINDS = new Set(POSITIONS.map(({ kind }) => kind)), won = tricks => ({ won: [tricks, 0, 0, 0] });

test('what a network of the page breaks to its harm are customs that there are, and one that was not measured has no such list', () => {
  for (const name of ['network', 'large']) {
    const worse = worseIn(name);
    assert.deepEqual(worse, worseOf(FILES[name].sha256), name);
    if (!worse) continue;
    assert.ok(worse.length && worse.every(kind => KINDS.has(kind)) && new Set(worse).size === worse.length, `${name}: ${worse}`);
  }
  assert.equal(worseOf('0'.repeat(64)), null);
  assert.equal(worseOf('constructor'.padEnd(64, '0')), null);
});

test('a tip is held back where it breaks one of these customs, in what is said and in the first four tricks, and against any custom where nothing was measured', () => {
  const held = (breaks, worse, tricks = 0) => errsTooOften(breaks, worse, won(tricks));
  assert.deepEqual([held(['smears'], ['smears', 'seeks']), held(['calls', 'seeks'], ['smears', 'seeks']), held(['calls'], ['smears', 'seeks']), held([], ['smears'])], [true, true, false, false]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7].map(tricks => held(['smears'], ['smears'], tricks)), [true, true, true, true, false, false, false]);
  assert.deepEqual([held(['calls'], null), held([], null), held(['calls'], null, 4)], [true, false, false]);
  assert.equal(errsTooOften(['smears'], ['smears'], { won: [1, 1, 1, 1] }), false, 'whoever has them');
});
