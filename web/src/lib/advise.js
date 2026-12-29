/** What the KI would do for whoever has the turn: the strong opponents ask it for their moves, and you for your tip. */
import { isNear, shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question
 * @typedef {(asked: Question) => Promise<import('./types.ts').Answer>} Asked what a network says
 * What the page hands it: the large network, and the engine in its worker.
 * @typedef {{ network: Pick<import('./types.ts').NetworkClient, 'answer' | 'status'>, reckoner: Pick<import('./types.ts').Reckoner, 'wake' | 'best'> }} Parts */

// The engine's "Ich spiele", and the share of it below which the network has learned nothing of what comes after. It learned by playing, and played each move about
// as often as it was for it.
const PLAY = 33, HARDLY = .01;

/** What a network says of the open moves, the one that it is most for first, and what it says of the other hands, if anything.
 * @param {Asked} answer @param {Question} asked */
export async function ranked(answer, asked) {
  // Whoever is asked may keep what he is given, as a worker does.
  const mask = asked.mask.slice(), { ratings, hands } = await answer(asked);
  return { all: shares(ratings, mask), hands };
}

/** The large network's own first choice. One thing alone can put another move in its place, from the third trick on: the engine counts out what each of the open
 * cards is paid over many deals that fit what its player knows, the likelier ones by what the network says of the other hands. It does so in a worker of its own.
 * Where that one does not come, the engine on the page counts out the last tricks, over fewer deals, as it can do that in a moment (`Deal.counted`).
 *
 * With a hand on which it hardly ever says yes the network has hardly ever had to name a game, so whoever has said yes to that all the same gets no advice. Nor is
 * there any where the network has no answer.
 * @param {Parts} parts @returns {import('./types.ts').Advise} */
export const adviceFrom = ({ network, reckoner }) => async (seen, how) => {
  const answer = (/** @type {Question} */ asked) => network.answer(asked, how), before = seen.beforeYes(), position = seen.position();
  // While the network thinks its worker can start, also in the deal's first tricks, where there is nothing to count yet.
  if (network.status.state === 'ready') reckoner.wake();
  const yes = before && (await ranked(answer, before)).all.find(({ move }) => move === PLAY);
  if (yes && yes.part < HARDLY) throw Object.assign(new Error('It would have passed with this hand, and has not learned to name a game with it'), { missing: 'passed' });
  const { all, hands } = await ranked(answer, seen.question()), order = all.map(({ move }) => move), [alone] = order;
  // The table plays one card and has no use for a second choice, and one that is far behind nobody is told of.
  const isWanted = how.rank > 0 && isNear(all);
  const { card, second } = (position && await reckoner.best(position, order, hands, how).catch(error => {
    if (error?.missing === 'dropped') throw error;
    return null;
  })) ?? onThePage(seen, order, hands, isWanted);
  return { move: card, shares: all, by: card === alone ? 'ki' : 'counted', alone, second: isWanted && card === alone ? second : null };
};

/** The same by the engine on the page: before the last tricks the first of the order, whatever it is. While it counts nothing on the screen moves, so the second
 * choice is counted only where it is wanted.
 * @param {Pick<import('./types.ts').Seen, 'counted'>} seen @param {number[]} order @param {Float32Array | null} hands @param {boolean} isWanted */
function onThePage(seen, order, hands, isWanted) {
  const card = seen.counted(order, hands), [first, second, ...others] = order;
  return { card, second: isWanted && card === first && seen.counted([second, first, ...others], hands) === second ? second : null };
}
