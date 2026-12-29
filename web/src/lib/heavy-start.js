/** The large network needs the most memory while it gets ready, and a phone that has too little closes the whole page. If it were loaded by itself, that would
 * happen at every start, and the game could not be opened any more. So this moment is marked. Where the mark is still there at a start, the page was closed
 * in the middle of it, and the network is only loaded again as the player chooses the strong opponents or tips anew, or has it tried again as he looks back at a deal; or
 * another window is in the middle of it just now, and will take the mark away (networks.js). */
const MARK = 'schafkopf.starting.v1';

/** @param {Storage | null} storage @param {boolean} isStarting */
export function markStart(storage, isStarting) {
  try {
    if (isStarting) storage?.setItem(MARK, 'yes');
    else storage?.removeItem(MARK);
  } catch { /* A browser that keeps nothing keeps no choice of the large network either. */ }
}

/** @param {Storage | null} storage @returns {boolean} */
export function wasCutOff(storage) {
  try {
    return Boolean(storage?.getItem(MARK));
  } catch {
    return false;
  }
}
