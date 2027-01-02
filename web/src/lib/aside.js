/** The side table: a second evening beside your own, which stands still behind it. A deal once more from any of your decisions on, or deals in which the KI plays for you and
 * you watch. It has the opponents that are set, and all that it knows goes with it: nothing here is ever given a storage. */
import { Adviser } from './adviser.js';
import { newsOf } from './counting.js';
import { stillLifted } from './press.js';
import { Teller } from './news.js';
import { moveOf, pick } from './screen.js';
import { TableSession } from './session.js';
import { controlsOf } from './side-screen.js';
import { FORMAT } from './store.js';
import { hasPassed, isYours, Watcher } from './watcher.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {import('./types.ts').Held} Held
 * @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').Kept} Kept
 * @typedef {import('./types.ts').SideState} SideState
 * @typedef {ConstructorParameters<typeof import('./types.ts').SideTable>[0]} Parts
 * @typedef {ConstructorParameters<typeof import('./types.ts').SideTable>[1]} From */

const WHY_STANDS = 2000;
const isCard = (/** @type {number} */ move) => move < 32;
/** @type {Held} */
const NOTHING_HELD = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false, tally: null, news: null, does: null, guess: null };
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
  /** What has become certain is told as at your own table, until you lift a card. */
  #teller = new Teller(news => this.#change({ news }));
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
    this.#teller.drop();
    this.#session?.dispose();
    this.#round += 1;
    this.#held = NOTHING_HELD;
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
    this.#now = next;
    this.#held = {
      ...held, why, lifted, does: this.#doesNow(lifted), tally, sheet: stage === 'bill' ? held.sheet ?? 'bill' : isBill ? null : held.sheet,
      picked: isNaming ? held.picked : null, tout: isNaming && held.tout, part: stage === 'bill' ? held.part : null,
    };
    if (tally) this.#teller.look(added, { isFull: stage === 'full', isYours: choices.length > 0 });
    else this.#teller.drop();
    this.#show();
    this.look();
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

  /** Counting was switched on or off in another window: all of it comes or goes at once, and the sheet with all that is out goes too, or it would hold the game. */
  recount() {
    if (this.#isClosed) return;
    const tally = this.#parts.settings().tally ? this.#session.tally() : null;
    this.#change({ tally, does: this.#doesNow(this.#held.lifted) });
    if (tally) return;
    this.#teller.drop();
    if (this.#held.sheet === 'out') this.sheet(null);
  }

  /** What the KI may be asked of the position on the screen, as at your own table; null where nothing is asked of you.
   * @template T @param {(seen: import('./types.ts').Seen) => T} read @returns {T | null} */
  peek(read) {
    return this.#isClosed ? null : this.#session.peek(read);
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
    this.#adviser.look(this.#now, this.#session, this.#held.lifted);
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
    if (sheet === 'more') this.#adviser.weigh();
    this.#session.hold('sheet', sheet !== null && sheet !== 'bill' && sheet !== 'tricks');
  }

  /** Whoever lifts a card may be about to play it, now or when his turn comes, so nothing goes on by itself any more. @param {number | null} lifted */
  lift(lifted) {
    if (lifted !== null) this.#halt();
    this.#change({ lifted, does: this.#doesNow(lifted), why: null });
    this.#teller.drop();
    this.#adviser.look(this.#now, this.#session, lifted);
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
    if (!this.#from && this.#now.choices.length > 1 && (lifted !== null || picked !== null)) this.#putDown();
    this.#session.hurry();
  }

  /** Nothing of yours is lifted or picked any more. The only card that may go, which the game itself lifts, stays. */
  #putDown() {
    const { view, choices } = this.#now, lifted = stillLifted(null, { cards: view.hand, open: choices.filter(isCard) });
    this.#change({ lifted, picked: null, tout: false, does: this.#doesNow(lifted) });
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

  /** It goes on by itself, or stops. Where the last answer did not come it is asked for once more, or there would be nothing to go on with. @param {boolean} isAuto */
  auto(isAuto) {
    if (this.#from || isAuto && (this.#held.last || hasPassed(this.#now, this.#held.tip))) return;
    this.#watcher.isAuto = isAuto;
    if (!isAuto) return this.#change({});
    this.#putDown();
    if (this.#isReady && controlsOf(this.state)?.isLost) this.#adviser.want();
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
    this.#teller.drop();
    this.#watcher.stop();
    this.#session.dispose();
    this.#adviser.drop();
  }
}
