/** Looks back at a deal that is over, with all hands open: what the KI would have done at each of your decisions, by what you knew then, and what every card
 * would have come to if from there on all four had seen everything. The KI gets one question at a time, and so does the reckoner, always first about the step
 * on show. What they find is kept with the deal. The page has the engine's `Review` from here alone, and that is none of a deal that goes on. */
import * as built from '../wasm/schafkopf.js';
import { found as tipFor, numberOf } from './adviser.js';
import { isSame } from './deals.js';
import { gameOf } from './screen.js';
import { RULES } from './settings.js';

/** @typedef {import('./types.ts').Kept} Kept
 * @typedef {import('./types.ts').Found} Found
 * @typedef {import('./types.ts').Judged} Judged
 * @typedef {import('./types.ts').Advice} Advice
 * @typedef {import('./types.ts').Share} Share
 * @typedef {typeof import('./types.ts').Review} Engine
 * @typedef {ConstructorParameters<typeof import('./types.ts').Reviewer>[0]} Parts
 * What the KI has said to a step.
 * @typedef {Pick<Judged, 'like' | 'advice' | 'game' | 'hidesSau'>} Said
 * One of your decisions. `step` is what is known of it from the start, and `said` the KI's answer. `isMissed`: the last question brought none; `count`: what its
 * cards come to is still to be counted, or that is done, or was lost; `hasStood`: it has been on show.
 * @typedef {{ step: Pick<Judged, 'at' | 'kind' | 'trick' | 'move' | 'view' | 'open' | 'facts' | 'hands' | 'points' | 'after'>, said: Said | null, isMissed: boolean,
 *   count: 'due' | 'done' | 'lost', reached: Judged['reached'], hasStood: boolean }} Decision
 * The deal that is open. `net` is the network whose answers these are. `from`: where to begin, at the first step that is far off, or at the first or the last of
 * all; `isLate`: that has waited long enough. `question` and `count` are what is on its way; `isNew`: something was found that is not kept yet; `stands` is how it
 * stood with the network as the page was told last.
 * @typedef {{ kept: Kept, review: import('./types.ts').Review, over: Judged['view'], bill: import('./types.ts').Bill | null, decisions: Decision[], net: string | null,
 *   from: 'far' | 'first' | 'last', on: number | null, isLate: boolean, timer: ReturnType<typeof setTimeout> | undefined, earlier: Kept | null, later: Kept | null,
 *   question: AbortController | null, count: { nth: number, abort: AbortController } | null, isNew: boolean, stands: string }} Open */

// The engine's moves: 0 to 31 a card, then "Weiter" or "Nein", "Ich spiele", from 34 on the games, and Kontra or Re.
const NO = 32, NAME = 34, KONTRA = 57;
/** Another move is far off if the KI gives it less than the one, and its own at least the other. So much it never gave a move that the engine has put in the
 * place of its own. */
const FAR = .05, CLEAR = .6;
/** Of a "Weiter" or "Nein" of which the KI is as sure as this there is nothing to be said. */
const CERTAIN = .99;
/** So long, in milliseconds, it may take to know where to begin. */
const SOON = 1000;

/** Where the KI errs too often nothing is told of what it would have done.
 * @type {Said} */
const WEAK = { like: 'weak', advice: null, game: null, hidesSau: false };
/** @type {Said} */
const NOTHING = { like: null, advice: null, game: null, hidesSau: false };

export class Reviewer {
  #parts; #Review;
  /** @type {Open | null} */
  #open = null;

  /** @param {Parts} parts @param {Engine} Review */
  constructor(parts, Review = /** @type {any} */ (built).Review) {
    this.#parts = parts;
    this.#Review = Review;
  }

  /** Whether you had anything to decide in this deal. A Sie leaves nothing, and what the engine cannot follow is nothing either.
   * @param {Kept} kept */
  has(kept) {
    try {
      const review = this.#reviewOf(kept), { length } = review.steps();
      review.free();
      return length > 0;
    } catch {
      return false;
    }
  }

  /** Looks at this deal, in place of the one that was open.
   * @param {Kept} kept */
  open(kept) {
    this.#turnTo(kept, 'far');
  }

  /** Another step is looked at. If the KI had no answer to it, it is asked once more.
   * @param {number} nth by its place in `Reviewed.steps` */
  show(nth) {
    const open = this.#open, decision = open?.decisions[nth];
    if (!open || !decision || nth === open.on) return;
    decision.isMissed = false;
    stand(open, nth);
    this.#goOn(open);
  }

