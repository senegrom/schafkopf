/** What was measured of the KI before it gave its first tip (scripts/measure-help.mjs, README.md): the customs (customs.js) that one of the page's networks
 * breaks to its harm, and so there it gives no tip. It is about what is said and the first four tricks: from the fifth on the engine counts, and nothing that
 * the KI breaks then costs it anything. Whole deals decide. Where they leave it open, its own moves being neither worse by two errors nor better by one, the
 * made-up positions do. The numbers say by how many points a deal its own moves were worse; a Rufspiel is 20. */
import { FILES } from '../../network/files.js';

/** By the beginning of a network's checksum. @type {Record<string, string[]>} */
const WORSE = {
  // The small one.
  '258473ab7f41': [
    'says Kontra', // 25.4 ± 3.1
    'stops drawing', // 23.8 ± 4.3
    'draws in a Solo', // 17.4 ± 7.2
    'leads a plain suit against one alone', // 14.7 ± 4.5
    'leaves a plain trick', // 10.2 ± 1.4
    'smears', // 5.5 ± 0.5
    'gives little', // 3.3 ± 0.6
    'leaves the trick', // 3.1 ± 0.6
    'runs away', // 2.7 ± 0.9
    'calls', // 2.0 ± 0.8
    'plays with four', // left open, and in two of four positions 23.9 ± 1.2 and 3.1 ± 1.4
    'calls by the higher card', // left open, and in one of three positions 3.9 ± 0.9
  ],
  // The large one.
  '904600c3960f': [
    'stops drawing', // 22.5 ± 8.1
    'runs away', // left open, and in two of four positions 2.7 ± 0.7 and 4.3 ± 0.8
  ],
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
