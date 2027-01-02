/** The list of earlier deals as it is drawn: its rows, which of them it shows, and the averages, by hand. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { TWELVE, THROWN } from '../gallery/reviews.js';
import { earlierOf } from '../src/lib/earlier.js';

const loose = words => words.replaceAll('\u00a0', ' '), GRAS = TWELVE.over, won = { side: [0, 3], points: [71, 49], paid: [40] };
/** A deal in the list, in which your cards have cost so much; null while nobody knows that. */
const listed = (nth, cost, { tipped = false, paid = 40, over = GRAS, sum = cost === null ? null : { cost, isTold: true, same: 7, judged: 8 }, ...more } = {}) =>
  ({ key: `deal ${nth}`, kept: { deal: 100 - nth, seat: 0, cards: [], moves: [], paid, tipped, found: null }, over, bill: won, decided: true, sum, ...more });
const draw = (all, more, costs = 0) => earlierOf({ all, only: false, round: null, isLost: false, top: 0, ...more }, costs), lineOf = all => loose(draw(all).line);
const many = (costs, more) => costs.map((cost, nth) => listed(nth, cost, more));

test('the average is that of the last twenty deals beside all before them, and begins with ten, as do those before', () => {
  const last = [12, 0, 3, 0, 0, 8, 21, 2, 0, 4, 0, 0, 6, 15, 0, 2, 9, 0, 30, 5], before = [10, 0, 7, 20, 3, 0, 14, 9, 2, 30];
  // 117 in twenty deals, and 95 in ten.
  assert.deepEqual([last, before].map(costs => costs.reduce((sum, cost) => sum + cost)), [117, 95]);
  assert.equal(lineOf(many([...last, ...before])), 'Letzte 20 Spiele: im Schnitt 6 Punkte verschenkt, davor 10.');
  assert.equal(lineOf(many([...last, ...before.slice(1)])), 'Letzte 20 Spiele: im Schnitt 6 Punkte verschenkt.');
  // 105 in eleven.
  assert.equal(lineOf(many([...last, ...before, 10])), 'Letzte 20 Spiele: im Schnitt 6 Punkte verschenkt, davor 10.');
  assert.equal(lineOf(many(last.slice(0, 10))), 'Letzte 10 Spiele: im Schnitt 5 Punkte verschenkt.');
  assert.equal(lineOf(many([...last.slice(0, 8), null])), 'Deinen Schnitt gibt es ab 10 nachgerechneten Spielen.');
  assert.equal(lineOf(many(Array(40).fill(0))), 'Letzte 20 Spiele: im Schnitt nichts verschenkt, davor nichts.');
  assert.equal(lineOf(many([2, 2, 2, ...Array(17).fill(0), 9, ...Array(19).fill(0)])), 'Letzte 20 Spiele: im Schnitt fast nichts verschenkt, davor auch.');
  assert.equal(lineOf(many([2, 2, 2, ...Array(17).fill(0), 60, 60, ...Array(18).fill(0)])), 'Letzte 20 Spiele: im Schnitt fast nichts verschenkt, davor 6.');
  assert.equal(lineOf(many(Array(10).fill(1))), 'Letzte 10 Spiele: im Schnitt 1 Punkt verschenkt.');
});

test('only a deal without tips has a part in it that the KI has judged whole; one in which only the price of a word is not known counts with what the cards have cost', () => {
  const ten = many(Array(10).fill(8)), says = 'Letzte 10 Spiele: im Schnitt 8 Punkte verschenkt.';
  assert.equal(lineOf([listed(10, 300, { tipped: true }), listed(11, null), ...ten]), says);
  const unknown = { cost: null, isTold: false, same: 1, judged: 1 }, word = { cost: 0, isTold: false, same: 6, judged: 8 };
  assert.equal(lineOf([listed(12, null, { over: THROWN.over, bill: null, sum: unknown }), ...ten]), says);
  assert.equal(lineOf([...Array.from({ length: 10 }, (_, nth) => listed(20 + nth, 0, { sum: word })), ...ten]), 'Letzte 20 Spiele: im Schnitt 4 Punkte verschenkt.');
  assert.equal(lineOf([listed(13, 4, { tipped: true }), listed(14, null), ...ten.slice(2)]), 'Deinen Schnitt gibt es ab 10 nachgerechneten Spielen ohne Tipps.');
  assert.equal(lineOf(ten.map(one => ({ ...one, kept: { ...one.kept, tipped: true } }))), 'Spiele mit Tipps zählen hier nicht.');
});

