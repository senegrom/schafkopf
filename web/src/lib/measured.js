/** Where the KI gives no tip, by what was measured before it gave its first one (measurements.js, scripts/measure-help.mjs, README.md): the customs (customs.js)
 * that one of the page's networks breaks to its harm. It is about what is said and the first four tricks: from the fifth on the engine counts, and nothing
 * that the KI breaks then costs it anything. */
import { FILES } from '../../network/files.js';
import { MEASURED } from './measurements.js';

/** So many points a deal, a quarter of a Rufspiel, are too many to be lost without anybody knowing it. */
const MUCH = 5;
/** What two errors tell is told. @param {number[]} numbers */
const isWorse = ([mean, error]) => mean < -2 * error;
/** Whether a tip against a custom is held back. Whole deals decide where they tell it. Where they do not, one of the positions does, if the network's own move
 * was worse there. And where neither tells it, a move that looks worse, and may be so by much, is no tip: that nobody could tell is no reason to give one.
 * @param {{ play: number[] | null, positions: number[][] }} measured */
export function isHeldBack({ play, positions }) {
  if (!play) return true;
  const [mean, error] = play, isBetter = isWorse([-mean, error]);
  return isWorse(play) || !isBetter && (positions.some(isWorse) || mean < 0 && mean - 2 * error < -MUCH);
}

/** The customs that a network breaks to its harm, null for one that nobody has measured yet. @param {string} sha256 of its file */
export function worseOf(sha256) {
  const own = new Map(Object.entries(MEASURED)).get(sha256.slice(0, 12));
  return own ? Object.keys(own).filter(kind => isHeldBack(own[kind])) : null;
}
/** The same of the network with this name. @param {import('./types.ts').NetworkName} name */
export const worseIn = name => worseOf(FILES[name].sha256);

/** From this trick on, counted from 0, the engine counts (engine/schafkopf-core/src/endgame.rs). */
const COUNTED = 4;
/** @param {Pick<import('./types.ts').View, 'won'>} view */
export const isCounted = ({ won }) => won.reduce((sum, tricks) => sum + tricks, 0) >= COUNTED;
/** Whether the KI errs too often where it moves like this for a tip to be given: `breaks` are the customs that its move breaks, and `worse` those that it
 * breaks to its harm. As long as that was not measured, it is given none against any custom.
 * @param {string[]} breaks @param {string[] | null} worse @param {Pick<import('./types.ts').View, 'won'>} view */
export const errsTooOften = (breaks, worse, view) => !isCounted(view) && breaks.some(kind => !worse || worse.includes(kind));
