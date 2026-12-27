/** What the KI would do for whoever has the turn: the opponents who are strong ask it for their moves, and you for your tip. */
import { shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question */

// The engine's moves: "Weiter", "Ich spiele", and the three games with a called Sau.
const PASS = 32, PLAY = 33, RUFE = [34, 35, 36];

/** The network with the engine at its side, for what it does and nobody at a table would. It learned from payments alone, without counting. So with hardly
 * a trump it calls a Sau, which brings it nothing more than "Weiter" and vexes whoever has her: where the engine finds a hand too thin for that, the
 * network says first what it would name, and passes if it is a Rufspiel. And on every card the engine has the last word: it counts in the last tricks, and
 * gives no points to the wrong side for nothing. Where the network has no answer, there is no advice either.
 * @param {(asked: Question) => Promise<Float32Array>} ratings @param {import('./types.ts').Seen} seen @returns {Promise<import('./types.ts').Advice>} */
export async function advise(ratings, seen) {
  const rated = async (/** @type {Question} */ asked) => {
    // Whoever is asked may keep what he is given, as a worker does.
    const mask = asked.mask.slice();
    return shares(await ratings(asked), mask);
  };
  const said = await rated(seen.question()), [{ move: alone }] = said;
  const after = alone === PLAY ? seen.ifYes() : null;
  if (after?.thin) {
    const [{ move: game }] = await rated(after);
    if (RUFE.includes(game)) return { move: PASS, shares: said, by: 'thin', alone };
  }
  const move = seen.counted(alone);
  return { move, shares: said, by: move === alone ? 'ki' : 'counted', alone };
}