test('where the KI has looked at enough deals, or at all, and too few of them have a sum, it says how many are still missing, and not that ten have to be looked at', () => {
  const thrown = nth => listed(nth, null, { over: THROWN.over, bill: null, sum: { cost: null, isTold: false, same: 1, judged: 1 } }), [nine, eight, two] = [9, 8, 2].map(count => many(Array(count).fill(3)));
  assert.equal(lineOf([thrown(20), ...nine, thrown(21)]), 'Für deinen Schnitt fehlt noch 1 Spiel.');
  assert.equal(lineOf([thrown(20), ...eight, thrown(21), thrown(22)]), 'Für deinen Schnitt fehlen noch 2 Spiele.');
  assert.equal(draw([thrown(20), ...eight, thrown(21)]).done.replaceAll('\u00a0', ' '), 'Alles nachgerechnet. Für deinen Schnitt fehlen noch 2 Spiele.');
  // The next deal is played, and nobody has looked at that one yet.
  assert.equal(lineOf([listed(30, null), thrown(20), ...eight, thrown(21)]), 'Für deinen Schnitt fehlen noch 2 Spiele.');
  assert.equal(lineOf([listed(30, null), ...eight, thrown(21)]), 'Deinen Schnitt gibt es ab 10 nachgerechneten Spielen.');
  // A Sie leaves nothing to look at.
  assert.equal(lineOf([listed(31, null, { decided: false }), ...two]), 'Für deinen Schnitt fehlen noch 8 Spiele.');
  assert.equal(lineOf([listed(32, 5, { tipped: true }), ...two]), 'Für deinen Schnitt fehlen noch 8 Spiele ohne Tipps.');
  // What is left of those with tips changes nothing here.
  assert.equal(lineOf([listed(33, null, { tipped: true }), ...two]), 'Für deinen Schnitt fehlen noch 8 Spiele ohne Tipps.');
});

test('a row says who played what, what that brought you and what you gave away, and what the look back has in its place', () => {
  const rows = [
    listed(0, 12), listed(1, 0, { paid: -50 }), listed(2, null), listed(3, 0, { sum: { cost: 0, isTold: false, same: 5, judged: 8 }, tipped: true, paid: 0 }), listed(4, null, { over: THROWN.over, bill: null, sum: { cost: null, isTold: false, same: 1, judged: 1 }, paid: 0 }),
    listed(5, null, { over: { ...GRAS, declarer: 1, game: { kind: 'sie', suit: null, tout: false } }, decided: false, paid: -520 }), listed(6, null, { over: null, bill: null, decided: false }), listed(7, null, { over: { ...GRAS, declarer: 0, game: { kind: 'solo', suit: 2, tout: true } } }),
  ], { rows: drawn } = draw(rows, { round: { nth: 1, of: 2, key: 'deal 7', part: null } });
  assert.deepEqual(drawn.map(({ number, played, says, tipped, paid, cost, opens }) => [number, played, says, tipped, paid, cost, opens]), [
    ['100', 'Resi, Gras-Sau', '', false, '+40', '−12', true], ['99', 'Resi, Gras-Sau', '', false, '−50', '0', true], ['98', 'Resi, Gras-Sau', '', false, '+40', '–', true], ['97', 'Resi, Gras-Sau', '5 von 8 wie die KI', true, '0', '', true],
    ['96', 'Zusammen\u00adgeworfen', '1 von 1 wie die KI', false, '0', '', true], ['95', 'Resi, Sie', 'nichts zu entscheiden', false, '−520', '', false], ['94', 'nicht mehr lesbar', '', false, '+40', '', false], ['93', 'Du, Herz-Solo-Tout', '', false, '+40', '…', true],
  ]);
  assert.deepEqual(drawn.map(({ spoken }) => loose(spoken)), [
    'Spiel 100, Resi, Gras-Sau, plus 40, 12 Punkte verschenkt', 'Spiel 99, Resi, Gras-Sau, minus 50, nichts verschenkt', 'Spiel 98, Resi, Gras-Sau, plus 40, noch nicht nachgerechnet', 'Spiel 97, Resi, Gras-Sau, mit Tipp, 0, 5 von 8 wie die KI',
    'Spiel 96, Zusammengeworfen, 0, 1 von 1 wie die KI', 'Spiel 95, Resi, Sie, minus 520, nichts zu entscheiden', 'Spiel 94, nicht mehr lesbar, plus 40', 'Spiel 93, Du, Herz-Solo-Tout, plus 40, noch nicht nachgerechnet',
  ]);
  const there = { ...listed(0, 3), kept: { ...listed(0, 3).kept, name: 'x', entries: [], hand: [], told: null } };
  assert.equal(draw([there]).rows[0].played, 'Links, Gras-Sau');
});

