/** Looks back at a deal that is over, with all hands open, or of one with real cards that has ended early with all of them that anybody has seen: what the KI would have done at each of your decisions, by what you knew then, and what every card
 * would have come to if from there on all four had seen everything. And when all of that is there, it is looked for when a card of yours that has cost something would have been the better one. The KI gets one question at a time, and so does the reckoner, always first about the step
 * on show. What they find is kept with the deal. Where nobody looks at it, and only what your cards have cost is to be known (`isBrief`), nothing else is asked. Beside this module only the reckoner's worker is given the engine's `Review`, for all hands are in it. */
import { Review as Built } from '../wasm/schafkopf.js';
import { chosen, numberOf } from './adviser.js';
import { areAlike } from './alike.js';
import { costsIn, isUnjudged, isWeighed, oftenIn } from './cost.js';
import { isReal, isSame } from './deals.js';
import { reasonFor } from './reasons.js';
import { gameOf } from './screen.js';
import { RULES } from './settings.js';
import { isFarOff, partOf } from './shares.js';
import { sumOf } from './sum.js';

/** @typedef {import('./types.ts').Kept | import('./types.ts').RealKept} Kept
 * @typedef {import('./types.ts').Found} Found
 * @typedef {import('./types.ts').Judged} Judged
 * @typedef {import('./types.ts').Advice} Advice
 * @typedef {import('./types.ts').Share} Share
 * @typedef {typeof import('./types.ts').Review} Engine
 * @typedef {ConstructorParameters<typeof import('./types.ts').Reviewer>[0]} Parts
 * @typedef {import('./types.ts').Apart} Apart
 * @typedef {import('./types.ts').OnlyIf} OnlyIf
 * What the KI has said to a step, and why, if a rule of thumb says it. Of a card that can be weighed it is no more than another one that is not the KI's, and never `far`: that says what it has cost (`likeOf`).
 * @typedef {Pick<Judged, 'like' | 'advice' | 'game' | 'reason'>} Said
 * One of your decisions. `nth` is its place among the engine's steps; `step` is what is known of it from the start, `asked` the question as the KI is asked it, and `said` its answer. `isMissed`: its last question brought none; `count`: what its
 * cards come to is still due, done, or lost for this time; `weighed`: the same of what each of them costs beside the KI's, `costs`, and `apart` has that counted as long as it is due, if the KI was asked since the deal is open; `often`: in how many deals each of them is worse, and better; `sought`: the same of where these points come from, which is when your card would have been the better one,
 * `only`, and has to be looked for by `onlyIf`, and that `often` itself where an older version has not kept it; `room`: what of this was still to come while it was on show; `hasStood`: it has been that.
 * @typedef {{ nth: number, step: Pick<Judged, 'at' | 'kind' | 'trick' | 'move' | 'view' | 'open' | 'facts' | 'hands' | 'points' | 'after' | 'lies' | 'closed' | 'unseen'>, asked: import('./types.ts').Question, said: Said | null, isMissed: boolean,
 *   count: 'due' | 'done' | 'lost', reached: Judged['reached'], weighed: 'due' | 'done' | 'lost', costs: Judged['costs'], apart: Apart | null,
 *   often: Judged['often'], sought: 'due' | 'done' | 'lost', only: Judged['only'], onlyIf: OnlyIf | null, room: Judged['room'], hasStood: boolean }} Decision
 * The deal that is open. `isOpen`: all four hands are known; `many`: so many steps the engine has, also those that are left out (`decisionsIn`). `net` is the name of the KI whose answers these are: another version of the game may have had another one. `from`: where to begin, at what there is
 * most to be seen of, or at the first or the last step; `isLate`: that has been awaited long enough. `question` and `count` are on their way; `isNew`: something was found
 * that is not kept yet; `stands` is how it stood with the network as the page was told last.
 * @typedef {{ kept: Kept, review: import('./types.ts').Review, isOpen: boolean, many: number, over: Judged['view'], bill: import('./types.ts').Ended | null, decisions: Decision[], net: string | null,
 *   from: 'most' | 'first' | 'last', on: number | null, isLate: boolean, timer: ReturnType<typeof setTimeout> | undefined, earlier: Kept | null, later: Kept | null,
 *   question: AbortController | null, count: { nth: number, abort: AbortController } | null, isNew: boolean, stands: string }} Open */

