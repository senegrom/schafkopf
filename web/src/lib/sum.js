/** What your cards have cost in a whole deal, for whoever looks back at it and for the list of earlier ones: the sum of what each has cost (cost.js), and when that can be told. */
import { isUnjudged, isWeighed } from './cost.js';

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
