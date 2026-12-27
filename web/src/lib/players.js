/** Who moves for the other three. The session asks a player at its turn and takes the move it answers with, at once or later; the signal says that
 * the answer is no longer wanted. */

/** The engine's own player, by rules of thumb: the careful one of its two.
 * @type {import('./types.ts').Player} */
export const plain = deal => deal.plain(Math.random());

/** Whoever the player has chosen as opponents moves: `strong` is the network, and is asked before every move, so that a choice holds from the next one on.
 * @param {() => import('./types.ts').Settings['opponent']} chosen @param {import('./types.ts').Player} strong @returns {import('./types.ts').Player} */
export const opponents = (chosen, strong) => (deal, signal) => (chosen() === 'stark' ? strong(deal, signal) : plain(deal, signal));
