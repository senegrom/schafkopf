/** Who moves for the other three. The session asks a player at its turn and takes the move it answers with, at once or later; the signal says that
 * the answer is no longer wanted. */

/** The engine's own player, by rules of thumb.
 * @type {import('./types.ts').Player} */
export const plain = deal => deal.plain(Math.random());
