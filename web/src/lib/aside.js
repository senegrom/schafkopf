/** The side table: a second evening beside your own, which stands still behind it. A deal once more from any of your decisions on, or deals in which the KI plays for you and
 * you watch. It has the opponents that are set, and all that it knows goes with it: nothing here is ever given a storage. */
import { Adviser } from './adviser.js';
import { newsOf } from './counting.js';
import { stillLifted } from './press.js';
import { moveOf, pick } from './screen.js';
import { TableSession } from './session.js';
import { FORMAT } from './store.js';
import { hasPassed, isYours, Watcher } from './watcher.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {import('./types.ts').Held} Held
 * @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').Kept} Kept
 * @typedef {import('./types.ts').SideState} SideState
 * @typedef {ConstructorParameters<typeof import('./types.ts').SideTable>[0]} Parts
 * @typedef {ConstructorParameters<typeof import('./types.ts').SideTable>[1]} From */

const WHY_STANDS = 2000, NEWS = 3;
const isCard = (/** @type {number} */ move) => move < 32;
/** @type {Held} */
const NOTHING_HELD = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false, tally: null, news: null, does: null, guess: null };
/** Nothing is lifted or picked. */
const DOWN = { lifted: null, picked: null, tout: false };
/** Why there is no tip where nobody is told, or it is seen. */
const UNTOLD = [null, 'single', 'turn', 'dropped'];

/** What the session takes for its store: it has the deal to begin with, and keeps nothing. */
export class Nowhere {
  #saved;

  /** @param {import('./types.ts').Saved | null} saved */
  constructor(saved = null) {
    this.#saved = saved;
  }

  read() {
    return this.#saved;
  }

  save() {}
}

/** The same cards, with all that was said and played before the move of this number, counted from 0. Nobody has anything yet.
 * @param {Pick<Kept, 'deal' | 'seat' | 'cards' | 'moves'>} kept @param {number} at @param {import('./types.ts').Rules} rules @returns {import('./types.ts').Saved} */
export const upTo = ({ deal, seat, cards, moves }, at, rules) => ({ format: FORMAT, rules, deal, seat, totals: [0, 0, 0, 0], cards, moves: moves.slice(0, at) });

export class SideTable {
  /** What is seen. @type {SideState} */
  state;

  #parts;
  #from;
  /** @type {TableSession} */
  #session = /** @type {any} */ (null);
  #adviser; #watcher;
  /** @type {State} */
  #now = /** @type {any} */ (null);
  #held = NOTHING_HELD;
  /** How often this deal has been begun. */
  #round = 0;
  /** The page is seen by somebody. */
  #isSeen = true;
  /** The KI is there, without which nobody watches; and nobody needs it where you play yourself. */
  #isReady;
  /** The position for which you have asked for a tip yourself. @type {State['at'] | null} */
  #askedAt = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #standing;
  /** What has become certain and is still to be told, one thing after another. @type {import('./types.ts').News[]} */
  #news = [];
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #turning;
  #isClosed = false;

  /** @param {Parts} parts @param {From} from */
  constructor(parts, from) {
    this.#parts = parts;
    this.#from = from;
    this.#isReady = from !== null;
    this.#adviser = new Adviser({ advise: parts.advise, status: parts.status, when: () => (from ? parts.settings().tips : 'immer'), counts: () => parts.settings().tally, onChange: tip => this.#tell(tip) });
    this.#watcher = new Watcher({ choose: move => this.#session.choose(move), pace: () => parts.settings().pace });
    this.#begin();
    this.state = this.#picture();
  }

  /** @returns {SideState} */
  #picture() {
    const { picked } = this.#held, from = this.#from;
    return {
      now: this.#now, held: this.#held, hand: picked === null ? this.#now.view : this.#session.sorted(picked), round: this.#round, then: from && { paid: from.kept.paid, isThrown: from.isThrown, points: from.points },
      watch: from ? null : { isAuto: this.#watcher.isAuto, isReady: this.#isReady, ki: this.#parts.status() },
    };
  }