  /** To the step before or after, and beyond the first and the last into the deal before or after.
   * @param {-1 | 1} by */
  go(by) {
    const open = this.#open;
    if (!open) return;
    const { on, earlier, later } = open;
    if (on === null) {
      // Whoever does not wait to see where it begins is shown that now.
      open.isLate = true;
      this.#goOn(open);
      return;
    }
    const steps = this.#steps(open), nth = by < 0 ? steps.findLastIndex(({ counts }, at) => counts && at < on) : steps.findIndex(({ counts }, at) => counts && at > on);
    const kept = by < 0 ? earlier : later;
    if (nth >= 0) this.show(nth);
    else if (kept) this.#turnTo(kept, by < 0 ? 'last' : 'first');
  }

  /** The network has changed: it may be there by now, or be another one. Whatever it has not answered it is asked once more. */
  look() {
    const open = this.#open;
    if (!open || open.stands === this.#stands() && !open.decisions.some(({ isMissed }) => isMissed)) return;
    for (const decision of open.decisions) decision.isMissed = false;
    this.#goOn(open);
  }

  /** Nothing more is asked or counted, and what was found is kept. */
  close() {
    if (!this.#open) return;
    this.#leave();
    this.#parts.onChange(null);
  }

  // ---- From one deal to another.

  /** @param {Kept} kept */
  #reviewOf({ seat, cards, moves }) {
    return this.#Review.of(RULES, seat, cards, moves);
  }

  /** @param {Kept} kept @param {Open['from']} from */
  #turnTo(kept, from) {
    if (!this.has(kept)) return;
    this.#leave();
    const review = this.#reviewOf(kept), steps = review.steps(), end = review.at(steps.length - 1);
    for (const move of kept.moves.slice(steps[steps.length - 1].at)) end.play(move);
    const [over, bill] = [end.view(), end.bill()];
    end.free();
    // A deal that could not be kept is the last one that was played.
    const all = this.#parts.deals.all(), at = all.findIndex(other => isSame(other, kept)), [older, newer] = at < 0 ? [all, []] : [all.slice(0, at), all.slice(at + 1)];
    const known = all[at]?.found ?? kept.found;
    const open = this.#open = {
      kept, review, over, bill, decisions: steps.map((step, nth) => decisionOf(review, step, nth, known?.steps?.length === steps.length ? known.steps[nth] : null)), net: known?.net ?? null,
      from, on: null, isLate: false, timer: undefined, earlier: older.findLast(other => this.has(other)) ?? null, later: newer.find(other => this.has(other)) ?? null,
      question: null, count: null, isNew: false, stands: '',
    };
    this.#goOn(open);
  }

  #leave() {
    const open = this.#open;
    if (!open) return;
    this.#open = null;
    clearTimeout(open.timer);
    open.question?.abort();
    open.count?.abort.abort();
    this.#keep(open);
    open.review.free();
  }

  // ---- What is found, one thing after the other.

  /** After every change: it may be known by now where to begin, the page is told, and whoever is free gets his next question. Whoever is told may go on
   * to another step or deal at once.
   * @param {Open} open */
  #goOn(open) {
    this.#begin(open);
    open.stands = this.#stands();
    const { kept, over, bill, on } = open, steps = this.#steps(open), counts = (/** @type {(nth: number) => boolean} */ isThere) => steps.some((step, nth) => step.counts && isThere(nth));
    this.#parts.onChange({
      kept, over, bill, steps, on, earlier: Boolean(open.earlier) || counts(nth => nth < (on ?? 0)), later: Boolean(open.later) || counts(nth => nth > (on ?? 0)),
    });
    if (open !== this.#open) return;
    this.#ask(open);
    this.#count(open);
    if (!open.question && !open.count) this.#keep(open);
  }

  /** @param {Open} open */
  #begin(open) {
    if (open.on !== null) return;
    const on = startIn(this.#steps(open), open.from, open.isLate);
    if (on !== null) stand(open, on);
    else open.timer ??= setTimeout(() => { open.isLate = true; this.#goOn(open); }, SOON);
  }

  /** Asks the KI as for a tip, about the step on show and then about the others in their order.
   * @param {Open} open */
  #ask(open) {
    if (open.question || this.#parts.status().state !== 'ready') return;
    const isKnown = open.net === this.#net(), nth = nextOf(open.on, [...open.decisions.keys()], ({ said, isMissed }) => !isMissed && !(isKnown && said), open.decisions);
    if (nth === undefined) return;
    const { step } = open.decisions[nth], net = this.#net(), deal = open.review.at(nth), question = open.question = new AbortController();
    const answer = tipFor(deal, { view: step.view, choices: step.open }, this.#parts, { rank: 2, signal: question.signal }).then(tip => saidOf(step.move, tip));
    answer.catch(error => (error?.missing === 'weak' ? WEAK : null)).then(said => {
      deal.free();
      if (open !== this.#open) return;
      open.question = null;
      if (net === this.#net()) this.#hear(open, nth, net, said);
      this.#goOn(open);
    });
  }

  /** @param {Open} open @param {number} nth @param {string} net @param {Said | null} said */
  #hear(open, nth, net, said) {
    const decision = open.decisions[nth];
    decision.isMissed = !said;
    if (!said) return;
    // What another network has said goes with the first word of this one.
    if (open.net !== net) for (const other of open.decisions) other.said = null;
    open.net = net;
    decision.said = said;
    open.isNew = true;
  }

  /** Has the cards counted out, of the step on show and then of the others from the last to the first: the first trick takes by far the longest.
   * @param {Open} open */
  #count(open) {
    const { decisions, on } = open, isDue = (/** @type {Decision} */ { count }) => count === 'due';
    if (open.count) {
      // So whoever looks at another step does not wait for it. It is begun again later.
      if (on !== null && on !== open.count.nth && isDue(decisions[on]) && decisions[open.count.nth].step.trick === 0) open.count.abort.abort();
      return;
    }
    const nth = nextOf(on, [...decisions.keys()].reverse(), isDue, decisions);
    if (nth === undefined) return;
    const decision = decisions[nth], abort = new AbortController();
    open.count = { nth, abort };
    this.#parts.reckoner.reached(open.kept, nth, abort.signal).then(reached => {
      decision.reached = reached;
      decision.count = 'done';
      open.isNew = true;
    }, () => { if (!abort.signal.aborted) decision.count = 'lost'; }).then(() => {
      if (open !== this.#open) return;
      open.count = null;
      if (decision.count === 'due') this.#count(open);
      else this.#goOn(open);
    });
  }

  /** @param {Open} open */
  #keep(open) {
    if (!open.isNew) return;
    open.isNew = false;
    this.#parts.deals.found(open.kept, { net: open.net ?? '', steps: open.decisions.map(packed) });
  }

  // ---- What the page is told.

  /** Who is asked. What he says is held to the customs that he is known to break, so once more is known of these he is asked anew. */
  #net() {
    const { net, worse } = this.#parts;
    return `${net()} ${worse()?.length ?? '?'}`;
  }

  #stands() {
    return `${this.#net()} ${this.#parts.status().state}`;
  }

  /** The steps as the page is told of them. What goes without saying leaves the strip, but not while there is nothing else in it, nor once it has been on show.
   * @param {Open} open @returns {Judged[]} */
  #steps(open) {
    const { decisions } = open, { state } = this.#parts.status(), said = decisions.map(({ said }) => (open.net === this.#net() ? said : null));
    const goes = decisions.map(({ step }, nth) => isTrivial(step.move, said[nth])), isAll = goes.every(Boolean);
    return decisions.map(({ step, isMissed, count, reached, hasStood }, nth) => ({
      ...step, ...said[nth] ?? NOTHING, asking: !said[nth] && (state === 'loading' || state === 'ready' && !isMissed), counts: !goes[nth] || isAll || hasStood,
      hand: step.kind === 'card' ? null : handOf(open, nth, said[nth]?.game ?? null), counting: count === 'due', reached,
    }));
  }
}

