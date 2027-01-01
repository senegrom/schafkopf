/** What your cards have cost, one and all of them, for whoever looks back at a deal and for the list of earlier ones: made of what the engine counts between it and the KI's own (`Deal.apart`), in whole points of the bill. */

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

/** Whether something is still to come that may change what is told of your own move at this step: what the KI would have done, or what yours has cost beside that.
 * @param {Pick<import('./types.ts').Judged, 'asking' | 'weighing' | 'like'>} step */
export const isUnjudged = ({ asking, weighing, like }) => asking || weighing && like !== 'same';

/** Where the KI is a measure for what you did. Anywhere else it has no mark. */
export const MARKS = ['same', 'other', 'far'];

/** What your card has cost at this step, null if that is nothing that would be told. @param {Pick<import('./types.ts').Judged, 'like' | 'costs' | 'move'>} step */
export const costOf = ({ like, costs, move }) => (like === 'far' && costs?.[move] || null);

/** What your cards have cost in all, null as long as something is to come that may change it. Once every card from the second trick on is judged it is known, but for a deal without such a card, without the KI or
 * with one that could not be counted. And where they have cost nothing, but a word or your first card was another than the KI's, that is not told (`isTold`): what that has cost nobody knows, and it may have been the
 * whole deal. In place of it there is always how often you did as the KI.
 * @param {(Parameters<typeof isUnjudged>[0] & Parameters<typeof costOf>[0] & Pick<import('./types.ts').Judged, 'trick' | 'tells'>)[]} steps @returns {import('./types.ts').Sum | null} */
export function sumOf(steps) {
  const weighed = steps.filter(({ trick }) => isWeighed(trick)), judged = steps.filter(({ tells, like }) => tells && like !== null && MARKS.includes(like)), isCounted = weighed.length > 0 && weighed.every(({ like, costs }) => like === 'same' || like && costs);
  const cost = weighed.reduce((sum, step) => sum + (costOf(step) ?? 0), 0);
  if (weighed.some(isUnjudged) || isCounted && !cost && steps.some(isUnjudged)) return null;
  const isTold = isCounted && (cost > 0 || steps.every(({ trick, like }) => isWeighed(trick) || like === 'same'));
  return { cost: isCounted ? cost : null, isTold, same: judged.filter(({ like }) => like === 'same').length, judged: judged.length };
}
