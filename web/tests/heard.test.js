import test from 'node:test';
import assert from 'node:assert/strict';
import { heard } from '../src/lib/heard.js';

const seat = (name, more = {}) => ({ name, words: '', card: null, ...more });
const picture = (seats = {}, more = {}) => ({ line: '', large: '', seats: ['Du', 'Resi', 'Sepp', 'Toni'].map((name, place) => seat(name, seats[place])), ...more });

test('what somebody says or plays is heard once, in the order of the table and with whose turn it is at the end', () => {
  const first = picture({ 1: { words: 'Ich spiele' } });
  assert.equal(heard(null, first), 'Resi: Ich spiele.');
  const second = picture({ 1: { words: 'Ich spiele' }, 2: { words: 'Weiter' } }, { line: 'Spielst du?' });
  assert.equal(heard(first, second), 'Sepp: Weiter. Spielst du?');
  assert.equal(heard(second, second), '');
});

test('a question that is asked once more is heard once more, with the card that has come', () => {
  const asked = more => picture({ 1: more }, { line: 'Kontra?', wide: true });
  assert.equal(heard(asked({ words: 'Mit der Gras-Sau' }), asked({ card: 12 }), [12]), 'Resi: Gras-Ober, Trumpf. Kontra?');
  assert.equal(heard(asked({ card: 12 }), asked({ card: 12 }), [12]), '');
});

test('a card is named, as a trump if it is one, and silent when it goes', () => {
  const lies = picture({ 1: { card: 12 }, 2: { card: 0 } });
  assert.equal(heard(picture(), lies, [12]), 'Resi: Gras-Ober, Trumpf. Sepp: Eichel-Sieben.');
  assert.equal(heard(lies, picture()), '');
});

test('the words across the table are heard, and a line that goes is not', () => {
  assert.equal(heard(picture({}, { line: 'Du bist dran' }), picture({}, { large: 'Zusammengeworfen' })), 'Zusammengeworfen');
});