// The engine's moves: 0 to 31 a card, then "Weiter" or "Nein", "Ich spiele", from 34 on the games, from 47 on each of them as a Tout, and Kontra or Re.
const NO = 32, NAME = 34, TOUT = 47, KONTRA = 57;
/** A move that the KI is less for than this it hardly ever makes, and so has not learned what comes of it. */
const HARDLY = .01;
/** Of a "Weiter" or "Nein" of which the KI is as sure as this there is nothing to be said. */
const CERTAIN = .99;
/** With one of these it was perhaps only said on the sheet for the bill that whoever played has won, or lost, and nobody has counted them (real.js). */
const UNCOUNTED = [60, 61], ALL = 120;
/** So long, in milliseconds, it may take to know where to begin. */
const SOON = 1000;

/** @type {Said} */
const NOTHING = { like: null, advice: null, game: null, reason: null };
/** You have named a game with a hand on which the KI would have passed, and so it has none for you. @type {Said} */
const PASSED = { ...NOTHING, like: 'passed' };

export class Reviewer {
  #parts; #Review;
  /** @type {Open | null} */
  #open = null;
  #isResting = false;

  /** @param {Parts} parts @param {Engine} Review */
  constructor(parts, Review = Built) {
    this.#parts = parts;
    this.#Review = Review;
  }

  /** Whether you had anything to decide in this deal. A Sie leaves nothing, and what the engine cannot follow is nothing either.
   * @param {Kept} kept */
  has(kept) {
    try {
      const review = this.#reviewOf(kept), { length } = decisionsIn(review, kept);
      review.free();
      return length > 0;
    } catch {
      return false;
    }
  }

  /** What a list says of this deal, by what was found in it and without asking anybody. What is still missing for the sum of what your cards have cost leaves that open, as does what another KI has said.
   * @param {Kept} kept @returns {import('./types.ts').Summed} */
  sumUp(kept) {
    let review = null;
    try {
      review = this.#reviewOf(kept);
      const every = review.steps(), known = kept.found?.net === this.#parts.net && kept.found.steps?.length === every.length ? kept.found.steps : null, decisions = decisionsIn(review, kept, every);
      return { kept, ...endOf(review, kept), decided: decisions.length > 0, sum: known && sumIn(review, decisions, known) };
    } catch {
      return { kept, over: null, bill: null, decided: false, sum: null };
    } finally {
      review?.free();
    }
  }

