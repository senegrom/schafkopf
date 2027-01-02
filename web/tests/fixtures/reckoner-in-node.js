/** Whoever counts for the KI, without a worker: the built engine does it at once, for the tests and the checks that hold the page to it. */
import { Deal } from './engine.js';

export const reckonerInNode = {
  wake() {},
  async best({ rules, cards, moves }, order, hands) {
    const deal = Deal.restore(rules, 0, cards, moves);
    try { return deal.best(order, hands); } finally { deal.free(); }
  },
  async apart({ rules, cards, moves }, order, hands) {
    const deal = Deal.restore(rules, 0, cards, moves);
    try { return deal.apart(order, hands); } finally { deal.free(); }
  },
  async onlyIf({ rules, cards, moves }, card, beside, hands) {
    const deal = Deal.restore(rules, 0, cards, moves);
    try { return deal.onlyIf(card, beside, hands); } finally { deal.free(); }
  },
};
