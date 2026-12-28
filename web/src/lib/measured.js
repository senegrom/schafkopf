/** What was measured of the KI before it gave its first tip (scripts/measure-help.mjs, README.md): in what is said and in the first four tricks, the customs
 * (customs.js) that one of the page's networks breaks to its harm. Its moves against them brought less than the custom, by more than two errors, and so there
 * it gives no tip. From the fifth trick on the engine counts, and nothing that it breaks costs it anything. */
import { FILES } from '../../network/files.js';

/** By the beginning of a network's checksum. @type {Record<string, string[]>} */
const WORSE = {
  // The small one.
  '258473ab7f41': ['runs away', 'smears', 'gives little', 'draws in a Solo', 'stops drawing', 'says Kontra'],
  // The large one.
  '904600c3960f': ['stops drawing'],
};

/** The customs that a network breaks to its harm, null for one that nobody has measured yet. @param {string} sha256 of its file */
export const worseOf = sha256 => WORSE[sha256.slice(0, 12)] ?? null;
/** The same of the network with this name. @param {import('./types.ts').NetworkName} name */
export const worseIn = name => worseOf(FILES[name].sha256);

/** From this trick on, counted from 0, the engine counts (engine/schafkopf-core/src/endgame.rs). */
const COUNTED = 4;
/** Whether the KI errs too often where it moves like this for a tip to be given: `breaks` are the customs that its move breaks, and `worse` those that it
 * breaks to its harm. As long as that was not measured, it is given none against any custom.
 * @param {string[]} breaks @param {string[] | null} worse @param {Pick<import('./types.ts').View, 'won'>} view */
export const errsTooOften = (breaks, worse, { won }) => won.reduce((sum, tricks) => sum + tricks, 0) < COUNTED && breaks.some(kind => !worse || worse.includes(kind));
