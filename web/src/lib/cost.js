/** What a card of yours has cost, for whoever looks back at a deal: made of what the engine counts between it and the KI's own (`Deal.apart`), in whole points of the bill. */

/** So much of a point that is counted is paid in the end, by the trick, the first one first: counting has all hands open, and punishes a mistake harder than anybody does who
 * plays on. That was tried with many cards of whole deals. Of the first trick, as of a word, nobody knows it. */
const PAID = [0, .7, .7, .7, .85, .85, 1];
/** It is told from so many points on, and only where what was counted is more than so many times its own error. */
const LEAST = 2, SURE = 1.5;

/** Whether it can be known of a card in this trick, counted from 0, or null for a word. @param {number | null} trick */
export const isWeighed = trick => Boolean(PAID[trick ?? 0]);

/** What each of these cards costs beside the KI's in such a trick, and 0 where that makes hardly any difference. So it is where one was counted to bring more than the KI's:
 * where that was tried it was never so. @param {number} trick @param {import('./types.ts').Less[]} apart @returns {Record<number, number>} */
export const costsIn = (trick, apart) => Object.fromEntries(apart.map(({ card, less, error }) => {
  const points = Math.round(less * PAID[trick]);
  return [card, points >= LEAST && less >= SURE * error ? points : 0];
}));

/** In how many of a thousand deals each card that costs something brings less than the KI's, and in how many more: in the same deals that say what it costs.
 * @param {import('./types.ts').Less[]} apart @param {Record<number, number>} costs @returns {Record<number, [worse: number, better: number]>} */
export const oftenIn = (apart, costs) => Object.fromEntries(apart.filter(({ card }) => costs[card]).map(({ card, worse, better }) => [card, [Math.round(worse * 1000), Math.round(better * 1000)]]));

/** Whether something is still to come that may change what is told of your own move at this step: what the KI would have done, or what yours has cost beside that.
 * @param {Pick<import('./types.ts').Judged, 'asking' | 'weighing' | 'like'>} step */
export const isUnjudged = ({ asking, weighing, like }) => asking || weighing && like !== 'same';
