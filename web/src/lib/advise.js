/** What the KI would do for whoever has the turn: the strong opponents ask it for their moves, and you for your tip. */
import { shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question
 * @typedef {(asked: Question) => Promise<import('./types.ts').Answer>} Asked what a network says */

// The engine's "Weiter".
const PASS = 32;

/** What a network says of the open moves, the one that it is most for first, and what it says of the other hands, if anything.
 * @param {Asked} answer @param {Question} asked */
export async function ranked(answer, asked) {
  // Whoever is asked may keep what he is given, as a worker does.
  const mask = asked.mask.slice(), { ratings, hands } = await answer(asked);
  return { all: shares(ratings, mask), hands };
}

/** The large network's own first choice. One thing alone can put another move in its place: in the last tricks, which it does not count, the engine does, over
 * deals that are likely by what the network says of the other hands (`Deal.counted`). A game with a hand on which it passes it has never had to name, so whoever
 * has said yes to that all the same gets no advice. Nor is there any where the network has no answer.
 * @param {Asked} answer @param {import('./types.ts').Asks} seen @returns {ReturnType<import('./types.ts').Advise>} */
export async function advise(answer, seen) {
  const before = seen.beforeYes();
  if (before && (await ranked(answer, before)).all[0].move === PASS) throw Object.assign(new Error('It would have passed with this hand, and has never learned to name a game with it'), { missing: 'passed' });
  const { all, hands } = await ranked(answer, seen.question()), order = all.map(({ move }) => move), [alone] = order, move = seen.counted(order, hands);
  return { move, shares: all, by: move === alone ? 'ki' : 'counted', alone, hands };
}
