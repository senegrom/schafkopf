/** What the KI would do for whoever has the turn: the strong opponents ask it for their moves, and you for your tip. */
import { shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question
 * @typedef {(asked: Question) => Promise<import('./types.ts').Answer>} Asked what a network says
 * What the page hands it: the large network, and the engine in its worker.
 * @typedef {{ network: Pick<import('./types.ts').NetworkClient, 'answer' | 'status'>, reckoner: Pick<import('./types.ts').Reckoner, 'wake' | 'best'> }} Parts */

// The engine's "Weiter".
const PASS = 32;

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
 * A game with a hand on which it passes the network has never had to name, so whoever has said yes to that all the same gets no advice. Nor is there any where the
 * network has no answer.
 * @param {Parts} parts @returns {import('./types.ts').Advise} */
export const adviceFrom = ({ network, reckoner }) => async (seen, how) => {
  const answer = (/** @type {Question} */ asked) => network.answer(asked, how), before = seen.beforeYes(), position = seen.position();
  // While the network thinks its worker can start, also in the deal's first tricks, where there is nothing to count yet.
  if (network.status.state === 'ready') reckoner.wake();
  if (before && (await ranked(answer, before)).all[0].move === PASS) throw Object.assign(new Error('It would have passed with this hand, and has never learned to name a game with it'), { missing: 'passed' });
  const { all, hands } = await ranked(answer, seen.question()), order = all.map(({ move }) => move), [alone] = order;
  const { card, second } = (position && await reckoner.best(position, order, hands, how).catch(error => {
    if (error?.missing === 'dropped') throw error;
    return null;
  })) ?? onThePage(seen, order, hands);
  return { move: card, shares: all, by: card === alone ? 'ki' : 'counted', alone, second: card === alone ? second : null };
};

/** The same by the engine on the page: before the last tricks the first of the order, whatever it is.
 * @param {Pick<import('./types.ts').Seen, 'counted'>} seen @param {number[]} order @param {Float32Array | null} hands */
function onThePage(seen, order, hands) {
  const [first, second, ...others] = order;
  return { card: seen.counted(order, hands), second: second !== undefined && seen.counted([second, first, ...others], hands) === second ? second : null };
}
