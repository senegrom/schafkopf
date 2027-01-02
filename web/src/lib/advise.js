/** What the KI would do for whoever has the turn: the strong opponents ask it for their moves, and you for your tip. */
import { isNear, shares } from './shares.js';

/** @typedef {import('./types.ts').Question} Question
 * @typedef {(asked: Question) => Promise<import('./types.ts').Answer>} Asked what a network says
 * What the page hands it: the large network, and the engine in its worker.
 * @typedef {{ network: Pick<import('./types.ts').NetworkClient, 'answer' | 'status'>, reckoner: Pick<import('./types.ts').Reckoner, 'wake' | 'best' | 'apart' | 'onlyIf'> }} Parts */

// The engine's "Ich spiele", and the share of it below which the network has learned nothing of what comes after. It learned by playing, and played each move about
// as often as it was for it.
const NO = 32, PLAY = 33, HARDLY = .01;

/** What is made of a network's numbers, by a number that goes up with every change of it: in this file, in what a card costs (cost.js), or in how the engine counts (count.rs, deal.rs). Where more is told of the same numbers, and none of them is another one, it stays:
 * a review finds out by itself what an older version has not kept. */
const WAY = 4;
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

/** The large network's own first choice. One thing alone can put another move in its place, from the second trick on: the engine counts out what each of the open
 * cards is paid over many deals that fit what its player knows, the likelier ones by what the network says of the other hands. It does so in a worker of its own.
 * Where that one does not come, the engine on the page counts out the last tricks, over fewer deals, as it can do that in a moment (`Deal.counted`).
 *
 * With a hand on which it hardly ever says yes the network has hardly ever had to name a game, so whoever has said yes to that all the same gets no advice. Nor is
 * there any where the network has no answer.
 *
 * And as it says no before the lead wherever it is asked for a Kontra or a Re once more as the first card lies, it has learned that second question with such hands alone.
 * So the first one is put to it as well, and a Kontra or a Re there, with its shares, is its word for the second one too. A network that has learned that one with every
 * hand has no need of this. Whoever moves at the table (rank 0) has been asked that first question and has said no, or he would not be asked again: it would only take him time.
 *
 * After that it can be counted how much less each other card would bring than this one (`apart`): for your tip, and for whoever looks back at a deal. Whoever moves at the table is not given that.
 * And for whoever looks back alone, when one card would have been better than another (`onlyIf`).
 * @param {Parts} parts @returns {import('./types.ts').Advise} */
export const adviceFrom = ({ network, reckoner }) => async (seen, how) => {
  const answer = (/** @type {Question} */ asked) => network.answer(asked, how), before = seen.beforeYes(), lead = how.rank > 0 ? seen.beforeLead() : null, position = seen.position();
  // While the network thinks its worker can start, also in the deal's first tricks, where there is nothing to count yet.
  if (network.status.state === 'ready') reckoner.wake();
  const yes = before && (await ranked(answer, before)).all.find(({ move }) => move === PLAY);
  if (yes && yes.part < HARDLY) throw Object.assign(new Error('It would have passed with this hand, and has not learned to name a game with it'), { missing: 'passed' });
  const earlier = lead && await ranked(answer, lead);
  const { all, hands } = earlier && earlier.all[0].move !== NO ? earlier : await ranked(answer, seen.question()), order = all.map(({ move }) => move), [alone] = order;
  // The table plays one card and has no use for a second choice, and one that is far behind nobody is told of.
  const isWanted = how.rank > 0 && isNear(all);
  const counts = async () => (position && await reckoner.best(position, order, hands, how).catch(error => {
    if (error?.missing === 'dropped') throw error;
    return null;
  })) ?? onThePage(seen, order, hands, isWanted);
  const { card, second } = await counts();
  const apart = how.rank > 0 && position ? (/** @type {AbortSignal} */ signal) => reckoner.apart(position, [card, ...order.filter(move => move !== card)], hands, { rank: how.rank, signal }) : null;
  const onlyIf = how.rank > 1 && position ? (/** @type {number} */ own, /** @type {number} */ beside, /** @type {AbortSignal} */ signal) => reckoner.onlyIf(position, own, beside, hands, { rank: how.rank, signal }) : null;
  return { move: card, shares: all, by: card === alone ? 'ki' : 'counted', alone, second: isWanted && card === alone ? second : null, apart, onlyIf };
};

/** The same by the engine on the page: before the last tricks the first of the order, whatever it is. While it counts nothing on the screen moves, so the second
 * choice is counted only where it is wanted.
 * @param {Pick<import('./types.ts').Seen, 'counted'>} seen @param {number[]} order @param {Float32Array | null} hands @param {boolean} isWanted */
function onThePage(seen, order, hands, isWanted) {
  const card = seen.counted(order, hands), [first, second, ...others] = order;
  return { card, second: isWanted && card === first && seen.counted([second, first, ...others], hands) === second ? second : null };
}
