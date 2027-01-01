/** The evening at the table, one deal after another. Whatever happens in a deal is a move of the engine. It is played and saved, and what can be heard
 * or seen of it is shown before the next one is made. There is one timer: for as long as a picture stands, or for the time in which Kontra may be said. */

import { FORMAT } from './store.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').Player} Player
 * @typedef {import('./types.ts').Seen} Seen
 * @typedef {import('./types.ts').Bill} Bill
 * @typedef {typeof import('./types.ts').Deal} DealClass
 * The evening without the cards on the table.
 * @typedef {Pick<import('./types.ts').Saved, 'rules' | 'deal' | 'seat' | 'totals' | 'tipped'>} Evening
 * `players` by place, null for you; `random` gives numbers from 0 to 1, as Math.random does. The side table (aside.js) has two ways of its own: it `isOnce`, and no deal
 * comes after one that was thrown in; and it `isPatient`, so that your Kontra has all the time.
 * @typedef {{ players: (Player | null)[], store: Pick<import('./store.js').Store, 'read' | 'save'>, settings: () => import('./types.ts').Settings,
 *   onChange: (state: State) => void, random: () => number, isOnce?: boolean, isPatient?: boolean }} Parts */

// The engine's moves: 0 to 31 a card, and then these. "Weiter" and every "Nein" are the same number.
const NO = 32, NAME = 34, KONTRA = 57;
const isCard = (/** @type {number} */ move) => move < NO;

/** How long a picture stands before the next move, in milliseconds at the pace "normal". A player thinks within that time. */
const PAUSES = { dealt: 600, say: 900, named: 1600, play: 700, full: 1400, thrown: 1800, sie: 3000, bill: 0 };
const PACES = { ruhig: 1.6, normal: 1, flott: 0.5 };
/** The picture of a deal thrown in stands no shorter at a quick pace either: from there alone one can look back at it. */
const LEAST = PAUSES.thrown;
/** The time for Kontra or Re: enough to read the game and to look at a hand that is sorted anew, so at a quick pace it is no shorter. After it
 * silence means no. */
const WINDOW = 6000;

const FIRST = { deal: 1, seat: 0, totals: [0, 0, 0, 0] };

export class TableSession {
  /** What is on the screen. @type {State} */
  state;

  #Deal;
  #parts;
  // What is on the table: the constructor lays it there (#lay).
  /** @type {Evening} */
  #evening = /** @type {any} */ (null);
  /** @type {import('./types.ts').Deal} */
  #deal = /** @type {any} */ (null);
  /** The deal as it stands, which is on the screen as soon as something has to be waited for. @type {View} */
  #view = /** @type {any} */ (null);
  /** @type {State['stage']} */
  #stage = 'dealt';
  /** The number of this position (`State.at`). */
  #at = 0;
  /** Something has changed since the last picture. */
  #isStale = true;
  #isAnew = false;

  /** The card you chose in a question for Kontra, until all have answered. @type {number | null} */
  #kept = null;
  /** The player whose turn it is, once he is asked. @type {{ move: number | null } | null} */
  #asked = null;
  #abort = new AbortController();

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;
  /** What was left of the time at `#since`, when the timer was set; without a timer, what is left. */
  #left = 0;
  #since = 0;
  /** The timer is that for Kontra, not that of a picture. */
  #isWindow = false;
  /** What holds the game. A tip is among them only while the time for Kontra runs. @type {Set<'sheet' | 'last' | 'away' | 'tip'>} */
  #held = new Set();
  #isGoing = false;
  #isClosed = false;

