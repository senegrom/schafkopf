/** Who moves for the other three. The session asks a player at its turn and takes the move it answers with, at once or later; the signal says that
 * the answer is no longer wanted. */
import { advise } from './advise.js';

/** The engine's own player, by rules of thumb: the careful one of its two.
 * @type {import('./types.ts').Player} */
export const plain = deal => deal.plain(Math.random());

/** The strong opponent. He does what your tip would say in his place, and before it is asked for yours. Where the network has no answer he has no move, and the
 * session lets the careful player make it.
 * @param {Pick<import('./types.ts').NetworkClient, 'ratings'>} network @returns {import('./types.ts').Player} */
export const strong = network => async (deal, signal) => {
  const { move } = await advise(asked => network.ratings(asked, { rank: 0, signal }), deal);
  return move;
};

/** Whoever the player has chosen as opponents moves: `strong` is the chosen network. It is asked before every move, so that a choice holds from the next one on.
 * @param {() => import('./types.ts').Settings['opponent']} chosen @param {import('./types.ts').Player} strong @returns {import('./types.ts').Player} */
export const opponents = (chosen, strong) => (deal, signal) => (chosen() === 'einfach' ? plain(deal, signal) : strong(deal, signal));
