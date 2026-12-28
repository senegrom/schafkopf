/** Who moves for the other three. The session asks a player at its turn and takes the move it answers with, at once or later; the signal says that
 * the answer is no longer wanted. */
import { advise, ranked } from './advise.js';

/** @typedef {import('./types.ts').Player} Player
 * @typedef {Pick<import('./types.ts').NetworkClient, 'answer'>} Network */

/** The engine's own player, by rules of thumb: the careful one of its two.
 * @type {Player} */
export const plain = deal => deal.plain(Math.random());

/** The strong opponent, who has the large network. He does what your tip would say in his place, and his question goes before yours. Where the network has no
 * answer he has no move, and the session lets the careful player make it.
 * @param {Network} network @returns {Player} */
export const strong = network => async (deal, signal) => {
  const { move } = await advise(asked => network.answer(asked, { rank: 0, signal }), deal);
  return move;
};

// The engine's moves: "Weiter", "Ich spiele", the three games with a called Sau, and from this one on up to Kontra each game as a Tout.
const PASS = 32, PLAY = 33, RUFE = [34, 35, 36], TOUT = 47, KONTRA = 57;
const isTout = (/** @type {number} */ move) => move >= TOUT && move < KONTRA;

/** The opponent in the middle, who has the small network, and the engine's rules of thumb at its side for what it does and nobody at a table would. It learned
 * from payments alone. So with hardly a trump it calls a Sau, which brings it nothing more than "Weiter" and vexes whoever has her: where the engine finds a
 * hand too thin for that, the network says first what it would name, and passes if it is a Rufspiel. Has somebody said yes for it with a hand on which it
 * passes, it names the best game that is no Tout. And on every card the engine has the last word. No tip comes from here.
 * @param {Network} network @returns {Player} */
export const helped = network => async (deal, signal) => {
  const says = async (/** @type {import('./types.ts').Question} */ asked) => (await ranked(asked => network.answer(asked, { rank: 0, signal }), asked)).all;
  const all = await says(deal.question()), [{ move: alone }] = all, after = alone === PLAY && deal.isThin() ? deal.ifYes() : null;
  if (after && RUFE.includes((await says(after))[0].move)) return PASS;
  const before = deal.beforeYes();
  if (!before || (await says(before))[0].move !== PASS) return deal.corrected(alone);
  const left = all.find(({ move }) => !isTout(move));
  if (!left) throw new Error('It would have passed, and has nothing else to name');
  return left.move;
};

/** Whoever the player has chosen as opponents moves. That is asked before every move, so that a choice holds from the next one on.
 * @param {() => import('./types.ts').Settings['opponent']} chosen @param {Record<'gross' | 'klein', Player>} players @returns {Player} */
export const opponents = (chosen, players) => (deal, signal) => ({ ...players, einfach: plain })[chosen()](deal, signal);
