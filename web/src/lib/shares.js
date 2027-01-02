/** So many hundredths behind the first a second choice is still nearly as good. */
const NEAR = 10;
/** Another move is far off if the KI gives it less than the one, and its own at least the other. */
const FAR = .05, CLEAR = .6;

/** How much the network is for each open move. Of the numbers it gives the moves only the distances count: a move that has one more is as much as 2.718 of
 * the other. The first is the one that the network plays, and of two alike the one that the engine counts first, as in the training.
 * @param {Float32Array} ratings one for every move @param {Uint8Array} mask which of them are open @returns {import('./types.ts').Share[]} */
export function shares(ratings, mask) {
  const open = [...mask.keys()].filter(move => mask[move]), most = Math.max(...open.map(move => ratings[move]));
  if (!Number.isFinite(most)) throw new Error('The network rates no open move');
  const weights = open.map(move => Math.exp(ratings[move] - most)), all = weights.reduce((sum, weight) => sum + weight, 0);
  return open.map((move, at) => ({ move, part: weights[at] / all })).sort((a, b) => ratings[b.move] - ratings[a.move]);
}

/** Whether the network is nearly as much for its second choice as for the first, as both are written. @param {import('./types.ts').Share[]} shares */
export function isNear([first, second]) {
  const hundredths = (/** @type {number} */ part) => Math.round(part * 100);
  return second !== undefined && hundredths(first.part) - hundredths(second.part) <= NEAR;
}

/** @param {import('./types.ts').Share[]} shares @param {number} move */
export const partOf = (shares, move) => shares.find(share => share.move === move)?.part ?? 0;

/** Whether the KI is clearly for its own move, `its`, and hardly for this one. @param {import('./types.ts').Share[]} shares @param {number} move @param {number} its */
export const isFarOff = (shares, move, its) => partOf(shares, move) < FAR && partOf(shares, its) >= CLEAR;
