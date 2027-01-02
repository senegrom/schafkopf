/** Your tips: what the KI would do in your place, asked for on request or with every question. A tip is for the position that is on the screen, and what
 * answers another one is dropped. What the KI says is the tip, and nothing here weighs it or keeps it back. It plays nothing, and nothing waits for it but
 * your own time for Kontra. The strong opponents ask the same network: their questions go first, and wait only for an answer that it has begun.
 *
 * Whoever only wants to be warned ("warnen") has the KI asked as soon as he has a card to play, and hears nothing of it until he lifts one that costs something. What the other cards cost beside
 * that of the KI is counted for him, and for whoever looks behind his tip (`weigh`), after the tip and by the same worker. While he is asked for Kontra he may play a card already, which
 * says "Nein": the tip there is about the word, so the KI is asked besides, for him alone, what it would play after that (`#pick`). */

import { costsIn } from './cost.js';
import { reasonFor } from './reasons.js';
import { alikeTo, canPick, clearlyAgainst, isForCard, trickOf, warningOf } from './warn.js';

/** @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').State} State
 * @typedef {ConstructorParameters<typeof import('./types.ts').Adviser>[0]} Parts
 * @typedef {Parameters<import('./types.ts').Adviser['look']>[1]} Session
 * @typedef {ReturnType<typeof setTimeout>} Timer
 * What is known of one position until there is another. `abort` belongs to the question that is on its way, and the two timers go with it; `isWanted`: you
 * have asked for the tip yourself; `tried` is how it stood with the network after the last question, and `failure` why that brought nothing though it was there.
 * `found` is what the KI has said, and `isShown`: you have been shown it; `isWarned`: you have been warned of a card. `apart` has it counted what the others cost, as long as nobody knows that,
 * `alike` are the cards for which it need not be known, as they are as good as the KI's own, and `weigh` belongs to the counting that is on its way, or has been. `against` are the cards that the KI
 * is clearly against, null as long as nobody has asked it about a card; and `pick` and `picked` are to the question which card it would play after a "Nein" what `abort` and `tried` are to that for the tip.
 * @typedef {{ abort: AbortController | null, soon?: Timer, most?: Timer, isWanted: boolean, failure: Tip['missing'], tried: string | null,
 *   found: Partial<Tip> | null, isShown: boolean, isWarned: boolean, apart: import('./types.ts').Apart | null, alike: number[], weigh: AbortController | null,
 *   against: number[] | null, pick: AbortController | null, picked: string | null }} Position */

// The engine's moves: 0 to 31 a card, then "Weiter" or "Nein", "Ich spiele", and from 34 on the games, of which the first is a Rufspiel.
const NO = 32, PLAY = 33, NAME = 34, RUFSPIEL = 0;
/** A tip that comes within this time, in milliseconds, comes at once. Only after it the button says that one was asked for. */
const SOON = 200;
/** So long the time for Kontra waits at most for a tip that comes by itself. */
const MOST = 1000;
/** Of the reasons why there is no answer those that are said of the network as a whole. */
const NOT_THERE = ['off', 'loading', 'failed'];
/** @type {number[]} */
const NONE = [];