/** Another step stands on show. @param {Open} open @param {number} nth */
function stand(open, nth) {
  clearTimeout(open.timer);
  open.on = nth;
  open.decisions[nth].hasStood = true;
}

/** Where to begin: at the first step that is far off from what the KI would have done, else at the first. Whoever has come on from another deal begins at the
 * first in any case, or at the last. null as long as an answer that is still to come may change that.
 * @param {Judged[]} steps @param {Open['from']} from @param {boolean} isLate */
function startIn(steps, from, isLate) {
  const order = steps.map((step, nth) => ({ ...step, nth }));
  if (from === 'last') order.reverse();
  for (const { nth, move, asking, like, counts } of order) {
    // Only a "Weiter" or a "Nein" may still go from the strip.
    if (asking && !isLate && steps.length > 1 && (from === 'far' || move === NO)) return null;
    if (from === 'far' ? like === 'far' : counts) return nth;
  }
  return order.find(({ counts }) => counts)?.nth ?? null;
}

/** The step on show if it is one of those that wait for something, else the first of these that is.
 * @param {number | null} on @param {number[]} order @param {(decision: Decision) => boolean} waits @param {Decision[]} decisions */
const nextOf = (on, order, waits, decisions) => (on !== null && waits(decisions[on]) ? on : order.find(nth => waits(decisions[nth])));

// ---- One step.

/** @param {import('./types.ts').Review} review @param {import('./types.ts').Step} step @param {number} nth @param {unknown} known what was found earlier @returns {Decision} */
function decisionOf(review, step, nth, known) {
  const deal = review.at(nth), isCard = step.kind === 'card', open = deal.choices().filter(move => isCard || move >= NO);
  const facts = Object.fromEntries((isCard ? open : []).map(card => [card, /** @type {import('./types.ts').Facts} */ (deal.facts(card))])), view = deal.view();
  deal.free();
  const said = unpackedSaid(known, open), counted = isCard ? unpackedCount(known, open) : null;
  return {
    step: { ...step, view, open, facts, hands: review.hands(nth), points: review.points(nth), after: review.after(nth) }, said, isMissed: false,
    count: isCard && !counted ? 'due' : 'done', reached: counted?.length ? counted : null, hasStood: false,
  };
}

