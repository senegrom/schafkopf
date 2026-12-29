/** The engine's `Review` as types.ts has it, made of a `Deal` alone: of the engine's own, or of the made-up one. For the hand of another place it deals the same
 * cards once more from there. It counts no cards: for that the page has the reckoner. */
const NO = 32, PLACES = [0, 1, 2, 3];
const sum = numbers => numbers.reduce((all, one) => all + one, 0);

/** Which moves were an answer to what was asked: a card is none to a question for Kontra. */
const answers = (deal, isCard) => deal.choices().filter(move => isCard || move >= NO);

export const reviewOf = Deal => class {
  #rules; #seat; #cards; #moves; #end;

  constructor(rules, seat, cards, moves) {
    [this.#rules, this.#seat, this.#cards, this.#moves] = [rules, seat, cards, moves];
    this.#end = this.#dealt(moves.length);
    if (this.#end.turn() >= 0) {
      this.#end.free();
      throw new Error('this deal goes on');
    }
  }

  static of(rules, seat, cards, moves) { return new this(rules, seat, cards, moves); }

  /** The deal after so many moves, as this place sees it. */
  #dealt(moves, place = 0) { return Deal.restore(this.#rules, (this.#seat + place) % 4, this.#cards, this.#moves.slice(0, moves)); }
  /** What somebody sees there. */
  #seen(moves, place = 0) {
    const deal = this.#dealt(moves, place), view = deal.view();
    deal.free();
    return view;
  }

  steps() {
    const deal = this.#dealt(0), steps = [];
    for (const [at, move] of this.#moves.entries()) {
      const { phase, won } = deal.view(), isCard = phase === 'play';
      if (deal.turn() === 0 && answers(deal, isCard).length > 1) steps.push({ at, kind: isCard ? 'card' : phase, trick: isCard ? sum(won) : null, move });
      deal.play(move);
    }
    deal.free();
    return steps;
  }
  at(step) { return this.#dealt(this.steps()[step].at); }
  hands(step) {
    const { at } = this.steps()[step];
    return PLACES.map(place => this.#seen(at, place).hand);
  }
  /** At the page's own table every hand is known in the end. */
  isOpen() { return true; }
  closed() { return [0, 0, 0, 0]; }
  view() { return this.#end.view(); }
  bill() { return this.#end.bill(); }
  partners() { const { partner } = this.view(); return partner === null ? [] : [partner]; }
  points(step) {
    const tricks = this.#end.bill()?.all.slice(0, this.steps()[step].trick ?? 0) ?? [];
    return PLACES.map(place => sum(tricks.map(({ best, points }) => (best === place ? points : 0))));
  }
  after(step) {
    const { trick } = this.steps()[step];
    return trick === null ? null : this.#end.bill().all[trick];
  }
  free() { this.#end.free(); }
};