export class Adviser {
  #parts;
  /** What is on the screen. @type {State | null} */
  #state = null;
  /** @type {Session | null} */
  #session = null;
  /** The card that you have lifted. @type {number | null} */
  #lifted = null;
  #position = opened();
  /** What was told last. @type {Tip | null} */
  #tip = null;
  #isOver = false;

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
  }

  /** With every picture, when a setting or the network has changed, and as you lift a card or put it down (types.ts).
   * @param {State} state @param {Session} session @param {number | null} lifted */
  look(state, session, lifted = null) {
    if (this.#isOver) return;
    const tips = this.#parts.when();
    if (tips === 'aus' || session !== this.#session || state.at !== this.#state?.at) this.#leave();
    [this.#state, this.#session, this.#lifted] = [state, session, lifted];
    if (tips === 'aus') {
      this.#tell(null);
      session.hold('tip', false);
      return;
    }
    const position = this.#position, { state: network } = this.#parts.status();
    // Another one may say something where the last one that was asked did not.
    if (network !== 'ready' && position.tried === 'ready') position.tried = position.failure = null;
    if (network !== 'ready' && position.picked === 'ready') position.picked = null;
    if (!position.found && !position.abort) {
      const isUntried = position.tried !== network, missing = needless(state) ?? (network === 'ready' ? position.failure : network);
      this.#tell(tipOf(state, { missing }));
      // With "immer" each position is asked about once, and again as the network stands otherwise: also while it has failed, since only a question
      // brings it back. So is one for which you have wished a tip before the network was there, and whoever is to be warned has every card asked about.
      if ((tips === 'immer' || tips === 'warnen' && isForCard(state) || position.isWanted) && isUntried && (missing === null || missing === 'failed')) this.#ask();
    }
    if (position.found) this.#show();
    // Whoever is told of it may have gone on.
    if (position !== this.#position) return;
    if (tips === 'warnen' && canPick(state)) this.#pick();
    if (position !== this.#position) return;
    // Whoever has asked while the game was still being read has his time for Kontra stand from its beginning.
    if (position.isWanted && state.window !== null) session.hold('tip', true);
    // The time for Kontra begins with the tip that comes by itself. The session answers with another picture, for which this is called again.
    if (position.abort && !position.isWanted && !position.most && network === 'ready' && state.window !== null) {
      position.most = setTimeout(() => session.hold('tip', false), MOST);
      session.hold('tip', true);
    }
  }

  /** You ask for a tip. Your time for Kontra stands from then on until you have answered, whatever comes of it. */
  want() {
    const position = this.#position, { state: network } = this.#parts.status();
    if (!this.#tip || !this.#state || position.isShown || needless(this.#state)) return;
    position.isWanted = true;
    clearTimeout(position.most);
    if (position.found) this.#show();
    // Where the KI would have passed it would only say so again. Of any other question its last answer says nothing.
    else if (!position.abort && position.failure !== 'passed' && (network === 'ready' || network === 'failed')) {
      this.#tell(tipOf(this.#state, {}));
      this.#ask();
    }
    this.#session?.hold('tip', true);
  }

  /** You look behind the tip: what each of the other cards costs is counted, unless that is known, or cannot be. If it did not come the last time, it is tried once more. */
  weigh() {
    if (!this.#isOver && this.#position.isShown) this.#weigh();
  }

  /** Nobody plays here any more, and nothing is told from now on. */
  drop() {
    this.#leave();
    this.#tell(null);
    this.#isOver = true;
  }

  /** Asks about the position that is on the screen, once at a time. */
  #ask() {
    const position = this.#position, state = /** @type {State} */ (this.#state), session = /** @type {Session} */ (this.#session);
    if (position.abort) return;
    const { signal } = position.abort = new AbortController();
    position.soon = setTimeout(() => this.#tell(tipOf(state, { state: 'asked' })), SOON);
    /** @param {Partial<Tip>} tip @param {Pick<Position, 'apart' | 'alike' | 'against'>} [more] */
    const come = (tip, more) => {
      if (position !== this.#position) return;
      const { state: network } = this.#parts.status();
      // Why the network had no answer may be true no more: it may have begun anew meanwhile, or be waiting for the other one.
      if (tip.missing && NOT_THERE.includes(tip.missing) && network !== 'ready') tip.missing = network;
      position.abort = null;
      clearTimeout(position.soon);
      clearTimeout(position.most);
      position.tried = network;
      position.failure = network === 'ready' ? tip.missing ?? null : null;
      if (more) {
        // What a card does is not known by an answer about a word.
        Object.assign(position, more, { found: tip, against: more.against ?? position.against });
        this.#show();
      } else this.#tell(tipOf(state, tip));
      if (position === this.#position && !position.isWanted) session.hold('tip', false);
    };
    const answer = session.peek(seen => found(seen, state, this.#parts, { rank: 1, signal }));
    if (answer) answer.then(({ apart, alike, against, ...tip }) => come(tip, { apart, alike, against }), error => {
      // Nobody is told but the checks. After another move the deal is another, and what fails then fails for nobody.
      if (!error?.missing && position === this.#position) console.error(error);
      come({ missing: reasonOf(error) });
    });
    else come({ missing: 'turn' });
  }

  /** What the KI has said is told as your tip, if you want one; and else it is kept quiet, but for what it costs to play the card that you have lifted. Either is help that the deal has had. */
  #show() {
    const position = this.#position, tips = this.#parts.when(), isNew = !position.isShown && (tips === 'immer' || position.isWanted);
    position.isShown ||= isNew;
    if (isNew) this.#session?.tipped();
    this.#warn();
    // That was written down, unless another window has the game by now, and then this one has stopped.
    if (position !== this.#position) return;
    this.#tell(tipOf(/** @type {State} */ (this.#state), { ...position.found, state: position.isShown ? 'there' : 'quiet' }));
    if (position === this.#position && tips === 'warnen' && !position.weigh) this.#weigh();
  }

  /** Whether you are to be warned of the card that you have lifted. Once it is so for one of them, it stays. */
  #warn() {
    const position = this.#position, costs = position.found?.costs ?? null, against = position.against ?? NONE;
    if (position.isWarned || this.#parts.when() !== 'warnen' || warningOf({ costs, against }, this.#lifted) === null) return;
    position.isWarned = true;
    this.#session?.tipped();
  }

  /** You are asked for Kontra and could lift a card all the same. What the KI would play after your "Nein" is asked once, quietly, and no time waits for it. */
  #pick() {
    const position = this.#position, state = /** @type {State} */ (this.#state), { state: network } = this.#parts.status();
    /** @param {number[] | null} against */
    const know = against => {
      position.against = against;
      this.#warn();
      if (position === this.#position) this.#tell(this.#tip);
    };
    if (position.against) return know(position.against);
    if (position.pick || position.picked === network || network !== 'ready' && network !== 'failed') return;
    const { signal } = position.pick = new AbortController();
    /** @param {number[] | null} against */
    const come = against => {
      if (position !== this.#position) return;
      position.pick = null;
      position.picked = this.#parts.status().state;
      if (against) know(against);
    };
    const answer = /** @type {Session} */ (this.#session).peek(seen => againstAfterNo(seen, state, this.#parts, { rank: 1, signal }));
    if (answer) answer.then(come, error => {
      if (!error?.missing && position === this.#position) console.error(error);
      come(null);
    });
    else come(null);
  }

  #weigh() {
    const position = this.#position, { apart, alike } = position;
    if (!apart || position.found?.weighing) return;
    const { signal } = position.weigh = new AbortController(), trick = trickOf(/** @type {State} */ (this.#state).view);
    /** @param {Partial<Tip>} more */
    const know = more => {
      if (position !== this.#position) return;
      position.found = { ...position.found, ...more };
      this.#show();
    };
    know({ weighing: true });
    apart(signal).then(counted => {
      // Too much to be counted is the same the next time.
      position.apart = null;
      know({ weighing: false, costs: counted && { ...costsIn(trick, counted), ...Object.fromEntries(alike.map(card => [card, 0])) } });
    }, () => know({ weighing: false }));
  }

  /** Another position. Nobody needs an answer to the last one any more. */
  #leave() {
    const { abort, weigh, pick, soon, most } = this.#position;
    this.#position = opened();
    clearTimeout(soon);
    clearTimeout(most);
    abort?.abort();
    weigh?.abort();
    pick?.abort();
  }

  /** Tells this, with what is known against your cards. @param {Partial<Tip> | null} its */
  #tell(its) {
    const last = this.#tip, { against, isWarned } = this.#position, tip = its && /** @type {Tip} */ ({ ...its, against: against ?? NONE, isWarned });
    if (tip?.at === last?.at && tip?.state === last?.state && tip?.missing === last?.missing && tip?.weighing === last?.weighing && tip?.costs === last?.costs && tip?.against === last?.against && tip?.isWarned === last?.isWarned) return;
    this.#tip = tip;
    this.#parts.onChange(tip);
  }
}

/** @returns {Position} */
const opened = () => ({ abort: null, isWanted: false, failure: null, tried: null, found: null, isShown: false, isWarned: false, apart: null, alike: [], weigh: null, against: null, pick: null, picked: null });

/** @param {State} state @param {Partial<Tip>} tip @returns {Omit<Tip, 'against' | 'isWarned'>} */
const tipOf = ({ at }, tip) => ({ at, state: 'none', missing: null, advice: null, game: null, facts: null, hand: null, second: null, reason: null, weighing: false, costs: null, ...tip });

/** Why a tip would be of no use: nothing is asked of you, or there is a single answer. A card that you may pick in a question for Kontra or Re is no answer
 * to it.
 * @param {State} state @returns {'turn' | 'single' | null} */
function needless({ choices, view: { phase } }) {
  const { length } = phase === 'kontra' || phase === 're' ? choices.filter(move => move >= NO) : choices;
  return length > 1 ? null : length ? 'single' : 'turn';
}

/** Why there is no answer. That nobody waits for one any more is no reason to be told.
 * @param {any} error @returns {Tip['missing']} */
const reasonOf = error => (error?.missing === 'dropped' ? null : error?.missing ?? 'broken');

/** What the KI would do in your place, and with "Ich spiele" also which game that would be: for your tip, and for whoever looks back at a deal (review.js). `second`,
 * `apart` and `onlyIf` are what `Advise` gives beside its advice (types.ts).
 * @param {import('./types.ts').Seen} seen @param {Pick<Parts, 'advise'>} parts @param {import('./types.ts').How} how */
export async function chosen(seen, { advise }, how) {
  const { second, apart, onlyIf, ...advice } = await advise(seen, how), after = advice.move === PLAY ? seen.ifYes() : null;
  return { advice, game: after && await advise(asks(after), how), second, apart, onlyIf };
}

/** A question that will only come, by what the KI is asked. Nothing is counted for it. @param {import('./types.ts').Question} question @returns {import('./types.ts').Asks} */
const asks = question => ({ question: () => question, beforeYes: () => null, beforeLead: () => null, position: () => null, counted: ([first]) => first });

/** The cards that the KI is clearly against as the first one of yours, by what it would say if you answered "Nein" to the question for Kontra and nobody else doubled either.
 * @param {import('./types.ts').Seen} seen @param {State} state @param {Pick<Parts, 'advise'>} parts @param {import('./types.ts').How} how */
async function againstAfterNo(seen, state, { advise }, how) {
  const question = seen.ifNo();
  if (!question) return [];
  const advice = await advise(asks(question), how);
  return clearlyAgainst(state, advice, alikeTo(seen, state, advice.move));
}

/** What the KI would do, and what the engine knows of it: what a card does, or how strong your hand is in the game that is named, or would be. And once the tip stands it is
 * looked up whether a rule of thumb explains it, and which cards are as good as that of the tip.
 * @param {import('./types.ts').Seen} seen @param {State} state @param {Pick<Parts, 'advise' | 'counts'>} parts @param {import('./types.ts').How} how
 * @returns {Promise<Omit<Partial<Tip>, 'against'> & Pick<Position, 'apart' | 'alike' | 'against'>>} */
async function found(seen, state, parts, how) {
  const { view } = state, { advice, game, second, apart } = await chosen(seen, parts, how), { move } = advice, reason = reasonFor(view, seen.question(), { advice, game });
  if (move < NO) {
    const alike = alikeTo(seen, state, move);
    return { advice, facts: seen.facts(move, parts.counts?.() ?? false), second, reason, against: clearlyAgainst(state, advice, alike), apart, alike };
  }
  // With a "Weiter" no game is meant, and your hand is told as it lies there: as in a Rufspiel.
  const named = view.game ? numberOf(view.game) : move === NO ? RUFSPIEL : (game ?? advice).move - NAME;
  return { advice, game, second, hand: seen.strength(named), reason, apart: null, alike: [], against: null };
}

/** The engine's number of a game that this table plays.
 * @param {import('./types.ts').Game} game */
export const numberOf = ({ kind, suit, tout }) => (kind === 'ruf' ? [0, 1, 3].indexOf(suit ?? 0) : kind === 'wenz' ? 3 : 9 + (suit ?? 0)) + (tout ? 10 : 0);
