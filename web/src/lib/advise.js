/** What the KI would do for whoever has the turn: the strong opponents ask it for their moves, and you for your tip. */
import { shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question
 * @typedef {(asked: Question) => Promise<Float32Array>} Ratings what a network says of all moves */

// The engine's "Weiter".
const PASS = 32;

/** What a network says of the open moves, the one that it is most for first.
 * @param {Ratings} ratings @param {Question} asked */
export async function ranked(ratings, asked) {
  // Whoever is asked may keep what he is given, as a worker does.
  const mask = asked.mask.slice();
  return shares(await ratings(asked), mask);
}

/** The large network's own first choice. One thing alone can put another move in its place: in the last tricks, which it does not count, the engine does
 * (`Deal.counted`). A game with a hand on which it passes it has never had to name, so whoever has said yes to that all the same gets no advice. Nor is there
 * any where the network has no answer.
 * @param {Ratings} ratings @param {import('./types.ts').Asks} seen @returns {Promise<import('./types.ts').Advice>} */
export async function advise(ratings, seen) {
  const before = seen.beforeYes();
  if (before && (await ranked(ratings, before))[0].move === PASS) throw Object.assign(new Error('It would have passed with this hand, and has never learned to name a game with it'), { missing: 'passed' });
  const all = await ranked(ratings, seen.question()), order = all.map(({ move }) => move), [alone] = order, move = seen.counted(order);
  return { move, shares: all, by: move === alone ? 'ki' : 'counted', alone };
}
