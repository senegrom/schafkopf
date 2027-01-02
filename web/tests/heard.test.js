import test from 'node:test';
import assert from 'node:assert/strict';
import { heard, heardBack } from '../src/lib/heard.js';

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

test('a card of which you are warned is heard by its name, which the line has no room for, or the same words for two of them would be heard once', () => {
  const lifted = (line, warns = '') => picture({}, { line, warns }), seven = card => lifted('Kostet im Schnitt 7 Punkte', `${card}: Kostet im Schnitt 7 Punkte.`);
  assert.equal(heard(lifted('Nochmal tippen: Herz-Ober'), seven('Herz-Ober')), 'Herz-Ober: Kostet im Schnitt 7 Punkte.');
  assert.deepEqual([heard(seven('Herz-Ober'), seven('Herz-Neun')), heard(seven('Herz-Neun'), seven('Herz-Neun'))], ['Herz-Neun: Kostet im Schnitt 7 Punkte.', '']);
  assert.equal(heard(seven('Herz-Neun'), lifted('Nochmal tippen: Gras-Sau')), 'Nochmal tippen: Gras-Sau');
});

/** The review of a deal at one of its steps, with what is said there; in brackets what only stands in place of something. */
const back = (step, says, { deal = 12, before = 0 } = {}) => ({
  title: `Rückblick, Spiel ${deal}`, columns: [...Array.from({ length: before }, (_, nth) => ({ step: nth })), { step }], at: before, spoken: `${step}. Stich`,
  says: says.map(said => ({ about: said.includes(':') ? said.slice(0, said.indexOf(':') + 1) : '', words: said.replace(/^[^:]*: |[()]/g, ''), known: !said.startsWith('(') })),
});

test('of a review the step that is looked at is told with all that is known of it, and what comes to be known later by itself', () => {
  const first = back(2, ['Herz-Ober: Stich sicher.', '(KI …)', '(Mit offenen Karten …)']);
  assert.equal(heardBack(null, first), '2. Stich. Herz-Ober: Stich sicher.', 'the title is that of the sheet, and heard as it opens');
  const answered = back(2, ['Herz-Ober: Stich sicher.', 'Wie die KI.', '(Mit offenen Karten …)']);
  assert.equal(heardBack(first, answered), 'Wie die KI.');
  assert.equal(heardBack(answered, back(2, ['Herz-Ober: Stich sicher.', 'Wie die KI.', 'Mit offenen Karten die beste.'])), 'Mit offenen Karten die beste.');
  assert.equal(heardBack(answered, answered), '');
  assert.equal(heardBack(back(2, ['(Lädt noch, 41 %)']), back(2, ['(Lädt noch, 42 %)'])), '', 'not every percent on the way');
});

test('what comes to a sentence later than all else is heard by itself, in words that stand alone, and with the sentence as the step is told anew', () => {
  const ki = 'Die KI hätte Herz-Acht gespielt.', more = { words: 'Deine nur, wenn Toni die Eichel-Sau hat.', spoken: 'Deine Karte ist nur besser, wenn Toni die Eichel-Sau hat.' }, known = back(2, [ki]), whole = { ...known, says: [{ ...known.says[0], more }] };
  assert.equal(heardBack(known, whole), more.spoken);
  assert.equal(heardBack(whole, whole), '');
  assert.equal(heardBack(back(3, [ki]), whole), `2. Stich. ${ki} ${more.words}`);
});

test('another step and another deal are told anew, but not a step that has only another place in the strip', () => {
  const second = back(2, ['Wie die KI.']), third = back(3, ['Wie die KI.']);
  assert.equal(heardBack(second, third), '3. Stich. Wie die KI.', 'also where the same is said of both');
  assert.equal(heardBack(second, third, true), 'Wie die KI.', 'where it stands the strip says itself while the keys are on it');
  assert.equal(heardBack(second, back(2, ['Wie die KI.'], { deal: 11 })), 'Rückblick, Spiel 11. 2. Stich. Wie die KI.');
  assert.equal(heardBack(back(2, ['Wie die KI.'], { before: 2 }), back(2, ['Wie die KI.'], { before: 1 })), '', 'a "Nein" before it has gone from the strip');
});
