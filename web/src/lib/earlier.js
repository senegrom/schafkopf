/** What is drawn of the list of earlier deals: one pure function from what is known of each (auditor.js) to its rows and the lines over them. Of a deal it says what the look back at it says. */
import { isReal } from './deals.js';
import {
  ALL_DONE, asTheKi, averages, costMark, DEAL_ASKED, earlierSpoken, goingThrough, HALT, KI_ASKED, KI_GONE, kiLoads, LOADS_ONCE, NAMES, NAMES_THERE, NO_DEAL, NONE_COUNTED, NOT_ALL_COUNTED, NOT_READ, NOTHING_ASKED, NOTHING_GIVEN, number, playedBy, RECOUNT, signed, stillMissing, THROWN, THROWN_APART,
  TIPS_DO_NOT_COUNT, UNCOUNTED, whenAverage, yoursOf,
} from './words.de.js';

/** @typedef {import('./types.ts').Listed} Listed
 * @typedef {import('./types.ts').Earlier} Earlier
 * @typedef {import('./types.ts').EarlierPicture} EarlierPicture */

/** So many deals make what you are now, and there is no average of less than these. */
const LAST = 20, LEAST = 10;

/** `costs` is what the KI would cost that is not here yet, in bytes.
 * @param {Earlier} earlier @param {number} costs @returns {EarlierPicture} */
export function earlierOf({ all, only, round, isLost }, costs) {
  const shown = only ? all.filter(({ sum }) => sum?.cost) : all, hasLeft = all.some(isLeft), average = averageOf(all), loads = hasLeft && costs ? LOADS_ONCE(costs) : '';
  // That nothing was given away can be said only once every deal was looked at.
  const none = !all.length ? NO_DEAL : shown.length ? '' : !hasLeft ? NOTHING_GIVEN : all.some(({ sum }) => sum) ? NOT_ALL_COUNTED : NONE_COUNTED;
  return {
    rows: shown.map(one => rowOf(one, round?.key === one.key)), none, only,
    line: !all.length ? '' : round ? roundOf(round) : isLost ? KI_GONE : average, yours: yoursIn(all), room: whenAverage(LEAST, true), isOn: round !== null, isLost,
    press: { words: round ? HALT : RECOUNT, small: round ? '' : loads, faint: !round && !hasLeft }, loads, done: hasLeft ? '' : `${ALL_DONE} ${average}`,
  };
}

/** Whether the KI has still to look at it. @param {Listed} listed */
const isLeft = ({ decided, sum }) => decided && !sum;

/** @param {import('./types.ts').Round} round */
const roundOf = ({ nth, of, part }) => (part === null ? goingThrough(nth, of) : part < 1 ? kiLoads(part) : KI_ASKED);

/** What your cards have cost on average in the last deals, and in those before. A deal in which you were shown a tip says nothing of you, and one in which that cannot be known has no part in it. But where a word or
 * your first card was another than the KI's, which nobody can put a price on, the others have cost nothing, and that counts as such: to leave it out would leave only the worse deals.
 * @param {Listed[]} all */
function averageOf(all) {
  const own = all.filter(({ kept }) => !kept.tipped), costs = own.flatMap(({ sum }) => sum?.cost ?? []), last = costs.slice(0, LAST), before = costs.slice(LAST), mean = (/** @type {number[]} */ of) => of.reduce((sum, cost) => sum + cost, 0) / of.length;
  if (last.length >= LEAST) return averages(last.length, mean(last), before.length >= LEAST ? mean(before) : null);
  if (all.length && !own.length) return TIPS_DO_NOT_COUNT;
  // One that was thrown in, or has a card that could not be counted, has no cost: so ten that were looked at may be too few, and even all of them.
  const hasTips = own.length < all.length, isEnough = !own.some(isLeft) || own.filter(({ sum }) => sum).length >= LEAST;
  return own.length && isEnough ? stillMissing(LEAST - last.length, hasTips) : whenAverage(LEAST, hasTips);
}

/** How many of them you have played yourself, and won. @param {Listed[]} all */
function yoursIn(all) {
  const yours = all.filter(({ over, bill }) => bill && over?.declarer === 0);
  return all.length ? yoursOf(yours.length, all.length, yours.filter(({ kept }) => kept.paid > 0).length) : '';
}

/** @param {Listed} listed @param {boolean} isNow he is at this one @returns {EarlierPicture['rows'][number]} */
function rowOf({ key, kept, over, decided, sum }, isNow) {
  const played = !over ? NOT_READ : over.game && over.declarer !== null ? playedBy(over.declarer, over.game, isReal(kept) ? NAMES_THERE : NAMES) : THROWN_APART;
  // Where the look back names no sum the words that it has in its place stand here too, under what was played.
  const says = over && !decided ? NOTHING_ASKED : sum && !sum.isTold ? asTheKi(null, '', sum.same, sum.judged) : '', cost = !decided ? '' : isNow ? DEAL_ASKED : !sum ? UNCOUNTED : sum.isTold && sum.cost !== null ? costMark(sum.cost) : '';
  return { key, kept, opens: decided, number: number(kept.deal), played, says, tipped: kept.tipped, paid: signed(kept.paid), cost, spoken: earlierSpoken({ deal: kept.deal, played: played === THROWN_APART ? THROWN : played, tipped: kept.tipped, paid: kept.paid, cost: sum?.isTold ? sum.cost : null, says, isLeft: decided && !sum }) };
}
