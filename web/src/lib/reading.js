/** Who the KI thinks holds the cards that are out, fitted to what is certain: nobody gets a card that he cannot have, each card is with one of the three, and each hand is
 * as large as it is. What the large network says of the other hands is a number for each of the three and each card, the next to play first; only the distances between the
 * three of a card count.
 *
 * It has learned from players like itself. How the cards of others lie it takes for clearer than it is, so what is shown of that is held back by as much as was measured in
 * whole deals (scripts/measure-reading.mjs): then of a hundred cards that it gives somebody with 68 in 100 some 68 are with him. */

const CARDS = 32;
/** Rounds of fitting are over once every hand is as large as this close to it, and at the latest after so many. */
const CLOSE = 1e-3, MOST = 2000;

/** By who plays against you: how much of its distances counts, and how much of what comes of that, beside what is certain alone. With real cards nobody has measured it, and
 * there it is held back the most.
 * @type {Record<import('./types.ts').Settings['opponent'], { sharp: number, trust: number }>} */
export const HOLDS = { gross: { sharp: 1, trust: 1 }, klein: { sharp: .7, trust: 1 }, einfach: { sharp: .6, trust: .9 } };

/** How likely each card is with each of the places 1 to 3, as it is shown: a list of 32 numbers for each of these, which stand for the cards by their own numbers.
 * @param {ArrayLike<number>} hands @param {Pick<import('./types.ts').Tally, 'may' | 'left'>} tally @param {import('./types.ts').Settings['opponent']} players */
export function likely(hands, tally, players) {
  const { sharp, trust } = HOLDS[players], says = fitted(hands, tally, sharp);
  if (trust === 1) return says;
  // Between two that fit all the rest fits too.
  const certain = fitted(hands, tally, 0);
  return says.map((row, at) => row.map((part, card) => trust * part + (1 - trust) * certain[at][card]));
}

/** The numbers of the network as parts that fit, taken as `sharp` as they are, or with 0 for nothing: then all that is certain is in them, and nothing else.
 * @param {ArrayLike<number>} hands @param {Pick<import('./types.ts').Tally, 'may' | 'left'>} tally @returns {number[][]} */
export function fitted(hands, { may, left }, sharp = 1) {
  const of = [1, 2, 3], rows = of.map(() => Array(CARDS).fill(0));
  const out = Array.from({ length: CARDS }, (_, card) => ({ card, among: of.filter(place => may[place].includes(card)).map(place => place - 1) })).filter(({ among }) => among.length);
  for (const { card, among } of out) {
    const most = Math.max(...among.map(row => hands[row * CARDS + card]));
    for (const row of among) rows[row][card] = Math.exp(sharp * (hands[row * CARDS + card] - most));
  }
  const sizes = () => rows.map(row => row.reduce((sum, part) => sum + part, 0));
  const whole = () => {
    for (const { card, among } of out) {
      const all = among.reduce((sum, row) => sum + rows[row][card], 0);
      for (const row of among) rows[row][card] /= all;
    }
  };
  whole();
  for (let round = 0, size = sizes(); round < MOST && !size.every((all, row) => Math.abs(all - left[row + 1]) < CLOSE); round += 1, size = sizes()) {
    rows.forEach((row, at) => { for (const { card } of out) row[card] *= size[at] ? left[at + 1] / size[at] : 0; });
    whole();
  }
  return rows;
}
