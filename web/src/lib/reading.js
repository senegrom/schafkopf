/** Who the KI thinks holds the cards that are out, fitted to what is certain: nobody gets a card that he cannot have, each card is with one of the three, and each hand is
 * as large as it is. What the large network says of the other hands is a number for each of the three and each card, the next to play first; only the distances between the
 * three of a card count. scripts/measure-reading.mjs has held that to how the cards did lie. */

const CARDS = 32;
/** Rounds of fitting are over once every hand is as large as this close to it, and at the latest after so many. */
const CLOSE = 1e-4, MOST = 300;

/** How likely each card is with each of the places 1 to 3: a list of 32 numbers for each of these, which stand for the cards by their own numbers.
 * @param {ArrayLike<number>} hands @param {Pick<import('./types.ts').Tally, 'may' | 'left'>} tally @returns {number[][]} */
export function fitted(hands, { may, left }) {
  const of = [1, 2, 3], rows = of.map(() => Array(CARDS).fill(0));
  const out = Array.from({ length: CARDS }, (_, card) => ({ card, among: of.filter(place => may[place].includes(card)).map(place => place - 1) })).filter(({ among }) => among.length);
  for (const { card, among } of out) {
    const most = Math.max(...among.map(row => hands[row * CARDS + card]));
    for (const row of among) rows[row][card] = Math.exp(hands[row * CARDS + card] - most);
  }
  for (let round = 0; round < MOST; round += 1) {
    for (const { card, among } of out) {
      const all = among.reduce((sum, row) => sum + rows[row][card], 0);
      for (const row of among) rows[row][card] /= all;
    }
    const sizes = rows.map(row => row.reduce((sum, part) => sum + part, 0));
    if (sizes.every((size, row) => Math.abs(size - left[row + 1]) < CLOSE)) break;
    rows.forEach((row, at) => { for (const { card } of out) row[card] *= sizes[at] ? left[at + 1] / sizes[at] : 0; });
  }
  return rows;
}
