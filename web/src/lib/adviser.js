/** Your tips: what the KI would do in your place, asked for on request or with every question. A tip is for the position that is on the screen, and what
 * answers another one is dropped. What the KI says is the tip, and nothing here weighs it or keeps it back. It plays nothing, and nothing waits for it but
 * your own time for Kontra. The strong opponents ask the same network: their questions go first, and wait only for an answer that it has begun. */

import { reasonFor } from './reasons.js';
import { isNear } from './shares.js';

/** @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').State} State
 * @typedef {ConstructorParameters<typeof import('./types.ts').Adviser>[0]} Parts
 * @typedef {Parameters<import('./types.ts').Adviser['look']>[1]} Session
 * @typedef {ReturnType<typeof setTimeout>} Timer
 * What is known of one position until there is another. `abort` belongs to the question that is on its way, and the two timers go with it; `isWanted`: you
 * have asked for the tip yourself; `tried` is how it stood with the network after the last question, and `failure` why that brought nothing though it was there.
 * @typedef {{ abort: AbortController | null, soon?: Timer, most?: Timer, isThere: boolean, isWanted: boolean, failure: Tip['missing'],
 *   tried: string | null }} Position */

// The engine's moves: 0 to 31 a card, then "Weiter" or "Nein", "Ich spiele", and from 34 on the games, of which the first is a Rufspiel.
const NO = 32, PLAY = 33, NAME = 34, RUFSPIEL = 0;
/** A tip that comes within this time, in milliseconds, comes at once. Only after it the button says that one was asked for. */
const SOON = 200;
/** So long the time for Kontra waits at most for a tip that comes by itself. */
const MOST = 1000;
/** Of the reasons why there is no answer those that are said of the network as a whole. */
const NOT_THERE = ['off', 'loading', 'failed'];

