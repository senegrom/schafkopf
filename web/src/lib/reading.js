/** Who the KI thinks holds the cards that are out, fitted to what is certain: nobody gets a card that he cannot have, each card is with one of the three, and each hand is
 * as large as it is. What the large network says of the other hands is a number for each of the three and each card, the next to play first; only the distances between the
 * three of a card count.
 *
 * It has learned from players like itself. How the cards of others lie it takes for clearer than it is, so what is shown of that is held back by as much as was measured in
 * whole deals (scripts/measure-reading.mjs): then of a hundred cards that it gives somebody with 68 in 100 some 68 are with him. */

const CARDS = 32;
/** Rounds of fitting are over once every hand is as large as this close to it, and at the latest after so many. */
const CLOSE = 1e-3, MOST = 2000;

const OBER = 4, ZEHN = 6;
/** By who plays against you: how much of its distances counts, and for some ranks something else. Where those who play by rules of thumb have their Ober it reads wrong more often
 * than right, so of these it says nothing but what is certain, and of the Zehner less than of the others. With real cards nobody has measured it, and there it is held back the most.
 * @type {Record<import('./types.ts').Settings['opponent'], { all: number, ranks?: Record<number, number> }>} */
export const HOLDS = { gross: { all: 1 }, klein: { all: .7 }, einfach: { all: .6, ranks: { [OBER]: 0, [ZEHN]: .3 } } };

/** How likely each card is with each of the places 1 to 3, as it is shown: a list of 32 numbers for each of these, which stand for the cards by their own numbers.
 * @param {ArrayLike<number>} hands @param {Pick<import('./types.ts').Tally, 'may' | 'left'>} tally @param {import('./types.ts').Settings['opponent']} players */
export function likely(hands, tally, players) {
  const { all, ranks = {} } = HOLDS[players];
  return fitted(hands, tally, card => ranks[card & 7] ?? all);
}

/** The numbers of the network as parts that fit, each card's taken as `sharp` as they are, or with 0 for nothing: then all that is certain is in them, and nothing else.
 * @param {ArrayLike<number>} hands @param {Pick<import('./types.ts').Tally, 'may' | 'left'>} tally @param {(card: number) => number} sharp @returns {number[][]} */
export function fitted(hands, { may, left }, sharp = () => 1) {
  const of = [1, 2, 3], rows = of.map(() => Array(CARDS).fill(0));
  const out = Array.from({ length: CARDS }, (_, card) => ({ card, among: of.filter(place => may[place].includes(card)).map(place => place - 1) })).filter(({ among }) => among.length);
  for (const { card, among } of out) {
    const most = Math.max(...among.map(row => hands[row * CARDS + card]));
    for (const row of among) rows[row][card] = Math.exp(sharp(card) * (hands[row * CARDS + card] - most));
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