/** What you held, in the game that it was about: the one that is named; else the one that you have named in the end, or that the KI would; and where neither is
 * known a Rufspiel, for which a hand is the same whichever Sau is called.
 * @param {Open} open @param {number} nth @param {Advice | null} game @returns {Judged['hand']} */
function handOf({ review, decisions, over }, nth, game) {
  const yours = over.declarer === 0 ? over.game : null, its = game && gameOf(game.move - NAME), named = decisions[nth].step.view.game ?? yours ?? its ?? gameOf(0), deal = review.at(nth);
  const strength = deal.strength(numberOf(named));
  deal.free();
  return { game: named, strength };
}

/** @param {Share[]} shares @param {number} move */
const partOf = (shares, move) => shares.find(share => share.move === move)?.part ?? 0;

/** Your move beside what a tip would have said. @param {number} move @param {Partial<import('./types.ts').Tip>} tip @returns {Said} */
function saidOf(move, { advice, game = null, hidesSau = false }) {
  const { move: its, shares } = /** @type {Advice} */ (advice), isFar = partOf(shares, move) < FAR && partOf(shares, its) >= CLEAR;
  return { like: move === its ? 'same' : isFar ? 'far' : 'other', advice: advice ?? null, game, hidesSau };
}

/** A "Weiter" or "Nein" that nobody gets wrong. @param {number} move @param {Said | null} said */
const isTrivial = (move, said) => move === NO && said?.like === 'same' && partOf(said.advice?.shares ?? [], NO) >= CERTAIN;

// ---- As it is kept: shares in thousandths, rounded down, so that whatever was 99 in 100 is that again; and without the moves that have none.

/** @param {Advice | null | undefined} advice */
const packedShares = advice => (advice?.shares ?? []).map(({ move, part }) => /** @type {[number, number]} */ ([move, Math.floor(part * 1000)])).filter(([, part]) => part > 0);

/** @param {Decision} decision @returns {Found['steps'][number]} */
const packed = ({ step, said, count, reached }) => ({
  like: said?.like ?? null, move: said?.advice?.move ?? null, by: said?.advice?.by ?? null, shares: packedShares(said?.advice), game: packedShares(said?.game), hidesSau: said?.hidesSau ?? false,
  reached: step.kind === 'card' && count === 'done' ? (reached ?? []).map(({ card, points, paid, all, none }) => [card, points, paid, all ? 8 : none ? 0 : 4]) : null,
});

/** The same back, null if it was not found yet or cannot be read: then it is found anew. @param {any} known @param {number[]} open @returns {Said | null} */
function unpackedSaid(known, open) {
  if (known?.like === 'weak') return WEAK;
  const shares = unpackedShares(known?.shares, move => open.includes(move)), game = unpackedShares(known?.game, move => move >= NAME && move < KONTRA);
  if (!['same', 'other', 'far'].includes(known?.like) || !['ki', 'thin', 'counted'].includes(known.by) || !open.includes(known.move) || !shares) return null;
  return {
    like: known.like, advice: { move: known.move, shares: [...shares, ...open.filter(move => !partOf(shares, move)).map(move => ({ move, part: 0 }))], by: known.by, alone: shares[0].move },
    game: game && { move: game[0].move, shares: game, by: 'ki', alone: game[0].move }, hidesSau: known.hidesSau === true,
  };
}

/** @param {unknown} list @param {(move: number) => boolean} isOpen @returns {Share[] | null} */
function unpackedShares(list, isOpen) {
  const isWhole = Array.isArray(list) && list.length > 0 && list.every(share => Array.isArray(share) && isOpen(share[0]) && share[1] > 0 && share[1] <= 1000);
  return isWhole ? list.map(([move, part]) => ({ move, part: part / 1000 })) : null;
}

/** An empty list if that takes too long. @param {any} known @param {number[]} open @returns {NonNullable<Judged['reached']> | null} */
function unpackedCount(known, open) {
  const list = known?.reached;
  if (!Array.isArray(list) || list.length && list.length !== open.length) return null;
  const isWhole = list.every(one => Array.isArray(one) && one.length === 4 && one.every(Number.isSafeInteger)) && open.every(card => !list.length || list.some(([other]) => other === card));
  return isWhole ? list.map(([card, points, paid, tricks]) => ({ card, points, all: tricks === 8, none: tricks === 0, paid })) : null;
}