  /** Goes on with the evening that the store has, or begins one. `onChange` comes first when this is done, so it may use the session.
   * @param {DealClass} Deal @param {Parts} parts */
  constructor(Deal, parts) {
    this.#Deal = Deal;
    this.#parts = parts;
    const saved = parts.store.read();
    if (!saved) this.#begin(FIRST);
    else if (!this.#resume(saved)) this.#begin(saved, true);
    this.state = this.#picture();
    queueMicrotask(() => this.#go());
  }

  /** What you say or play. A card in a question for Kontra says no first; it goes once all have answered, unless somebody says Kontra.
   * @param {number} move */
  choose(move) {
    if (this.#isClosed || !this.#open().includes(move)) return;
    this.#endTime();
    this.#isAnew = false;
    if (this.#isQuestion && isCard(move)) {
      this.#kept = move;
      move = NO;
    }
    this.#play(move);
    this.#go();
  }

  /** Ends the pause. The time for Kontra it leaves alone: a tap on the table answers nothing. */
  hurry() {
    if (this.#isClosed || this.#held.size || this.#isWindow) return;
    this.#endTime();
    this.#go();
  }

  /** Nothing goes on while one of these holds the game: a sheet, the last trick when it is looked at again, or a page that nobody sees. A tip stops the time
   * for Kontra and no pause, and your answer ends that.
   * @param {'sheet' | 'last' | 'away' | 'tip'} reason @param {boolean} on */
  hold(reason, on) {
    if (reason === 'tip' && (!this.#isWindow || this.#held.has(reason) === on)) return;
    const isBack = !on && reason === 'away' && this.#held.has(reason);
    this.#stopTimer();
    if (on) this.#held.add(reason);
    else this.#held.delete(reason);
    // Whoever comes back from another app has not read the question yet, or has forgotten it.
    if (isBack && this.#isWindow) this.#left = this.#answerTime;
    this.#startTimer();
    // The line that shows the time for Kontra stands still too, and then runs on from there. Over the last trick you play nothing.
    if (this.#isWindow || reason === 'last') this.#isStale = true;
    this.#go();
  }

  /** From the bill to the next deal. */
  next() {
    if (this.#isClosed || this.#stage !== 'bill') return;
    this.#beginNext();
    this.#go();
  }

  /** A new evening. */
  restart() {
    if (this.#isClosed) return;
    this.#begin(FIRST);
    this.#go();
  }

  /** @param {number} move */
  why(move) {
    return this.#isClosed ? null : this.#deal.why(move);
  }

  /** @param {number} game */
  sorted(game) {
    return this.#isClosed ? this.#view : this.#deal.sorted(game);
  }

  /** Reads what help may know of the position that is on the screen, and changes nothing. There is nothing to read, and so null, while nothing is asked of you.
   * @template T @param {(seen: Seen) => T} read @returns {T | null} */
  peek(read) {
    if (this.#isClosed || this.state.at !== this.#at || !this.#open().length) return null;
    return read(this.#deal);
  }

  /** What you can keep count of in the picture that is on the screen, whoever has the turn. None of it hangs on how the cards lie that you cannot see.
   * @returns {import('./types.ts').Tally | null} */
  tally() {
    return this.#isClosed || this.state.at !== this.#at ? null : this.#deal.tally();
  }

  /** You have been shown a tip in this deal, which its record keeps. A page that nobody sees writes that down only with your next move, or it would take the
   * game from the window in which you play. */
  tipped() {
    if (this.#isClosed || this.#evening.tipped) return;
    this.#evening = { ...this.#evening, tipped: true };
    if (!this.#held.has('away')) this.#save();
  }

  /** The deal on the table for whoever keeps it and looks back at it, from the picture in which it ends until the next one is dealt. While it goes on there is
   * none, since all its cards are in it.
   * @returns {import('./types.ts').Kept | null} */
  kept() {
    if (this.#isClosed || this.state.view.phase !== 'over' || this.state.at !== this.#at) return null;
    const { deal, seat, tipped = false } = this.#evening;
    return { deal, seat, ...this.#deal.record(), paid: this.#deal.bill()?.paid[0] ?? 0, tipped, found: null };
  }

  /** Stops for good. An answer that comes later is dropped. */
  dispose() {
    if (this.#isClosed) return;
    this.#isClosed = true;
    this.#stopTimer();
    this.#asked = null;
    this.#abort.abort();
    this.#deal.free();
  }

  // ---- The loop.

  /** Goes on until something has to be waited for: a pause, a player's answer, you, or whoever holds the game. Each of them calls it again. Whoever is
   * shown a picture may act at once; what comes of it is done here once he has finished, so one picture follows the other. */
  #go() {
    if (this.#isGoing) return;
    this.#isGoing = true;
    try {
      while (!this.#isClosed && (this.#step() || this.#show()));
    } finally {
      this.#isGoing = false;
    }
  }

  /** Makes the next move or turns to the next picture, if it is time for that. */
  #step() {
    if (this.#held.size) return false;
    const place = this.#deal.turn(), player = this.#parts.players[place];
    const move = place < 0 ? null : player ? this.#theirs(player) : this.#yours();
    if (move !== null) {
      this.#play(move);
      return true;
    }
    if (this.#left > 0) return false;
    if (this.#stage === 'thrown') {
      if (this.#parts.isOnce) return false;
      this.#beginNext();
      return true;
    }
    const stage = following(this.#stage, this.#view, player ? [] : this.#choices());
    if (stage) this.#enter(stage);
    return Boolean(stage);
  }

  /** Whether the picture had its time. A full trick is taken away before the next card comes. */
  get #isDue() {
    return this.#left === 0 && this.#stage !== 'full';
  }

  /** A player's move, once he has answered and it is due. Nobody hears a no to Kontra, so nothing waits for it, or the wait would tell who is asked.
   * @param {Player} player */
  #theirs(player) {
    this.#asked ??= this.#ask(player);
    const { move } = this.#asked;
    return this.#isDue || (move !== null && !this.#isHeard(move)) ? move : null;
  }

  /** Asks a player, whose answer may come later. If he fails or answers with a move that is not open, the engine's own player moves in his place.
   * @param {Player} player */
  #ask(player) {
    /** @type {{ move: number | null }} */
    const asked = { move: null }, deal = this.#deal;
    const take = (/** @type {number} */ answer) => { asked.move = deal.question().mask[answer] ? answer : deal.plain(this.#parts.random()); };
    const takeLater = (/** @type {number} */ answer) => {
      if (this.#asked !== asked) return;
      take(answer);
      this.#go();
    };
    try {
      const answer = player(deal, this.#abort.signal);
      if (typeof answer === 'number') take(answer);
      else answer.then(takeLater, () => takeLater(NaN));
    } catch {
      take(NaN);
    }
    return asked;
  }

  /** Kontra or Re is asked for. */
  get #isQuestion() {
    return this.#view.phase === 'kontra' || this.#view.phase === 're';
  }

  /** What is done for you, or null if it is for you to choose: a no where you could say nothing else, or by silence; the card you chose in the question;
   * and what is forced, which goes when a move of the others would. A no of yours is for this question alone: the first card may change your mind. */
  #yours() {
    const choices = this.#deal.choices();
    if (this.#isQuestion) {
      if (!choices.includes(KONTRA)) return NO;
      // Whoever plays the next card may take his time.
      if (choices.some(isCard) || this.#parts.isPatient) return null;
      if (!this.#isWindow) this.#openWindow();
      return this.#left === 0 ? NO : null;
    }
    if (this.#view.phase === 'play' && this.#kept !== null) return this.#kept;
    return this.#isForced(choices) && this.#isDue ? choices[0] : null;
  }

  /** The last card, and "Weiter" where nobody could go higher.
   * @param {number[]} choices */
  #isForced(choices) {
    const { phase, hand } = this.#view;
    return choices.length === 1 && (phase === 'say' || (phase === 'play' && hand.length === 1));
  }

  /** What the engine leaves to you, without what is done for you. */
  #choices() {
    const choices = this.#deal.choices();
    if (this.#isForced(choices)) return [];
    return this.#isQuestion && !choices.includes(KONTRA) ? choices.filter(isCard) : choices;
  }

  // ---- What changes the deal.

  /** Plays a move and saves it; what is heard or seen of it is a new picture.
   * @param {number} move */
  #play(move) {
    const isHeard = this.#isHeard(move);
    this.#deal.play(move);
    this.#turnTo(this.#deal.view());
    // A Kontra, a Re or a Tout may change what you want to play.
    if (move !== NO) this.#kept = null;
    this.#isStale = true;
    this.#save();
    if (isHeard) this.#enter(brought(this.#view, move));
  }

  /** Another position. What was asked in the last one is over, with its time and what stopped that.
   * @param {View} view */
  #turnTo(view) {
    this.#at++;
    this.#view = view;
    this.#asked = null;
    this.#isWindow = false;
    this.#held.delete('tip');
  }

  /** @param {number} move */
  #isHeard(move) {
    return move !== NO || this.#view.phase === 'say';
  }

  /** Deals. The cards are saved at once, so that loading the page again brings no others.
   * @param {Omit<Evening, 'rules'>} evening */
  #begin({ deal, seat, totals }, isAnew = false) {
    const { rules } = this.#parts.settings(), word = () => Math.floor(this.#parts.random() * 2 ** 32);
    this.#lay({ rules, deal, seat, totals }, this.#Deal.fresh(rules, seat, word(), word()), 'dealt');
    this.#isAnew = isAnew;
    this.#save();
  }

  /** The bill of the last deal is added only now, so that loading the page again at the bill counts nothing twice. The dealer moves on by one place,
   * also after a deal that was thrown in, which has no bill. */
  #beginNext() {
    const { deal, seat, totals } = this.#evening, paid = this.#deal.bill()?.paid ?? [0, 0, 0, 0];
    this.#begin({ deal: deal + 1, seat: (seat + 3) % 4, totals: totals.map((total, place) => total + paid[place]) });
  }

  /** Lays the saved deal on the table as its last move that was heard left it, if the engine can follow it.
   * @param {import('./types.ts').Saved} saved */
  #resume({ rules, deal, seat, totals, cards, moves, tipped }) {
    let restored;
    try {
      restored = this.#Deal.restore(rules, seat, cards, moves);
    } catch {
      return false;
    }
    const last = moves.findLast(move => move !== NO) ?? NO;
    this.#lay({ rules, deal, seat, totals, ...(tipped === true && { tipped }) }, restored, moves.length ? brought(restored.view(), last) : 'dealt');
    return true;
  }

  /** @param {Evening} evening @param {import('./types.ts').Deal} deal @param {State['stage']} stage */
  #lay(evening, deal, stage) {
    this.#abort.abort();
    this.#abort = new AbortController();
    this.#deal?.free();
    this.#evening = evening;
    this.#deal = deal;
    this.#turnTo(deal.view());
    this.#kept = null;
    this.#enter(stage);
  }

  #save() {
    this.#parts.store.save({ format: FORMAT, ...this.#evening, ...this.#deal.record() });
  }

  // ---- What is shown, and for how long.

  /** @param {State['stage']} stage */
  #enter(stage) {
    this.#stage = stage;
    this.#isStale = true;
    this.#setTimer(Math.max(PAUSES[stage] * PACES[this.#parts.settings().pace], stage === 'thrown' ? LEAST : 0));
  }

  #openWindow() {
    this.#isWindow = true;
    this.#isStale = true;
    this.#setTimer(this.#answerTime);
  }

  get #answerTime() {
    return WINDOW * Math.max(1, PACES[this.#parts.settings().pace]);
  }

  /** Shows the deal as it stands, if that is not on the screen yet. */
  #show() {
    if (!this.#isStale) return false;
    this.#isStale = false;
    this.state = this.#picture();
    this.#parts.onChange(this.state);
    return true;
  }

  /** @returns {State} */
  #picture() {
    const { deal, totals } = this.#evening, stage = this.#stage, choices = this.#open(), isTimed = this.#isWindow && choices.length > 0;
    return { stage, view: this.#view, choices, bill: stage === 'bill' ? inLines(this.#deal.bill()) : null, deal, totals,
      window: isTimed ? Math.ceil(this.#timeLeft()) : null, stands: isTimed && this.#held.size > 0, anew: this.#isAnew, at: this.#at };
  }

  /** What you may do now: nothing while the cards are being dealt, nor while the last trick lies in place of this one. */
  #open() {
    return this.#stage === 'dealt' || this.#held.has('last') || this.#parts.players[0] ? [] : this.#choices();
  }

  /** @param {number} time */
  #setTimer(time) {
    this.#stopTimer();
    this.#left = time;
    this.#startTimer();
  }

  /** Runs for what is left, unless something holds the game. */
  #startTimer() {
    if (this.#left === 0 || this.#held.size || this.#isClosed) return;
    this.#since = performance.now();
    this.#timer = setTimeout(() => {
      this.#endTime();
      this.#go();
    }, this.#left);
  }

  #stopTimer() {
    clearTimeout(this.#timer);
    this.#left = this.#timeLeft();
    this.#timer = undefined;
  }

  #endTime() {
    this.#stopTimer();
    this.#left = 0;
  }

  #timeLeft() {
    return this.#timer === undefined ? this.#left : Math.max(0, this.#left - (performance.now() - this.#since));
  }
}

/** The bill as it is read: whoever is Schwarz is Schneider too, and a Re answers a Kontra, so each two are one line under the name of the second.
 * @param {Bill | null} bill @returns {Bill | null} */
export function inLines(bill) {
  /** @type {Bill['parts']} */
  const lines = [];
  for (const part of bill?.parts ?? []) {
    const above = lines.at(-1), pair = `${above?.what} ${part.what}`, isSecond = above && (pair === 'schneider schwarz' || pair === 'kontra re');
    if (isSecond) lines.pop();
    lines.push(isSecond ? { ...part, value: above.value + part.value, times: above.times * part.times } : part);
  }
  return bill && { ...bill, parts: lines };
}

/** The picture that a move brings which was heard or seen.
 * @param {View} view @param {number} move @returns {State['stage']} */
function brought(view, move) {
  if (!view.game) return view.phase === 'over' ? 'thrown' : 'say';
  if (move >= NAME) return 'named';
  return view.trick ? 'play' : 'full';
}

/** The picture that follows one which had its time, where no move does.
 * @param {State['stage']} stage @param {View} view @param {number[]} choices @returns {State['stage'] | null} */
function following(stage, view, choices) {
  switch (stage) {
    case 'dealt': return view.sie ? 'sie' : choices.length ? 'say' : null;
    case 'named': return choices.some(isCard) ? 'play' : null;
    case 'full': return view.phase === 'over' ? 'bill' : 'play';
    case 'sie': return 'bill';
    default: return null;
  }
}
