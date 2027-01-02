/** The engine once more, off the page's thread, for whoever has something counted out that may take longer than a picture (reckoner.js). It answers one question
 * after another: what counting makes of a card at the table; how much less each other card brings than the KI's, for a tip or of a deal that is over; and of such a deal when a card would have been better than the KI's, and what each open card
 * comes to at one step of it. */
import init, { Deal, Review } from '../wasm/schafkopf.js';

/** After so many positions a step is given up, and there is no answer to it. That happens with one of some 350 cards of the first trick, and with none later. */
const MOST = 20_000_000;
const ready = init();

const COUNTS = {
  /** @param {import('./types.ts').Position & { order: number[], hands: Float32Array | null }} asked */
  best({ rules, cards, moves, order, hands }) {
    const deal = Deal.restore(rules, 0, cards, moves);
    try { return deal.best(order, hands); } finally { deal.free(); }
  },
  /** @param {import('./types.ts').Position & { order: number[], hands: Float32Array | null }} asked */
  apart({ rules, cards, moves, order, hands }) {
    const deal = Deal.restore(rules, 0, cards, moves);
    try { return deal.apart(order, hands); } finally { deal.free(); }
  },
  /** @param {import('./types.ts').Position & { card: number, beside: number, hands: Float32Array | null }} asked */
  onlyIf({ rules, cards, moves, card, beside, hands }) {
    const deal = Deal.restore(rules, 0, cards, moves);
    try { return deal.onlyIf(card, beside, hands); } finally { deal.free(); }
  },
  /** Of a deal of the real table it gets what was told there.
   * @param {{ rules: import('./types.ts').Rules, seat: number, cards: number[], moves: number[], hand?: number[], entries?: import('./types.ts').Entry[], step: number }} asked */
  reached({ rules, seat, cards, moves, hand, entries, step }) {
    const review = entries ? Review.real(rules, seat, hand, entries) : Review.of(rules, seat, cards, moves);
    try { return review.reached(step, MOST); } finally { review.free(); }
  },
};

/** @param {{ data: { id: number, what: keyof typeof COUNTS } & any }} event */
self.onmessage = async ({ data: { id, what, ...asked } }) => {
  try {
    await ready;
    self.postMessage({ id, answer: COUNTS[/** @type {keyof typeof COUNTS} */ (what)](asked) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
