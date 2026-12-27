/** Who moves for the other three. The session asks a player at its turn and takes the move it answers with, at once or later; the signal says that
 * the answer is no longer wanted. */
import { advise } from './advise.js';

/** The engine's own player, by rules of thumb: the careful one of its two.
 * @type {import('./types.ts').Player} */
export const plain = deal => deal.plain(Math.random());

// The engine's moves: "Weiter", "Ich spiele", and the three games with a called Sau.
const PASS = 32, PLAY = 33, RUFE = [34, 35, 36];

/** The network with the engine at its side, for what it does and nobody at a table would. It learned from payments alone, without counting. So with hardly
 * a trump it calls a Sau, which brings it nothing more than "Weiter" and vexes whoever has her: where the engine finds a hand too thin for that, the
 * network says first what it would name, and passes if it is a Rufspiel. And on every card the engine has the last word: it counts in the last tricks, and
 * gives no points to the wrong side for nothing. Where the network has no move, neither has this one.
 * @param {(deal: Pick<import('./types.ts').Deal, 'question'>, signal: AbortSignal) => number | Promise<number>} network @returns {import('./types.ts').Player} */
export function advised(network) {
  /** @param {import('./types.ts').Deal} deal @param {AbortSignal} signal @param {number} move */
  const heard = async (deal, signal, move) => {
    const doubt = move === PLAY ? deal.doubt() : null;
    if (doubt && RUFE.includes(await network({ question: () => doubt }, signal))) return PASS;
    return deal.counted(move);
  };
  return (deal, signal) => {
    const answer = network(deal, signal);
    return typeof answer === 'number' ? answer : answer.then(move => heard(deal, signal, move));
  };
}

/** The strong opponent. He does what your tip would say in his place, and before it is asked for yours. Where the network has no answer he has no move, and the
 * session lets the careful player make it.
 * @param {Pick<import('./types.ts').NetworkClient, 'ratings'>} network @returns {import('./types.ts').Player} */
export const strong = network => async (deal, signal) => {
  const { move } = await advise(asked => network.ratings(asked, { rank: 0, signal }), /** @type {import('./types.ts').Seen} */ (deal));
  return move;
};

/** Whoever the player has chosen as opponents moves: `strong` is the chosen network. It is asked before every move, so that a choice holds from the next one on.
 * @param {() => import('./types.ts').Settings['opponent']} chosen @param {import('./types.ts').Player} strong @returns {import('./types.ts').Player} */
export const opponents = (chosen, strong) => (deal, signal) => (chosen() === 'einfach' ? plain(deal, signal) : strong(deal, signal));