  /** Looks at this deal, in place of the one that was open.
   * @param {Kept} kept */
  open(kept) {
    this.#turnTo(kept, 'most');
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

  /** It stands otherwise with the network, which may be there by now. Whatever it has not answered it is asked once more. */
  look() {
    const open = this.#open;
    if (!open || open.stands === this.#parts.status().state && !open.decisions.some(({ isMissed }) => isMissed)) return;
    for (const decision of open.decisions) decision.isMissed = false;
    this.#goOn(open);
  }

  /** Somebody plays on from here at the side table. The deal stays open at its step, but nothing is asked, counted or kept meanwhile, so that the table has the KI and its counting
   * for itself; and then all that goes on.
   * @param {boolean} isResting */
  rest(isResting) {
    this.#isResting = isResting;
    const open = this.#open;
    if (!open) return;
    if (!isResting) return this.#goOn(open);
    open.question?.abort();
    open.count?.abort.abort();
  }

  /** Nothing more is asked or counted, and what was found is kept. */
  close() {
    if (!this.#open) return;
    this.#leave();
    this.#parts.onChange(null);
  }

  // ---- From one deal to another.

  /** @param {Kept} kept */
  #reviewOf(kept) {
    return isReal(kept) ? this.#Review.real(RULES, kept.seat, kept.hand, kept.entries) : this.#Review.of(RULES, kept.seat, kept.cards, kept.moves);
  }

  /** @param {Kept} kept @param {Open['from']} from */
  #turnTo(kept, from) {
    if (!this.has(kept)) return;
    this.#leave();
    const review = this.#reviewOf(kept), steps = decisionsIn(review, kept), many = review.steps().length, isOpen = review.isOpen(), unseen = isOpen ? [] : unseenIn(kept), { over, bill } = endOf(review, kept);
    // A deal that could not be kept is the last one that was played.
    const all = this.#parts.deals.all(), at = all.findIndex(other => isSame(other, kept)), [older, newer] = at < 0 ? [all, []] : [all.slice(0, at), all.slice(at + 1)];
    const known = all[at]?.found ?? kept.found, net = known?.net ?? null, decisions = steps.map(({ step, nth }) => decisionOf(review, step, nth, unseen, known?.steps?.length === many ? known.steps[nth] : null));
    if (net !== this.#parts.net || decisions.some(decision => !decision.said || decision.weighed === 'due' || isUnsought(decision))) this.#parts.needs();
    const open = this.#open = {
      kept, review, isOpen, many, over, bill, decisions, net, from, on: null, isLate: false, timer: undefined, earlier: older.findLast(other => this.has(other)) ?? null, later: newer.find(other => this.has(other)) ?? null,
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
    if (this.#isResting) return;
    this.#begin(open);
    open.stands = this.#parts.status().state;
    const { kept, isOpen, over, bill, on } = open, steps = this.#steps(open), counts = (/** @type {(nth: number) => boolean} */ isThere) => steps.some((step, nth) => step.counts && isThere(nth));
    this.#parts.onChange({
      kept, isOpen, over, bill, steps, on, earlier: Boolean(open.earlier) || counts(nth => nth < (on ?? 0)), later: Boolean(open.later) || counts(nth => nth > (on ?? 0)),
    });
    if (open !== this.#open) return;
    this.#ask(open);
    this.#count(open);
    if (!open.question && !open.count) this.#keep(open);
  }

  /** @param {Open} open */
  #begin(open) {
    if (open.on !== null || this.#parts.isBrief) return;
    const on = startIn(this.#steps(open), open.from, { isLate: open.isLate, isReady: this.#parts.status().state === 'ready', isLost: (open.bill?.paid[0] ?? 0) < 0 });
    if (on !== null) stand(open, on);
    else open.timer ??= setTimeout(() => { open.isLate = true; this.#goOn(open); }, SOON);
  }

  /** Asks the KI as for a tip, about the step on show and then about the others in their order, and has it counted at once what your card has cost beside its own. Where you played as it
   * would have, that is only told of a card that you ask about, and comes after all the rest, or not at all where nobody looks at it. And once the cards are counted out with open hands too it is looked for when a card of yours would have been the better one. What was kept says no more than what the KI would have done, so if there is still something to
   * be counted it is asked once more.
   * @param {Open} open */
  #ask(open) {
    if (open.question) return;
    const { decisions, on } = open, all = [...decisions.keys()], isReady = this.#parts.status().state === 'ready', isKnown = open.net === this.#parts.net;
    const lacks = (/** @type {Decision} */ { said, isMissed }) => isReady && !isMissed && !(isKnown && said);
    const isDue = (/** @type {Decision} */ { said, isMissed, weighed, apart }) => isKnown && said !== null && weighed === 'due' && (apart !== null || isReady && !isMissed);
    const isLast = (/** @type {Decision} */ decision) => isKnown && isUnsought(decision) && (decision.onlyIf !== null || isReady && !decision.isMissed) && !decisions.some(({ count }) => count === 'due');
    const nth = nextOf(on, all, decision => lacks(decision) || isDue(decision) && decision.said?.like !== 'same', decisions) ?? (this.#parts.isBrief ? undefined : nextOf(on, all, isDue, decisions) ?? nextOf(on, all, isLast, decisions));
    if (nth === undefined) return;
    const decision = decisions[nth], { step, asked, nth: at, apart, onlyIf } = decision, question = open.question = new AbortController();
    if (apart && (decision.weighed === 'due' || lacksOften(decision))) return this.#weigh(open, decision, apart, question);
    if (onlyIf && isUnsought(decision)) return this.#seek(open, decision, onlyIf, question);
    const deal = open.review.at(at), answer = chosen(deal, this.#parts, { rank: 2, signal: question.signal }).then(its => ({ said: withReason(step, asked, saidOf(step, its)), apart: its.apart, onlyIf: its.onlyIf }));
    answer.catch(error => ({ said: error?.missing === 'passed' ? PASSED : null, apart: null, onlyIf: null })).then(its => {
      deal.free();
      if (open !== this.#open) return;
      open.question = null;
      // One that was called off says nothing of the KI, and is asked again.
      if (!question.signal.aborted) this.#hear(open, nth, its);
      this.#goOn(open);
    });
  }

  /** @param {Open} open @param {number} nth @param {{ said: Said | null, apart: Apart | null, onlyIf: OnlyIf | null }} its */
  #hear(open, nth, { said, apart, onlyIf }) {
    const decision = open.decisions[nth], { net } = this.#parts;
    decision.isMissed = !said;
    if (!said) return;
    // What another network has said goes with the first word of this one, and what was counted by it.
    if (open.net !== net) for (const other of open.decisions) Object.assign(other, { said: null, costs: null, weighed: isWeighed(other.step.trick) ? 'due' : 'done', often: null, sought: 'due', only: null });
    open.net = net;
    if (decision.costs) {
      // It was asked only for what it thinks of the other hands, and what it has said stands.
      Object.assign(decision, { apart, onlyIf });
      if (!onlyIf || said.advice?.move !== decision.said?.advice?.move) decision.sought = 'lost';
      return;
    }
    Object.assign(decision, { said, apart, onlyIf });
    if (!apart) decision.weighed = 'done';
    open.isNew = true;
  }

  /** Has it counted how much less each other card would have brought than the KI's. Of a card of which that is known only how often stays to be told. @param {Open} open @param {Decision} decision @param {Apart} apart @param {AbortController} question */
  #weigh(open, decision, apart, question) {
    this.#await(open, question, apart(question.signal), counted => {
      const costs = decision.costs ?? (counted && costsIn(decision.step.trick ?? 0, counted));
      Object.assign(decision, { costs, often: counted && costs && oftenIn(counted, costs), weighed: 'done', apart: null, ...(!counted && { sought: 'lost' }) });
    }, () => Object.assign(decision, decision.weighed === 'due' ? { weighed: 'lost' } : { sought: 'lost' }));
  }

  /** Has it looked for when your card would have been better than the KI's. @param {Open} open @param {Decision} decision @param {OnlyIf} onlyIf @param {AbortController} question */
  #seek(open, decision, onlyIf, question) {
    const { step, said } = decision;
    this.#await(open, question, onlyIf(step.move, said?.advice?.move ?? step.move, question.signal), only => Object.assign(decision, { only, sought: 'done', onlyIf: null }), () => { decision.sought = 'lost'; });
  }

  /** Something that is counted for the KI: it goes on as soon as that is there, or is lost for this time. What was called off is still due.
   * @template Of @param {Open} open @param {AbortController} question @param {Promise<Of>} counted @param {(counted: Of) => void} take @param {() => void} lose */
  #await(open, question, counted, take, lose) {
    counted.then(answer => { take(answer); open.isNew = true; }, () => { if (!question.signal.aborted) lose(); }).then(() => {
      if (open !== this.#open) return;
      open.question = null;
      this.#goOn(open);
    });
  }

  /** Has the cards counted out, of the step on show and then of the others from the last to the first: the first trick takes by far the longest, and if it is not on show it is not begun before
   * the KI has come to its end, which has its own cards counted by the same worker.
   * @param {Open} open */
  #count(open) {
    if (this.#isResting || this.#parts.isBrief) return;
    const { decisions, on, question } = open, isDue = (/** @type {Decision} */ { count }) => count === 'due';
    if (open.count) {
      // So whoever looks at another step does not wait for it. It is begun again later.
      if (on !== null && on !== open.count.nth && isDue(decisions[on]) && decisions[open.count.nth].step.trick === 0) open.count.abort.abort();
      return;
    }
    const nth = nextOf(on, [...decisions.keys()].reverse(), isDue, decisions);
    if (nth === undefined || nth !== on && question && decisions[nth].step.trick === 0) return;
    const decision = decisions[nth], abort = new AbortController();
    open.count = { nth, abort };
    this.#parts.reckoner.reached(open.kept, decision.nth, abort.signal).then(reached => {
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
    // One that is left out keeps its place, for the bill may be put right and have it back.
    const steps = Array.from({ length: open.many }, (_, nth) => { const decision = open.decisions.find(one => one.nth === nth); return decision ? packed(decision, open.isOpen) : UNFOUND; });
    this.#parts.deals.found(open.kept, { net: open.net ?? '', steps });
  }

  // ---- What the page is told.

  /** The steps as the page is told of them. What goes without saying leaves the strip, but not while there is nothing else in it, nor once it has been on show; and it is
   * none of those by which is told how often you did as the KI.
   * @param {Open} open @returns {Judged[]} */
  #steps(open) {
    const { decisions } = open, { state } = this.#parts.status(), isKnown = open.net === this.#parts.net, said = decisions.map(({ said }) => (isKnown ? said : null));
    const tells = whichTell(decisions.map(({ step }) => step), said);
    const isToCome = (/** @type {boolean} */ isMissed) => state === 'loading' || state === 'ready' && !isMissed;
    return decisions.map((decision, nth) => {
      const { step, isMissed, count, reached, weighed, costs, apart, often, only, onlyIf, hasStood } = decision, weighing = said[nth] !== null && weighed === 'due' && (apart !== null || isToCome(isMissed));
      const seeking = isKnown && isUnsought(decision) && (onlyIf !== null || isToCome(isMissed));
      if (nth === open.on) keepRoom(decision, weighing || seeking && lacksOften(decision), seeking);
      return {
        ...step, ...said[nth] ?? NOTHING, like: likeOf(step, said[nth], costs), asking: !said[nth] && isToCome(isMissed), counts: tells[nth] || hasStood, tells: tells[nth],
        hand: step.kind === 'card' ? null : handOf(open, nth, said[nth]?.game ?? null), counting: count === 'due', reached, weighing, costs: isKnown ? costs : null, often: isKnown ? often : null, seeking, only: isKnown ? only : null, room: decision.room,
      };
    });
  }
}

/** The cards that nobody has shown to the end of this deal. @param {Kept} kept */
function unseenIn(kept) {
  const seen = new Set(isReal(kept) ? [...kept.hand, ...kept.entries.map(({ move }) => move)] : kept.cards);
  return Array.from({ length: NO }, (_, card) => card).filter(card => !seen.has(card));
}

/** The deal as it stood in the end, and how it has ended. One with real cards that has ended early has no bill of the engine's: what somebody has told for it holds, but for a
 * number of Augen that nobody may have counted, or that belongs to another game than the one that was played here. And who has played together is told where it is certain by the
 * cards, or else as the bill has it, if that can be.
 * @param {import('./types.ts').Review} review @param {Kept} kept @returns {Pick<Open, 'over' | 'bill'>} */
function endOf(review, kept) {
  const over = review.view(), bill = review.bill();
  if (bill || !isReal(kept) || !kept.told) return { over, bill };
  const { told, paid } = kept, { declarer, game } = over, among = /** @type {import('./types.ts').Place[]} */ (review.partners()), isAsPlayed = told.declarer === declarer && told.kind === game?.kind;
  const partner = among.length === 1 ? among[0] : isAsPlayed ? among.find(place => place === told.partner) ?? null : null, isSettled = game?.kind !== 'ruf' || partner !== null;
  const isCounted = isAsPlayed && isSettled && partner === told.partner && !told.tout && told.points !== null && !UNCOUNTED.includes(told.points), points = told.points ?? 0;
  return {
    over: { ...over, partner, stake: (told.kontra ? 2 : 1) * (told.re ? 2 : 1) },
    bill: { side: isSettled && declarer !== null ? [declarer, ...partner === null ? [] : [partner]] : null, points: isCounted ? [points, ALL - points] : null, paid: [paid] },
  };
}

/** Your decisions, each with its place among the engine's steps. That nobody has said Kontra, Re or Tout is only taken to be so at the real table as long as nobody tells it, and
 * where the bill of a deal that ended early says otherwise, nobody knows who has said it and when: then what you answered there is not known either, and is left out. So is the
 * game that you have named, if it was a Tout by the one and none by the other.
 * @param {import('./types.ts').Review} review @param {Kept} kept */
function decisionsIn(review, kept, every = review.steps()) {
  const steps = every.map((step, nth) => ({ step, nth })), told = isReal(kept) ? kept.told : null;
  if (!told) return steps;
  const { stake, game } = review.view(), isTout = Boolean(told.tout) !== Boolean(game?.tout), /** @type {Partial<Record<Judged['kind'], boolean>>} */ isUnknown = { kontra: Boolean(told.kontra) !== stake > 1, re: Boolean(told.re) !== stake > 2, tout: isTout, name: isTout };
  return steps.filter(({ step }) => !isUnknown[step.kind]);
}

/** What your cards have cost by what is known of each step, null as long as that may still change.
 * @param {import('./types.ts').Review} review @param {ReturnType<typeof decisionsIn>} decisions @param {unknown[]} known */
function sumIn(review, decisions, known) {
  const all = decisions.map(({ step, nth }) => {
    const deal = review.at(nth), open = openIn(deal, step);
    deal.free();
    return { step, ...keptOf(known[nth], open, step) };
  }), tells = whichTell(decisions.map(({ step }) => step), all.map(({ said }) => said));
  const steps = all.map(({ step, said, weighed, costs }, nth) => ({ trick: step.trick, move: step.move, like: likeOf(step, said, costs), costs, tells: tells[nth], asking: !said, weighing: said !== null && weighed === 'due' })), sum = sumOf(steps);
  return sum?.cost || !steps.some(isUnjudged) ? sum : null;
}

/** Another step stands on show. @param {Open} open @param {number} nth */
function stand(open, nth) {
  clearTimeout(open.timer);
  if (open.on !== null) open.decisions[open.on].room = null;
  open.on = nth;
  open.decisions[nth].hasStood = true;
}

/** Whatever is still to come of where the points come from has its room from now on, and keeps it as long as the step stands on show, also if it comes to less or to nothing. The next time it is known, and takes no more than it needs.
 * @param {Decision} decision @param {boolean} areCosts @param {boolean} isOnly */
function keepRoom(decision, areCosts, isOnly) {
  if (areCosts) decision.room = 'costs';
  else if (isOnly) decision.room ??= 'only';
}

/** Where to begin. After a deal that you have lost it is the last card of yours with which it was lost, by what the cards come to with open hands: whatever was lost before that
 * the others have given back. Else it is the first step that is far off from what the KI would have done; else the first of the strip, or as long as the KI has not said
 * something of each the first card, of which there is most to be seen without it. Whoever has come on from another deal begins at the first step in any case, or at the last.
 * null as long as something that will come soon may change that: an answer of a KI that is ready, with what your card has cost beside its own, or for a lost deal what a card comes to.
 * @param {Judged[]} steps @param {Open['from']} from @param {{ isLate: boolean, isReady: boolean, isLost: boolean }} how @returns {number | null} */
function startIn(steps, from, { isLate, isReady, isLost }) {
  const isAsked = (/** @type {Judged} */ step) => isUnjudged(step) && isReady && !isLate && steps.length > 1;
  if (from !== 'most') {
    const nth = from === 'last' ? steps.findLastIndex(({ counts }) => counts) : steps.findIndex(({ counts }) => counts);
    // Only a "Weiter" or a "Nein" may still go from the strip.
    return nth < 0 || steps[nth].move === NO && isAsked(steps[nth]) ? null : nth;
  }
  /** In this order the first that is one, null while one before it may still become one, and undefined if there is none.
   * @param {number[]} order @param {(step: Judged) => boolean} is @param {(step: Judged) => boolean} mayBe */
  const firstOf = (order, is, mayBe) => { const nth = order.find(nth => is(steps[nth]) || mayBe(steps[nth])); return nth === undefined ? undefined : is(steps[nth]) ? nth : null; };
  const all = [...steps.keys()], lost = isLost ? firstOf([...all].reverse(), hasLostIt, ({ counting }) => counting && !isLate) : undefined;
  const begins = lost === undefined ? firstOf(all, ({ like }) => like === 'far', isAsked) : lost;
  if (begins !== undefined) return begins;
  const isTold = steps.every(({ like }) => like), card = steps.findIndex(({ kind }) => kind === 'card'), first = steps.findIndex(({ counts }) => counts);
  return isTold || card < 0 ? first : card;
}

/** Whether with open cards your side would still have won before this card of yours, and not after it. @param {Judged} step */
const hasLostIt = ({ move, reached }) => Boolean(reached?.some(({ paid }) => paid > 0) && reached.some(({ card, paid }) => card === move && paid < 0));

/** The step on show if it is one of those that wait for something, else the first of these that is.
 * @param {number | null} on @param {number[]} order @param {(decision: Decision) => boolean} waits @param {Decision[]} decisions */
const nextOf = (on, order, waits, decisions) => (on !== null && waits(decisions[on]) ? on : order.find(nth => waits(decisions[nth])));

/** Whether there is a card that costs something, and nobody knows in how many deals: an older version has not kept that. @param {Pick<Decision, 'weighed' | 'costs' | 'often'>} decision */
const lacksOften = ({ weighed, costs, often }) => weighed === 'done' && !often && Object.values(costs ?? {}).some(Boolean);
/** Whether it was not looked for yet where the points come from: that, and of a card of yours that has cost something when it would have been the better one. @param {Decision} decision */
const isUnsought = decision => decision.sought === 'due' && (lacksOften(decision) || decision.often !== null && likeOf(decision.step, decision.said, decision.costs) === 'far');

// ---- One step.

/** @param {import('./types.ts').Review} review @param {import('./types.ts').Step} step @param {number} nth @param {number[]} unseen
 * @param {unknown} known what was found earlier @returns {Decision} */
function decisionOf(review, step, nth, unseen, known) {
  const deal = review.at(nth), isCard = step.kind === 'card', open = openIn(deal, step);
  const facts = Object.fromEntries((isCard ? open : []).map(card => [card, /** @type {import('./types.ts').Facts} */ (deal.facts(card))])), view = deal.view(), asked = deal.question();
  deal.free();
  const { said, ...its } = keptOf(known, open, step), isCounted = isCard && !unseen.length, counted = isCounted ? unpackedCount(known, open) : null;
  return {
    nth, asked, step: { ...step, view, open, facts, hands: review.hands(nth), closed: review.closed(nth), unseen, points: review.points(nth), after: review.after(nth), lies: isCard ? null : view.trick?.cards[0] ?? null }, said: said && withReason({ view, move: step.move }, asked, said), isMissed: false,
    count: isCounted && !counted ? 'due' : 'done', reached: counted?.length ? counted : null, ...its, apart: null, onlyIf: null, room: null, hasStood: false,
  };
}

/** What was an answer to what was asked at this step: a card is none to a question for Kontra. @param {import('./types.ts').Deal} deal @param {import('./types.ts').Step} step */
const openIn = (deal, { kind }) => deal.choices().filter(move => kind === 'card' || move >= NO);

/** What the KI has said to a step and what your cards have cost there, and when yours would have been the better one, as it was kept. @param {unknown} known @param {number[]} open @param {import('./types.ts').Step} step
 * @returns {Pick<Decision, 'said' | 'weighed' | 'costs' | 'often' | 'sought' | 'only'>} */
function keptOf(known, open, { trick }) {
  const said = unpackedSaid(known, open, trick), weighs = isWeighed(trick), list = weighs && said ? unpackedCosts(known, open) : null, costs = list?.length ? Object.fromEntries(list) : null, often = costs && unpackedOften(known, costs), only = often && unpackedOnly(known);
  return { said, weighed: weighs && !list ? 'due' : 'done', costs, often, sought: only ? 'done' : 'due', only: only?.[0] ?? null };
}

/** What you held, in the game that it was about: the one that is named; else the one that you have named in the end, or that the KI would; and where neither is
 * known a Rufspiel, for which a hand is the same whichever Sau is called. Asked for Kontra or Re after your own lead you are told of the hand that you led from.
 * @param {Open} open @param {number} nth @param {Advice | null} game @returns {Judged['hand']} */
function handOf({ review, decisions, over }, nth, game) {
  const { view, lies } = decisions[nth].step, led = lies === null ? -1 : decisions.findIndex(({ step }) => step.trick === 0);
  const yours = over.declarer === 0 ? over.game : null, its = game && gameOf(game.move - NAME), named = view.game ?? yours ?? its ?? gameOf(0), deal = review.at(decisions[led < 0 ? nth : led].nth);
  const strength = deal.strength(numberOf(named));
  deal.free();
  return { game: named, strength };
}

/** Your move beside what the KI would have done. Whether a card that can be weighed is far off its shares do not say, but only what it has cost. And as the KI hardly ever
 * names a game as a Tout it has not learned what that is worth, and is no measure for a Tout of yours.
 * @param {Decision['step']} step @param {Awaited<ReturnType<typeof chosen>>} its @returns {Said} */
function saidOf(step, { advice, game }) {
  const { move, kind, trick } = step, { move: its, shares } = advice, part = partOf(shares, move);
  const isFar = !isWeighed(trick) && isFarOff(shares, move, its);
  const like = move === its || kind === 'card' && areAlike(step, move, its) ? 'same' : kind === 'name' && move >= TOUT && part < HARDLY ? 'tout' : isFar ? 'far' : 'other';
  return { ...NOTHING, like, advice, game: game && { move: game.move, shares: game.shares, by: game.by, alone: game.alone } };
}

/** Your move beside the KI's, by what it has cost where that is known. @param {Pick<Judged, 'move'>} step @param {Said | null} said @param {Decision['costs']} costs @returns {Judged['like']} */
const likeOf = ({ move }, said, costs) => (said?.like === 'other' && costs?.[move] ? 'far' : said?.like ?? null);

/** Why the KI would have done so, as behind a tip: it follows from what it said, and is not kept. Where it wanted something else than you did, a rule that your own
 * move keeps as well is no reason for that.
 * @param {Pick<Decision['step'], 'view' | 'move'>} step @param {import('./types.ts').Question} asked @param {Said} said @returns {Said} */
const withReason = ({ view, move }, asked, said) => ({ ...said, reason: reasonFor(view, asked, said, said.like === 'same' ? null : move) });

/** A "Weiter" or "Nein" that nobody gets wrong. @param {number} move @param {Said | null} said */
const isTrivial = (move, said) => move === NO && said?.like === 'same' && partOf(said.advice?.shares ?? [], NO) >= CERTAIN;
/** Of which steps something is to be said: of all but those, unless there is nothing else. @param {Pick<Judged, 'move'>[]} steps @param {(Said | null)[]} said */
function whichTell(steps, said) {
  const goes = steps.map(({ move }, nth) => isTrivial(move, said[nth])), isAll = goes.every(Boolean);
  return goes.map(isOne => !isOne || isAll);
}

// ---- As it is kept: shares in thousandths, rounded down, so that whatever was 99 in 100 is that again; and without the moves that have none.

/** @param {Advice | null | undefined} advice */
const packedShares = advice => (advice?.shares ?? []).map(({ move, part }) => /** @type {[number, number]} */ ([move, Math.floor(part * 1000)])).filter(([, part]) => part > 0);

/** @param {Decision} decision @param {boolean} isOpen @returns {Found['steps'][number]} */
const packed = ({ step, said, count, reached, weighed, costs, often, sought, only }, isOpen) => ({
  like: likeOf(step, said, costs), move: said?.advice?.move ?? null, by: said?.advice?.by ?? null, shares: packedShares(said?.advice), game: packedShares(said?.game),
  reached: isOpen && step.kind === 'card' && count === 'done' ? (reached ?? []).map(({ card, points, paid, all, none }) => [card, points, paid, all ? 8 : none ? 0 : 4]) : null,
  costs: said && weighed === 'done' ? Object.entries(costs ?? {}).map(([card, points]) => [Number(card), points]) : null,
  often: said && often ? Object.entries(often).map(([card, [worse, better]]) => [Number(card), worse, better]) : null, only: !said || sought !== 'done' ? null : only ? [only.place, only.card, only.suit] : [],
});

/** As of a step to which nothing was found. @type {Found['steps'][number]} */
const UNFOUND = { like: null, move: null, by: null, shares: [], game: [], reached: null, costs: null, often: null, only: null };

/** The same back, null if it was not found yet or cannot be read: then it is found anew. @param {any} known @param {number[]} open @param {number | null} trick @returns {Said | null} */
function unpackedSaid(known, open, trick) {
  if (known?.like === 'passed') return PASSED;
  const shares = unpackedShares(known?.shares, move => open.includes(move)), game = unpackedShares(known?.game, move => move >= NAME && move < KONTRA);
  if (!['same', 'other', 'far', 'tout'].includes(known?.like) || !['ki', 'counted'].includes(known.by) || !open.includes(known.move) || !shares) return null;
  return {
    ...NOTHING, like: known.like === 'far' && isWeighed(trick) ? 'other' : known.like, advice: { move: known.move, shares: [...shares, ...open.filter(move => !partOf(shares, move)).map(move => ({ move, part: 0 }))], by: known.by, alone: shares[0].move },
    game: game && { move: game[0].move, shares: game, by: 'ki', alone: game[0].move },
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

/** What each card but the KI's costs beside that one, and an empty list if it could not be counted. @param {any} known @param {number[]} open @returns {[number, number][] | null} */
function unpackedCosts(known, open) {
  const list = known.costs, others = open.filter(card => card !== known.move);
  const isWhole = Array.isArray(list) && list.every(one => Array.isArray(one) && one.length === 2 && Number.isSafeInteger(one[1]) && one[1] >= 0);
  return isWhole && (!list.length || list.length === others.length && others.every(card => list.some(([other]) => other === card))) ? list : null;
}

/** In how many deals each card that costs something is worse, and better, null if that is not known of every one of them. @param {any} known @param {Record<number, number>} costs @returns {Judged['often']} */
function unpackedOften(known, costs) {
  const list = known.often, dear = Object.keys(costs).filter(card => costs[Number(card)]);
  const isWhole = Array.isArray(list) && list.length === dear.length && list.every(one => Array.isArray(one) && one.length === 3 && one.every(Number.isSafeInteger) && one[1] >= 0 && one[2] >= 0 && one[1] + one[2] <= 1001) && dear.every(card => list.some(([other]) => String(other) === card));
  return isWhole ? Object.fromEntries(list.map(([card, worse, better]) => [card, [worse, better]])) : null;
}

/** When your card would have been the better one, in a list that is empty if there is no such case, and null if nobody has looked for it. @param {any} known @returns {import('./types.ts').Only[] | null} */
function unpackedOnly(known) {
  const list = known.only;
  if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? [] : null;
  const [place, card, suit] = list, isOf = (/** @type {unknown} */ one, /** @type {number} */ below) => Number.isInteger(one) && Number(one) >= 0 && Number(one) < below;
  return list.length === 3 && [1, 2, 3].includes(place) && (card === null ? suit === null || isOf(suit, 4) : isOf(card, NO) && suit === null) ? [{ place, card, suit }] : null;
}
