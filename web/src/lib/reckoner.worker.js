/** The engine once more, off the page's thread, for whoever has something counted out that may take longer than a picture (reckoner.js). It answers one
 * question after another: what each open card comes to at one step of a deal that is over. */
import init, { Review } from '../wasm/schafkopf.js';

/** After so many positions a step is given up, and there is no answer to it. That happens with one of some 250 cards of the first trick, and with none later. */
const MOST = 20_000_000;
const ready = init();

/** @param {{ data: { id: number, rules: import('./types.ts').Rules, seat: number, cards: number[], moves: number[], step: number } }} event */
self.onmessage = async ({ data: { id, rules, seat, cards, moves, step } }) => {
  try {
    await ready;
    const review = Review.of(rules, seat, cards, moves), reached = review.reached(step, MOST);
    review.free();
    self.postMessage({ id, reached });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
