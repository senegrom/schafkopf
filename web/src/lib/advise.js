/** What the KI would do for whoever has the turn: the strong opponents ask it for their moves, and you for your tip. */
import { shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question
 * @typedef {(asked: Question) => Promise<import('./types.ts').Answer>} Asked what a network says */

// The engine's "Ich spiele", and the share of it below which the network has learned nothing of what comes after. It learned by playing, and played each move about
// as often as it was for it.
const NO = 32, PLAY = 33, HARDLY = .01;

/** What is made here of a network's numbers, by a number that goes up with every change of it: in this file, or in how the engine counts (count.rs). */
const WAY = 1;
/** The name under which the answers of the KI are kept for whoever looks back at a deal (review.js): of the network, and of what is made of its numbers. Else a review would go
 * on showing what an earlier version has said. @param {{ sha256: string }} file the network's in network/files.js */
export const kiName = ({ sha256 }) => `${sha256.slice(0, 12)} ${WAY}`;

/** What a network says of the open moves, the one that it is most for first, and what it says of the other hands, if anything.
 * @param {Asked} answer @param {Question} asked */
export async function ranked(answer, asked) {
  // Whoever is asked may keep what he is given, as a worker does.
  const mask = asked.mask.slice(), { ratings, hands } = await answer(asked);
  return { all: shares(ratings, mask), hands };
}

/** The large network's own first choice. One thing alone can put another move in its place: in the last tricks, which it does not count, the engine does, over
 * deals that are likely by what the network says of the other hands (`Deal.counted`). With a hand on which it hardly ever says yes it has hardly ever had to name
 * a game, so whoever has said yes to that all the same gets no advice. Nor is there any where the network has no answer.
 *
 * And as it says no before the lead wherever it is asked for a Kontra or a Re once more as the first card lies, it has learned that second question with such hands alone.
 * So the first one is put to it as well, and a Kontra or a Re there, with its shares, is its word for the second one too. A network that has learned that one with every
 * hand has no need of this.
 * @param {Asked} answer @param {import('./types.ts').Asks} seen @returns {ReturnType<import('./types.ts').Advise>} */
export async function advise(answer, seen) {
  const before = seen.beforeYes(), yes = before && (await ranked(answer, before)).all.find(({ move }) => move === PLAY);
  if (yes && yes.part < HARDLY) throw Object.assign(new Error('It would have passed with this hand, and has not learned to name a game with it'), { missing: 'passed' });
  const lead = seen.beforeLead(), earlier = lead && await ranked(answer, lead);
  const { all, hands } = earlier && earlier.all[0].move !== NO ? earlier : await ranked(answer, seen.question()), order = all.map(({ move }) => move), [alone] = order, move = seen.counted(order, hands);
  return { move, shares: all, by: move === alone ? 'ki' : 'counted', alone, hands };
}