  #begin() {
    const { Deal, opponent, settings, random } = this.#parts, from = this.#from;
    this.#session?.dispose();
    this.#round += 1;
    this.#held = { ...NOTHING_HELD, ...this.#noNews() };
    this.#askedAt = null;
    this.#session = new TableSession(Deal, {
      players: [null, opponent, opponent, opponent], store: new Nowhere(from && upTo(from.kept, from.at, settings().rules)), settings, random, isOnce: from !== null, isPatient: true,
      onChange: state => this.#update(state),
    });
    this.#now = this.#session.state;
    this.#holdAway();
    this.#update(this.#now);
  }

  #holdAway() {
    this.#session.hold('away', !this.#isSeen || !this.#isReady);
  }

  /** The next picture, as at your own table (App.svelte): a game that was picked goes with the question, and the bill lays itself over the table. @param {State} next */
  #update(next) {
    const { stage, view, choices } = next, held = this.#held, isNaming = view.phase === 'name' && choices.length > 0, isBill = held.sheet === 'bill' || held.sheet === 'tricks';
    const why = this.#now.at === next.at ? held.why : null, tally = this.#parts.settings().tally ? this.#session.tally() : null, added = this.#now.deal === next.deal && this.#now.at !== next.at ? newsOf(held.tally, tally, view) : [];
    const lifted = stillLifted(held.lifted, { cards: view.hand, open: choices.filter(isCard) });
    this.#news = [...this.#news, ...added].slice(-NEWS);
    this.#now = next;
    this.#held = {
      ...held, why, lifted, does: this.#doesNow(lifted), tally, sheet: stage === 'bill' ? held.sheet ?? 'bill' : isBill ? null : held.sheet,
      picked: isNaming ? held.picked : null, tout: isNaming && held.tout, part: stage === 'bill' ? held.part : null,
    };
    if (added.length && !held.news) this.#tellNews();
    this.#show();
    this.look();
  }

  /** What you can keep count of is told as at your own table: what has become certain stands in the line for a moment, until you lift a card. */
  #tellNews() {
    const [first = null, ...others] = this.#news;
    this.#news = others;
    clearTimeout(this.#turning);
    if (this.#held.news !== first) this.#change({ news: first });
    if (first) this.#turning = setTimeout(() => this.#tellNews(), WHY_STANDS);
  }

  #noNews() {
    clearTimeout(this.#turning);
    this.#news = [];
    return { news: null };
  }

  /** @param {number | null} card */
  #doesNow(card) {
    return this.#parts.settings().tally && card !== null ? this.#session.peek(seen => seen.facts(card, true)) : null;
  }

  #show() {
    if (this.#isClosed) return;
    this.state = this.#picture();
    this.#parts.onChange(this.state);
  }

  /** @param {Partial<Held>} part */
  #change(part) {
    this.#held = { ...this.#held, ...part };
    this.#show();
    this.#watch();
  }

  /** It may stand otherwise with the KI, or with what is set. */
  look() {
    if (this.#isClosed) return;
    if (!this.#isReady && this.#parts.status().state === 'ready') {
      this.#isReady = true;
      this.#holdAway();
    }
    this.#adviser.look(this.#now, this.#session);
    if (!this.#from) this.#show();
    this.#watch();
  }

  #watch() {
    const { tip, sheet, last } = this.#held;
    if (!this.#from && !this.#isClosed) this.#watcher.look(this.#now, tip, sheet !== null || last || !this.#isSeen || !this.#isReady);
  }

  /** @param {Tip | null} tip */
  #tell(tip) {
    if (!this.#from && hasPassed(this.#now, tip)) this.#halt();
    this.#change({ tip });
    if (this.#held.sheet === 'more' && tip?.state !== 'there') this.sheet(null);
    if (this.#from && tip && (tip.at === this.#askedAt || tip.missing === 'passed')) this.#sayMissing(tip);
  }

  /** @param {Tip} tip */
  #sayMissing({ state, missing }) {
    if (state === 'none' && !UNTOLD.includes(missing)) this.#say({ missing: /** @type {'late'} */ (missing), part: this.#parts.status().part });
  }

  /** The line says something for a moment. @param {Held['why']} why */
  #say(why) {
    this.#change({ why });
    clearTimeout(this.#standing);
    this.#standing = setTimeout(() => this.#change({ why: null }), WHY_STANDS);
  }

  // ---- What a press leads to.

  /** @param {string} id */
  press(id) {
    if (id === 'last' || id === 'back') return this.#showLast(id === 'last');
    if (id === 'done') return this.#parts.onDone();
    if (id === 'again') return this.again();
    if (id === 'tip' || id === 'more' && this.#held.tip?.state !== 'there') {
      this.#askedAt = this.#now.at;
      this.#adviser.want();
      if (this.#held.tip) this.#sayMissing(this.#held.tip);
      return;
    }
    if (id === 'more') return this.sheet('more');
    const move = moveOf(id, this.#now, this.#held);
    if (move !== null) this.#choose(move);
  }

  /** @param {boolean} last */
  #showLast(last) {
    this.#change({ last, why: null });
    this.#session.hold('last', last);
  }

  /** Nothing goes on under a sheet, and the bill is there again as another one is closed over it. @param {Held['sheet']} wanted */
  sheet(wanted) {
    const sheet = wanted ?? (this.#now.bill ? 'bill' : null);
    this.#change({ sheet });
    this.#session.hold('sheet', sheet !== null && sheet !== 'bill' && sheet !== 'tricks');
  }

  /** Whoever lifts a card may be about to play it, so nothing goes on by itself any more. @param {number | null} lifted */
  lift(lifted) {
    if (lifted !== null && this.#now.choices.length) this.#halt();
    this.#change({ lifted, does: this.#doesNow(lifted), why: null, ...this.#noNews() });
  }

  /** @param {number} card */
  play(card) { this.#choose(card); }

  /** Your own move, after which nothing goes on by itself any more. @param {number} move */
  #choose(move) {
    if (this.#now.choices.includes(move)) this.#halt();
    this.#session.choose(move);
  }

  /** Why a card or a game is closed, or a Tout without a game that can be one. @param {number | null} move */
  closed(move) {
    this.#say(move === null ? /** @type {any} */ ({ reason: 'tout', suit: null }) : this.#session.why(move));
  }

  /** @param {number} game */
  pick(game) {
    this.#halt();
    this.#change({ ...pick(game, this.#now, this.#held), why: null });
  }

  /** @param {boolean} tout */
  tout(tout) { this.#change({ tout, why: null }); }

  /** @param {number | null} part */
  part(part) { this.#change({ part }); }

  /** Whoever watches puts his card or his game down again with a tap on the table, and the next move is that of the KI. */
  hurry() {
    const { lifted, picked } = this.#held;
    if (!this.#from && this.#now.choices.length > 1 && (lifted !== null || picked !== null)) this.#change(DOWN);
    this.#session.hurry();
  }

  /** Watching: from the bill to the next deal. */
  nextDeal() { this.#session.next(); }

  /** The same decision again. */
  again() { if (this.#from) this.#begin(); }

  // ---- Watching.

  /** The move that waits is made; or if none does, the others go on at once. A card or a game of your own is for you to play or to put down. */
  nextMove() {
    if (this.#from || this.#isClosed) return;
    if (this.#held.sheet || this.#held.last || isYours(this.#now, this.#held) || this.#watcher.next()) return;
    this.#session.hurry();
  }

  /** It goes on by itself, or stops. @param {boolean} isAuto */
  auto(isAuto) {
    if (this.#from || isAuto && (this.#held.last || hasPassed(this.#now, this.#held.tip))) return;
    this.#watcher.isAuto = isAuto;
    // The one that is lifted by the game itself stays.
    this.#change(isAuto && this.#now.choices.length > 1 ? DOWN : {});
  }

  #halt() {
    this.#watcher.isAuto = false;
  }

  /** The KI had no answer: it is asked once more, or loaded once more where that is what it lacks. */
  retry() {
    if (this.#parts.status().state === 'ready') this.#adviser.want();
    else this.#parts.bring();
  }

  // ---- The page.

  /** @param {boolean} isSeen */
  seen(isSeen) {
    if (this.#isClosed) return;
    this.#isSeen = isSeen;
    this.#holdAway();
    this.#watch();
  }

  /** All of it is gone. */
  dispose() {
    if (this.#isClosed) return;
    this.#isClosed = true;
    clearTimeout(this.#standing);
    clearTimeout(this.#turning);
    this.#watcher.stop();
    this.#session.dispose();
    this.#adviser.drop();
  }
}