test('one sees all of them, or only those in which you gave something away', () => {
  const all = [listed(0, 12), listed(1, 0), listed(2, null), listed(3, 2), listed(4, 0, { sum: { cost: 0, isTold: false, same: 5, judged: 8 } })];
  assert.deepEqual([draw(all).rows.length, draw(all, { only: true }).rows.map(({ cost }) => cost), draw(all, { only: true }).none], [5, ['−12', '−2'], '']);
  // That there is none of these nobody knows before the KI has looked at all of them.
  const given = all => { const { none, rows } = draw(all, { only: true }); return [none, rows.length]; }, sie = listed(5, null, { decided: false });
  assert.deepEqual([[all[1]], [all[1], all[4], sie]].map(given), Array(2).fill(['Bisher nichts verschenkt.', 0]));
  assert.deepEqual([given(all.slice(1, 3)), given([all[2], sie]), given([]), given(all)], [['Noch nicht alles nachgerechnet.', 0], ['Noch nichts nachgerechnet.', 0], ['Noch kein Spiel zu Ende.', 0], ['', 2]]);
  assert.deepEqual([draw([]).line, draw([]).yours], ['', '']);
});

test('how many you have played yourself is told of all in the list, and of these how many you have won', () => {
  const own = { ...GRAS, declarer: 0 }, with_ = { ...GRAS, declarer: 1, partner: 0 };
  assert.equal(draw([listed(0, 0, { over: own }), listed(1, 0, { over: own, paid: -60 }), listed(2, 0, { over: with_ }), listed(3, 0, { over: THROWN.over, bill: null, paid: 0 })]).yours, '2 von 4 selbst gespielt, 1 gewonnen.');
  assert.equal(draw([listed(0, 0)]).yours, '0 von 1 selbst gespielt.');
});

test('the button has the KI go through what is left, says what that loads, and stops it; where nothing is left it is faint', () => {
  const all = [listed(0, 12), listed(1, null)], round = { nth: 2, of: 7, key: 'deal 1', part: null };
  assert.deepEqual(draw(all).press, { words: 'Alle nachrechnen', small: '', faint: false });
  assert.deepEqual(loose(draw(all, {}, 55e6).press.small), 'lädt einmal 55 MB');
  assert.deepEqual([draw(all, { round }, 55e6).press, draw(all, { round }).line], [{ words: 'Halt', small: '', faint: false }, 'Spiel 2 von 7 …']);
  for (const done of [all.slice(0, 1), [listed(0, null, { decided: false })], []]) assert.deepEqual(draw(done, {}, 55e6).press, { words: 'Alle nachrechnen', small: '', faint: true });
  assert.deepEqual([draw(all, { isLost: true }).line, draw(all).done, draw(all.slice(0, 1)).done], ['Die KI ist nicht geladen.', '', 'Alles nachgerechnet. Für deinen Schnitt fehlen noch 9\u00a0Spiele.']);
  // What it would load is told all the while, for the button to keep the room for it.
  assert.deepEqual([{}, { round }, { isLost: true }].map(more => loose(draw(all, more, 55e6).loads)), Array(3).fill('lädt einmal 55 MB'));
  assert.deepEqual([draw(all).loads, draw(all.slice(0, 1), {}, 55e6).loads], ['', '']);
});
