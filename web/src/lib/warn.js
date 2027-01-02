/** What you are warned of as you lift a card: just what whoever looks back at the deal would be told of it later (review.js). */
import { areAlike } from './alike.js';
import { isWeighed } from './cost.js';
import { isFarOff } from './shares.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {Pick<import('./types.ts').Tip, 'costs' | 'against'>} Known */

const NO = 32, KONTRA = 57;
const isCard = (/** @type {number} */ move) => move < NO;
/** Which trick this is, counted from 0. @param {import('./types.ts').View} view */
export const trickOf = ({ won }) => won.reduce((sum, tricks) => sum + tricks, 0);

/** Whether you have a card to choose: words are not lifted before they are said, also where a card could be picked already. @param {Pick<State, 'view' | 'choices'>} state */
export const isForCard = ({ view: { phase }, choices }) => phase === 'play' && choices.some(isCard);
/** Whether you could lift one of several cards while you are still asked for Kontra or Re: to play it says "Nein". @param {Pick<State, 'choices'>} state */
export const canPick = ({ choices }) => choices.includes(KONTRA) && choices.filter(isCard).length > 1;
/** And whether it can be known what each of them costs. @param {Pick<State, 'view' | 'choices'>} state */
export const canWeigh = state => isForCard(state) && isWeighed(trickOf(state.view));

/** The open cards that are as good as this one, by what you know yourself: nobody else has one between them.
 * @param {Pick<import('./types.ts').Seen, 'tally'>} seen @param {Pick<State, 'view' | 'choices'>} state @param {number} card */
export function alikeTo(seen, { view, choices }, card) {
  // Before the first card of a deal nothing is counted yet, and all that is not yours is with the others.
  const unseen = seen.tally()?.out ?? Array.from({ length: NO }, (_, other) => other).filter(other => !view.hand.includes(other));
  return choices.filter(other => isCard(other) && other !== card && areAlike({ view, hands: [view.hand], unseen }, card, other));
}

/** The cards of the first trick that the KI is clearly against. Later it is counted what they cost, and its shares say nothing of that.
 * @param {Pick<State, 'view' | 'choices'>} state @param {import('./types.ts').Advice} advice @param {number[]} alike */
export const clearlyAgainst = (state, { move, shares }, alike) => (canWeigh(state) ? [] : state.choices.filter(card => isCard(card) && !alike.includes(card) && isFarOff(shares, card, move)));

/** What there is to be said against this card: so many points it costs on average, or that the KI is `far` from it; and null where there is nothing, or nothing known yet.
 * @param {Known | null} tip @param {number | null} card @returns {number | 'far' | null} */
export const warningOf = (tip, card) => (!tip || card === null ? null : tip.against.includes(card) ? 'far' : tip.costs?.[card] || null);
