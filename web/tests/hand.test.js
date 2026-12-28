import test from 'node:test';
import assert from 'node:assert/strict';
import { places } from '../src/lib/hand.js';

const cards = names => names.split(' ').map(name => 'EGHS'.indexOf(name[0]) * 8 + ['7', '8', '9', 'U', 'O', 'K', '10', 'A'].indexOf(name.slice(1)));
const RUFSPIEL = cards('EO GO HO SO EU GU HU SU HA H10 HK H9 H8 H7');
const HAND = cards('EO HO GU SU H10 H8 G10 S9');

test('a card that lies on the table keeps its place in the hand, wherever it stood', () => {
  for (const played of HAND) {
    const left = HAND.filter(card => card !== played), gap = left.filter(card => RUFSPIEL.includes(card)).length;
    assert.deepEqual(places(left, gap, RUFSPIEL, played), { slots: HAND, gap: 6 });
  }
});

test('in a Wenz an Ober keeps the place of its suit, between Koenig and Neun', () => {
  const wenz = cards('EU GU HU SU'), hand = cards('GU HA HK HO H9 S7');
  assert.deepEqual(places(cards('GU HA HK H9 S7'), 1, wenz, cards('HO')[0]), { slots: hand, gap: 1 });
});

test('without a card on the table the hand is as it is', () => {
  assert.deepEqual(places(HAND, 6, [], null), { slots: HAND, gap: 6 });
  assert.deepEqual(places([], 0, RUFSPIEL, HAND[0]), { slots: [HAND[0]], gap: 1 });
});