export class Adviser {
  #parts;
  /** What is on the screen. @type {State | null} */
  #state = null;
  /** @type {Session | null} */
  #session = null;
  #position = opened();
  /** What was told last. @type {Tip | null} */
  #tip = null;
  #isOver = false;

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
  }

  /** With every picture, and when a setting or the network has changed (types.ts).
   * @param {State} state @param {Session} session */
  look(state, session) {
    if (this.#isOver) return;
    const tips = this.#parts.when();
    if (tips === 'aus' || session !== this.#session || state.at !== this.#state?.at) this.#leave();
    [this.#state, this.#session] = [state, session];
    if (tips === 'aus') {
      this.#tell(null);
      session.hold('tip', false);
      return;
    }
    const position = this.#position, { state: network } = this.#parts.status();
    // Another one may say something where the last one that was asked did not.
    if (network !== 'ready' && position.tried === 'ready') position.tried = position.failure = null;
    if (!position.isThere && !position.abort) {
      const isUntried = position.tried !== network, missing = needless(state) ?? (network === 'ready' ? position.failure : network);
      this.#tell(tipOf(state, { missing }));
      // With "immer" each position is asked about once, and again as the network stands otherwise: also while it has failed, since only a question
      // brings it back. So is one for which you have wished a tip before the network was there.
      if ((tips === 'immer' || position.isWanted) && isUntried && (missing === null || missing === 'failed')) this.#ask();
    }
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
    if (!this.#tip || !this.#state || position.isThere || needless(this.#state)) return;
    position.isWanted = true;
    clearTimeout(position.most);
    // Where the KI would have passed it would only say so again. Of any other question its last answer says nothing.
    if (!position.abort && position.failure !== 'passed' && (network === 'ready' || network === 'failed')) {
      this.#tell(tipOf(this.#state, {}));
      this.#ask();
    }
    this.#session?.hold('tip', true);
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
    /** @param {Partial<Tip>} tip */
    const come = tip => {
      if (position !== this.#position) return;
      const { state: network } = this.#parts.status();
      // Why the network had no answer may be true no more: it may have begun anew meanwhile, or be waiting for the other one.
      if (tip.missing && NOT_THERE.includes(tip.missing) && network !== 'ready') tip.missing = network;
      position.abort = null;
      clearTimeout(position.soon);
      clearTimeout(position.most);
      position.isThere = tip.state === 'there';
      position.tried = network;
      position.failure = network === 'ready' ? tip.missing ?? null : null;
      if (position.isThere) session.tipped();
      // That was written down, unless another window has the game by now, and then this one has stopped.
      if (position !== this.#position) return;
      this.#tell(tipOf(state, tip));
      if (position === this.#position && !position.isWanted) session.hold('tip', false);
    };
    const answer = session.peek(seen => found(seen, state, this.#parts, { rank: 1, signal }));
    if (answer) answer.then(all => come({ state: 'there', ...all }), error => {
      // Nobody is told but the checks. After another move the deal is another, and what fails then fails for nobody.
      if (!error?.missing && position === this.#position) console.error(error);
      come({ missing: reasonOf(error) });
    });
    else come({ missing: 'turn' });
  }

  /** Another position. Nobody needs an answer to the last one any more. */
  #leave() {
    const { abort, soon, most } = this.#position;
    this.#position = opened();
    clearTimeout(soon);
    clearTimeout(most);
    abort?.abort();
  }

  /** @param {Tip | null} tip */
  #tell(tip) {
    if (tip?.at === this.#tip?.at && tip?.state === this.#tip?.state && tip?.missing === this.#tip?.missing) return;
    this.#tip = tip;
    this.#parts.onChange(tip);
  }
}

/** @returns {Position} */
const opened = () => ({ abort: null, isThere: false, isWanted: false, failure: null, tried: null });

/** @param {State} state @param {Partial<Tip>} tip @returns {Tip} */
const tipOf = ({ at }, tip) => ({ at, state: 'none', missing: null, advice: null, game: null, facts: null, hand: null, second: null, reason: null, ...tip });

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

/** What the KI would do in your place, and with "Ich spiele" also which game that would be: for your tip, and for whoever looks back at a deal (review.js). `hands` is what
 * it says of the other hands.
 * @param {import('./types.ts').Seen} seen @param {Pick<Parts, 'advise'>} parts @param {import('./types.ts').How} how */
export async function chosen(seen, { advise }, how) {
  const { hands, ...advice } = await advise(seen, how), after = advice.move === PLAY ? seen.ifYes() : null;
  return { advice, game: after && await advise({ question: () => after, beforeYes: () => null, beforeLead: () => null, counted: ([first]) => first }, how), hands };
}

/** What the KI would do, and what the engine knows of it: what a card does, or how strong your hand is in the game that is named, or would be. Its second choice comes
 * along if it is nearly as much for that, unless counting would play another card in its place as well: that takes a while, and of any other nothing is said. And
 * once the tip stands it is looked up whether a rule of thumb explains it.
 * @param {import('./types.ts').Seen} seen @param {State} state @param {Pick<Parts, 'advise'>} parts @param {import('./types.ts').How} how
 * @returns {Promise<Partial<Tip>>} */
async function found(seen, { view }, parts, how) {
  const { advice, game, hands } = await chosen(seen, parts, how), { move, by, shares } = advice, [first, other, ...others] = shares.map(({ move }) => move);
  const second = by === 'ki' && isNear(shares) && seen.counted([other, first, ...others], hands) === other ? other : null, reason = reasonFor(view, seen.question(), { advice, game });
  if (move < NO) return { advice, facts: seen.facts(move), second, reason };
  // With a "Weiter" no game is meant, and your hand is told as it lies there: as in a Rufspiel.
  const named = view.game ? numberOf(view.game) : move === NO ? RUFSPIEL : (game ?? advice).move - NAME;
  return { advice, game, second, hand: seen.strength(named), reason };
}

/** The engine's number of a game that this table plays.
 * @param {import('./types.ts').Game} game */
export const numberOf = ({ kind, suit, tout }) => (kind === 'ruf' ? [0, 1, 3].indexOf(suit ?? 0) : kind === 'wenz' ? 3 : 9 + (suit ?? 0)) + (tout ? 10 : 0);
