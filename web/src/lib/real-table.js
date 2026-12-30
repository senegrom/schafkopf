/** A whole game with real cards, entered by whoever holds the phone: who deals, the eight cards of his own, and then what everybody says and plays. What can have been is the
 * engine's to say (`Real` in types.ts). Here is what has to be asked, what a tap answers, and what is kept.
 *
 * Nobody at the table waits for a phone, so nothing is asked that nearly always has the same answer: whoever is not told to play has passed, and nobody has said Kontra, Re or
 * Tout. What comes after that is asked at once, the word itself can be told beside it, and with the next answer all of that is told as well. What can only have been one thing is
 * not asked at all.
 *
 * Each answer is kept as it comes, with the entries that it stands for, so that it can be taken back as a whole. The storage has the last word: if another window has gone on
 * with the game this one follows it, and a tap that was meant for the older picture does nothing. What cannot be stored goes on here all the same.
 *
 * A deal that has ended, with its last card, before it or because nobody played, is kept for whoever looks back at it (deals.js), and is taken out from there again as soon as it goes on. */
import { giveWay } from './deals.js';
import { toldOf, UNTOLD } from './real.js';
import { inLines } from './session.js';

/** @typedef {import('./types.ts').Real} Real
 * @typedef {import('./types.ts').Entry} Entry
 * @typedef {import('./types.ts').Place} Place
 * @typedef {import('./types.ts').Refused} Refused
 * @typedef {import('./types.ts').RealState} RealState
 * @typedef {import('./types.ts').RealMine} Mine
 * @typedef {ConstructorParameters<typeof import('./types.ts').RealTable>[0]} Parts
 * One deal as it is kept: `answers` are the entries, those together that one tap has told; `name` is how its bill is found again, and it itself by whoever looks back at it, as soon as it
 * has ended or can have a bill; `isEarly` that it has ended before its last card, and is being told on the sheet for the bill; and `tipped` that a tip was shown in it.
 * @typedef {{ deal: number, dealer: Place | null, hand: number[], answers: Entry[][], isWritten: boolean, name?: string, isEarly?: boolean, tipped?: boolean }} Dealt
 * How far a deal goes by itself after what was told: `entries` are all of it, `steps` what is taken to have come since, each with what could have come instead, and `asides`
 * all of these by the word that tells them. `mine` is what you have to decide on the way, with the engine as it stands then.
 * @typedef {{ real: Real, view: import('./types.ts').View, entries: Entry[], open: Entry[], steps: { entry: Entry, others: Entry[] }[], asides: Map<Mine['about'], Entry[]>,
 *   mine: { about: Mine['about'], real: Real }[] }} Way */

export const TABLE_KEY = 'schafkopf.real-table.v1';
const FORMAT = 1;
/** So long after the last tap it is still the same evening, in milliseconds. */
const EVENING = 12 * 3600_000;
/** How long news stand, in milliseconds: a little longer than at the other table, since whoever holds the phone looks at the cards as well. */
const STANDS = 3000;

// The engine's moves: 0 to 31 a card, "Weiter" or "Nein", "Ich spiele", then the games up to Kontra, and at a real table a Sie.
const NO = 32, PLAY = 33, KONTRA = 57, SIE = 59, HAND = 8, /** @type {Place[]} */ PLACES = [0, 1, 2, 3];
const isCard = (/** @type {unknown} */ move) => Number.isInteger(move) && Number(move) >= 0 && Number(move) < NO;
/** What all four are asked for, and nobody hears it if they all say no. */
const isQuiet = (/** @type {Real} */ real) => ['kontra', 're', 'tout'].includes(real.view().phase);

/** @type {Dealt} */
const FIRST = { deal: 1, dealer: null, hand: [], answers: [], isWritten: false };
/** @type {Pick<RealState, 'view' | 'asks' | 'mine' | 'tricks' | 'plays' | 'game' | 'kontra' | 're' | 'bill'>} */
const NOTHING = { view: null, asks: null, mine: [], tricks: [], plays: null, game: null, kontra: null, re: null, bill: null };

export class RealTable {
  /** What is seen (types.ts). @type {RealState} */
  state;
  /** Whether somebody was at this table as the page was closed, earlier in this same evening. */
  wasOpen = false;

  #parts;
  #dealt = FIRST;
  /** The deal before this one, to which one can go back. @type {Dealt | null} */
  #last = null;
  #isOpen = false;
  /** The record as this window read it or wrote it last. @type {string | null} */
  #text = null;
  #isKept = true;
  #newer = false;
  /** @type {Way | null} */
  #way = null;
  /** The engine for each of your decisions, by the number of its state. @type {Map<number, Real>} */
  #reals = new Map();
  #count = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer;

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
    this.#look();
    this.#way = this.#follow(this.#dealt);
    this.state = this.#picture();
  }

  /** @param {boolean} isOpen */
  open(isOpen) {
    if (isOpen === this.#isOpen) return;
    if (this.#look()) this.#lay();
    this.#isOpen = isOpen;
    this.#endEarly();
    // An older version of the page may have left a deal here that was over, and has not kept it.
    if (isOpen && this.state.stage === 'over') this.#hasEnded();
    this.#save();
    this.#show({ change: null });
  }

  /** @param {Place} dealer */
  deals(dealer) {
    if (this.#isBehind() || this.#dealt.answers.length || dealer === this.#dealt.dealer) return;
    // Where it is asked who plays, somebody may have meant that with his tap.
    this.#set({ dealer }, this.#way ? { what: 'deals', place: dealer } : null);
  }

  /** @param {number} card */
  tap(card) {
    if (this.#isBehind()) return;
    const { change, asks } = this.state, { hand } = this.#dealt;
    if (change || asks) return this.#tell({ place: change ? change.place : asks?.place ?? null, move: card });
    if (hand.includes(card)) this.#set({ hand: hand.filter(other => other !== card) });
    else if (hand.length < HAND) this.#set({ hand: [...hand, card] });
    else this.#show({ news: { what: 'eight' } });
  }

  /** @param {Entry} entry */
  tell(entry) {
    if (!this.#isBehind()) this.#tell(entry);
  }

  nobody() {
    if (this.#isBehind() || !this.#way || this.state.asks?.what !== 'plays') return;
    this.#dealt = { ...this.#dealt, answers: [...this.#dealt.answers, this.#way.steps.map(({ entry }) => entry)] };
    const way = this.#follow(this.#dealt);
    this.#hasEnded(way);
    this.#leave(way);
    this.#begun({ what: 'thrown' });
  }

  back() {
    if (this.#isBehind()) return;
    const { answers, hand } = this.#dealt;
    if (this.state.change) this.#show({ change: null });
    else if (answers.length) this.#set({ answers: answers.slice(0, -1) });
    else if (hand.length) this.#set({ hand: hand.slice(0, -1) });
    else if (this.#last) this.#comeBack(this.#last);
  }

  /** @param {number | null} at @param {number | null} card */
  change(at, card = null) {
    if (this.#isBehind()) return;
    const told = this.#dealt.answers.flat(), entry = at === null ? null : told[at];
    // Your own card that was the only one you could play is wrong if your hand is.
    if (!entry && card !== null && this.#dealt.hand.includes(card)) return this.changeOwn(card);
    if (at === null || !entry) return this.#show({ news: { what: 'only' } });
    const { place, move: was } = entry;
    if (was === PLAY) return this.#show({ change: { at, place, was, about: 'plays', open: PLACES.filter(other => other !== place).map(place => ({ place, move: PLAY })) } });
    const real = this.#begin(this.#dealt, told.slice(0, at)), { phase } = real.view(), open = real.open().filter(({ place: other, move }) => other !== place || move !== was);
    real.free();
    if (!isCard(was)) return this.#show({ change: { at, place, was, about: phase === 'kontra' || phase === 're' ? phase : 'game', open } });
    // Yours was perhaps one that you have never told the page that you have.
    if (place === 0) open.push(...this.#others);
    // And with one that was told elsewhere it may have changed places.
    const elsewhere = told.filter(({ move }) => isCard(move) && move !== was && !open.some(other => other.move === move)).map(({ move }) => ({ place, move }));
    this.#show({ change: { at, place, was, about: 'card', open: [...open, ...elsewhere.filter(other => !this.#withEntry(this.#dealt, told, at, other).refused)] } });
  }

  /** @param {number} card */
  changeOwn(card) {
    const { hand } = this.#dealt;
    if (this.#isBehind() || !this.#way || !hand.includes(card)) return;
    this.#show({ change: { at: null, place: 0, was: card, about: 'card', open: this.#others } });
  }

  /** The 24 cards that are not yours, as if they were. @returns {Entry[]} */
  get #others() {
    return Array.from({ length: NO }, (_, move) => ({ place: PLACES[0], move })).filter(({ move }) => !this.#dealt.hand.includes(move));
  }

  /** @param {boolean} isEarly */
  early(isEarly) {
    if (this.#isBehind() || !this.#isOpen || isEarly && !canEndEarly(this.state)) return;
    this.#dealt = { ...this.#named, isEarly };
    this.#endEarly();
    this.#save();
    this.#show({});
  }

  finish() {
    if (this.#isBehind() || !this.state.isEarly) return;
    const { evening } = this.#parts, { told, priced: { price } } = evening.state;
    if (!evening.write()) return;
    this.#dealt = { ...this.#dealt, isWritten: true, isEarly: false };
    this.#hasEnded(this.#way, { told, paid: price?.paid[0] ?? 0 });
    this.#begun();
  }

  /** @param {boolean} writes */
  next(writes) {
    if (this.#isBehind()) return;
    const told = this.#told(this.#way);
    if (writes && told) {
      const dealt = this.#named;
      this.#parts.evening.add(told, dealt.name);
      this.#dealt = { ...dealt, isWritten: true };
    }
    this.#begun();
  }

  /** The deal whose bill lies there, as one looks back at it; null as long as it goes on, and for a Sie, in which there was nothing to decide. */
  kept() {
    return this.#endedAs(this.#way);
  }

  /** A tip was shown in this deal. */
  tipped() {
    if (this.#isBehind() || this.#dealt.tipped) return;
    this.#dealt = { ...this.#dealt, tipped: true };
    this.#save();
  }

  /** @template T @param {number} at @param {(seen: import('./types.ts').Seen) => T} read @returns {T | null} */
  peek(at, read) {
    const real = this.#reals.get(at);
    return real ? read(real) : null;
  }

  tally() {
    return this.#way?.real.tally() ?? null;
  }

  /** @param {Pick<StorageEvent, 'key'>} event */
  changed({ key }) {
    if (key === TABLE_KEY || key === null) this.#isBehind();
  }

  /** Lets go of everything, and nothing is shown any more. */
  dispose() {
    clearTimeout(this.#timer);
    this.#free();
  }

  // ---- What is told.

  /** Takes an entry with all that comes by itself before it, or says why it cannot have been. While something is being put right it is that.
   * @param {Entry} entry */
  #tell(entry) {
    const way = this.#way;
    if (this.state.change) return this.#putRight(entry);
    if (!way) return;
    const isIn = (/** @type {Entry[]} */ entries) => entries.some(({ place, move }) => place === entry.place && move === entry.move);
    const at = way.steps.findIndex(({ others }) => isIn(others)), before = (at < 0 ? way.steps : way.steps.slice(0, at)).map(({ entry }) => entry);
    if (at >= 0 || isIn(way.open)) return this.#set({ answers: [...this.#dealt.answers, [...before, entry]] });
    const refused = way.real.play(entry);
    if (refused) this.#show({ news: { what: 'refused', refused, trick: null } });
  }

  /** Puts this entry in the place of the one that was wrong. If its card was entered elsewhere the two change places.
   * @param {Entry} entry */
  #putRight(entry) {
    const { at, place, was } = /** @type {import('./types.ts').RealChange} */ (this.state.change), before = this.#dealt, told = before.answers.flat(), right = entry.move;
    const isOwn = at === null || place === 0 && isCard(right) && !before.hand.includes(right), player = at !== null && was === PLAY && right === PLAY ? entry.place : null;
    const { hand, entries, refused } = isOwn ? this.#withOwn(before, told, was, right) : { hand: before.hand, ...player !== null ? this.#withPlayer(before, told, player) : this.#withEntry(before, told, Number(at), entry) };
    if (refused) {
      const cards = told.slice(0, refused.at).filter(({ move }) => isCard(move)).length;
      return this.#show({ news: { what: 'refused', refused, trick: refused.at === at || !isCard(told[refused.at]?.move) ? null : Math.floor(cards / 4) + 1, isNaming: told[refused.at]?.move > PLAY && told[refused.at].move < KONTRA }, change: this.state.change });
    }
    const isSwapped = isCard(was) && told.some(({ move }) => move === right);
    this.#set({ hand, answers: this.#answers({ ...before, hand }, entries) }, isSwapped ? { what: 'swapped', cards: [was, right] } : { what: 'changed' });
  }

  /** The entries as they were told one by one, each with what comes by itself before it. With another card or another game something else may do that than before. What now comes by
   * itself at the end stays with the last answer, or it would be lost if the change is taken back.
   * @param {Dealt} dealt @param {Entry[]} entries @returns {Entry[][]} */
  #answers(dealt, entries) {
    const real = this.#begin(dealt, []), /** @type {Entry[][]} */ answers = [], /** @type {Entry[]} */ those = [];
    for (const entry of entries) {
      those.push(entry);
      if (entry.move !== NO && real.open().length > 1) answers.push(those.splice(0));
      real.play(entry);
    }
    real.free();
    if (those.some(({ move }) => move !== NO)) answers.at(-1)?.push(...those);
    return answers;
  }

  /** With a Kontra that nobody had told there can be more entries than before, and with another game fewer: every no that nobody hears comes and goes with its question.
   * @param {Dealt} dealt @param {Entry[]} told @param {number} at @param {Entry} entry */
  #withEntry(dealt, told, at, entry) {
    const real = this.#begin(dealt, told), refused = real.exchange(at, entry), entries = real.entries();
    real.free();
    return { entries, refused };
  }

  /** With another one who plays: he names the same game, and whoever else wanted to play still did, if it can have been so. Of the rest nothing changes but the noes that nobody hears.
   * @param {Dealt} dealt @param {Entry[]} told @param {Place} place */
  #withPlayer(dealt, told, place) {
    const named = told.findIndex(isNamed), before = this.#begin(dealt, []), phases = told.map(entry => { const { phase } = before.view(); before.play(entry); return phase; });
    before.free();
    const others = told.slice(0, named).filter(({ place: other, move }) => move === PLAY && other !== place && other !== told[named].place).map(({ place }) => place);
    const played = (/** @type {(Place | null)[]} */ others) => {
      const real = this.#begin(dealt, []), left = new Set(others);
      const say = (/** @type {Entry} */ entry, /** @type {number} */ at) => { const refused = real.play(entry); return refused && { ...refused, at }; };
      /** @type {Refused | null} */
      let refused = null;
      while (!refused && real.view().phase === 'say') {
        const { place: who } = /** @type {Entry} */ (real.open().find(({ move }) => move === NO));
        refused = say({ place: who, move: who === place || left.delete(who) ? PLAY : NO }, named);
      }
      refused ??= say({ place, move: told[named].move }, named);
      for (let at = named + 1; !refused && at < told.length; at++) {
        if (told[at].move === NO) continue;
        while (isQuiet(real) && real.view().phase !== phases[at]) real.play(/** @type {Entry} */ (real.open().find(({ move }) => move === NO)));
        refused = say(told[at], at);
      }
      const entries = real.entries();
      real.free();
      return { entries, refused };
    };
    const first = played(others);
    return first.refused && others.length ? played([]) : first;
  }

  /** With another card in your own hand, and in its place wherever it was entered.
   * @param {Dealt} dealt @param {Entry[]} told @param {number} was @param {number} right */
  #withOwn(dealt, told, was, right) {
    const other = (/** @type {number} */ move) => (move === was ? right : move === right ? was : move);
    const hand = dealt.hand.map(other), entries = told.map(({ place, move }) => ({ place, move: other(move) })), real = this.#begin({ ...dealt, hand }, []);
    const refused = entries.reduce((/** @type {Refused | null} */ refused, entry) => refused ?? real.play(entry), null);
    real.free();
    return { hand, entries, refused };
  }

  /** @param {Partial<Dealt>} part @param {RealState['news']} news */
  #set(part, news = null) {
    this.#dealt = { ...this.#dealt, ...part };
    this.#lay();
    const isOver = this.state.stage === 'over';
    if (isOver) this.#dealt = this.#named;
    // The game comes first, if there is no room for all.
    this.#save();
    if (isOver) this.#hasEnded();
    else if (this.#dealt.name !== undefined) this.#parts.deals.drop(this.#dealt.name);
    this.#show({ news });
  }

  // ---- What one looks back at.

  /** This deal is over, by itself or as the sheet for the bill has it, and is kept; or not any more, if it has become a Sie.
   * @param {Way | null} way @param {{ told: import('./types.ts').Told, paid: number } | null} early */
  #hasEnded(way = this.#way, early = null) {
    const named = this.#dealt = this.#named, kept = this.#endedAs(way, early), { deals } = this.#parts;
    if (kept) deals.add(kept);
    else deals.drop(named.name);
  }

  /** @param {Way | null} way @param {{ told: import('./types.ts').Told, paid: number } | null} early @returns {import('./types.ts').RealKept | null} */
  #endedAs(way, early = null) {
    const { deal, dealer, hand, answers, name = '', tipped = false } = this.#dealt;
    if (!way || !early && !isOver(way) || way.view.game?.kind === 'sie') return null;
    // What came by itself after the last tap is kept too, but for a word that is only taken to have been a no where the bill has it otherwise. With one that a later tap has told as well
    // it is the look back that leaves out what you are taken to have answered (review.js).
    const known = early && way.real.soFar()?.told, isAll = !early || known && [known.kontra, known.re, known.tout].join() === [early.told.kontra, early.told.re, early.told.tout].join();
    return { name, deal, seat: 3 - Number(dealer), hand, entries: isAll ? way.entries : answers.flat(), told: early?.told ?? null, paid: early?.paid ?? way.real.bill()?.paid[0] ?? 0, tipped, found: null };
  }

  /** The next deal, for which the dealer has moved on.
   * @param {RealState['news']} news */
  #begun(news = null) {
    const { deal, dealer } = this.#last = this.#dealt;
    // The name of the one is none for the other.
    this.#dealt = FIRST;
    this.#set({ deal: deal + 1, dealer: /** @type {Place} */ (((dealer ?? 0) + 1) % 4) }, news);
  }

  /** Back to the deal before this one, with its bill off the evening again, unless somebody has taken it off there already: either way it can be written anew. And of one that was thrown in, to the question who plays.
   * @param {Dealt} last */
  #comeBack(last) {
    const way = this.#follow(last), told = this.#told(way), isThrown = way?.view.phase === 'over' && !told, isTakenBack = last.isWritten && (told !== null || last.name !== undefined) && this.#parts.evening.drop(told, last.name);
    this.#leave(way);
    this.#last = null;
    this.#dealt = FIRST;
    this.#set({ ...last, answers: isThrown ? last.answers.slice(0, -1) : last.answers, isWritten: false }, isTakenBack ? { what: 'back' } : null);
  }

  // ---- What comes of it.

  /** @param {Dealt} dealt @param {Entry[]} entries @returns {Real} */
  #begin({ dealer, hand }, entries) {
    // The dealer has the last seat, and the one to his left the first.
    return this.#parts.Real.restore(this.#parts.rules, 3 - (dealer ?? 0), hand, entries);
  }

  /** How far this deal goes by itself, null as long as it is not known who deals or which cards you have.
   * @param {Dealt} dealt @returns {Way | null} */
  #follow(dealt) {
    if (dealt.dealer === null || dealt.hand.length < HAND) return null;
    const entries = dealt.answers.flat(), real = this.#begin(dealt, entries);
    /** @type {Way} */
    const way = { real, view: real.view(), entries, open: real.open(), steps: [], asides: new Map(), mine: [] };
    for (;;) {
      const { open, asides, view: { phase, holder } } = way;
      if (!open.length || open.length > 1 && (phase === 'name' || phase === 'play')) return way;
      const entry = open.find(({ move }) => move === NO) ?? open[0], others = open.filter(other => other !== entry), about = /** @type {Mine['about']} */ (phase !== 'say' ? phase : holder === null ? 'plays' : 'higher');
      for (const other of others) {
        const word = other.move === SIE ? 'sie' : about;
        asides.set(word, [...asides.get(word) ?? [], other]);
      }
      if (others.some(({ place }) => place === 0)) way.mine.push({ about, real: this.#begin(dealt, entries) });
      way.steps.push({ entry, others });
      entries.push(entry);
      real.play(entry);
      way.open = real.open();
      way.view = real.view();
    }
  }

  /** @param {Way | null} way */
  #leave(way) {
    for (const real of way ? [way.real, ...way.mine.map(({ real }) => real)] : []) real.free();
  }

  #free() {
    this.#leave(this.#way);
    this.#way = null;
    this.#reals.clear();
  }

  /** The game of a deal that is over, as the evening writes it down. Of one that was thrown in there is none.
   * @param {Way | null} way */
  #told(way) {
    const bill = way?.real.bill() ?? null;
    return bill && way?.view.game ? toldOf(bill, way.view.game) : null;
  }

  /** This deal with a name that no other one has, also on another evening. */
  get #named() {
    return { ...this.#dealt, name: this.#dealt.name ?? `${this.#dealt.deal}-${this.#parts.now()}` };
  }

  /** Lays what is certain of a deal that has ended early on the sheet for the bill, as long as somebody is at this table, and takes it off again. */
  #endEarly() {
    const { isEarly, name = '' } = this.#dealt, soFar = isEarly && this.#isOpen && canEndEarly(this.state) ? this.#way?.real.soFar() ?? null : null;
    this.#parts.evening.lay(soFar && { ...soFar, told: { ...UNTOLD, ...soFar.told }, deal: name });
    this.state = { ...this.state, isEarly: soFar !== null };
  }

  /** Lays the deal as it was told last on the table. */
  #lay() {
    this.#free();
    this.#way = this.#follow(this.#dealt);
    this.#count += 1;
    this.state = this.#picture();
    this.#endEarly();
  }

  /** @returns {RealState} */
  #picture() {
    const { deal, dealer, hand, answers } = this.#dealt, way = this.#way, at = this.#count * PLACES.length;
    const rest = { at, deal, dealer, hand, canGoBack: answers.length + hand.length > 0 || this.#last !== null, isEarly: false, change: null, news: null, isKept: this.#isKept, newer: this.#newer };
    if (!way) return { stage: 'hand', ...rest, ...NOTHING };
    const { real, view, entries, open, asides, mine } = way, plays = asides.get('plays') ?? [], told = answers.flat();
    const all = { tricks: tricksOf(entries, told.length, view), ...wordsOf(told) };
    if (isOver(way)) return { stage: 'over', ...rest, ...NOTHING, ...all, view, bill: inLines(real.bill()) };
    const what = plays.length ? 'plays' : view.phase === 'name' ? 'game' : 'card', place = plays.length ? null : open[0].place;
    // What is asked comes before what is told beside it, and so is the first that the KI thinks about.
    const decisions = place === 0 ? [{ about: /** @type {Mine['about']} */ (what), real }, ...mine] : mine;
    this.#reals = new Map(decisions.map(({ real }, index) => [at + index, real]));
    return {
      stage: 'asks', ...rest, ...NOTHING, ...all, view: plays.length ? viewOf(this.#begin(this.#dealt, told)) : view,
      asks: { what, place, open: plays.length ? plays : open, asides: [...asides].flatMap(([word, open]) => (word === 'plays' ? [] : [{ word: /** @type {import('./types.ts').Aside} */ (word), open }])) },
      mine: decisions.map(({ about, real }, index) => ({ about, state: stateOf(real, at + index, deal) })),
    };
  }

  /** @param {Partial<Pick<RealState, 'change' | 'news'>>} what */
  #show({ change = null, news = null }) {
    clearTimeout(this.#timer);
    if (news) this.#timer = setTimeout(() => this.#show({ change: this.state.change }), STANDS);
    this.state = { ...this.state, change, news, isKept: this.#isKept, newer: this.#newer };
    this.#parts.onChange(this.state);
  }

  // ---- What is kept.

  /** Whether another window has gone on with the game meanwhile. Then it stands here too. */
  #isBehind() {
    if (!this.#look()) return false;
    this.#lay();
    this.#show({});
    return true;
  }

  /** Reads what lies in the storage, if this window does not know it yet, and gives back whether there is a game in it. What a newer version has written is left alone, and what
   * is no record of a game the next tap writes over. */
  #look() {
    const { storage, now } = this.#parts;
    let text = null;
    try {
      text = storage?.getItem(TABLE_KEY) ?? null;
      if (!storage) this.#isKept = false;
    } catch {
      this.#isKept = false;
    }
    if (text === null || text === this.#text) return false;
    this.#text = text;
    const record = parsed(text), dealt = dealtOf(record?.dealt);
    this.#newer = record?.format > FORMAT;
    if (this.#newer) this.#isKept = false;
    if (record?.format !== FORMAT || !dealt) return false;
    this.#dealt = this.#sound(dealt);
    this.#last = dealtOf(record.last) && this.#sound(/** @type {Dealt} */ (dealtOf(record.last)));
    this.wasOpen = record.isOpen === true && now() - record.when < EVENING;
    return true;
  }

  /** This deal with as many of its answers, from the first one on, as the engine can follow.
   * @param {Dealt} dealt @returns {Dealt} */
  #sound(dealt) {
    if (dealt.dealer === null || dealt.hand.length < HAND) return { ...dealt, answers: [] };
    for (let { answers } = dealt; answers.length; answers = answers.slice(0, -1)) {
      try {
        this.#begin(dealt, answers.flat()).free();
        return { ...dealt, answers };
      } catch { /* The last of these cannot have been. */ }
    }
    return { ...dealt, answers: [] };
  }

  #save() {
    const { storage, now } = this.#parts;
    if (this.#newer) return;
    const text = JSON.stringify({ format: FORMAT, isOpen: this.#isOpen, when: now(), dealt: this.#dealt, last: this.#last }), write = () => storage?.setItem(TABLE_KEY, text);
    try {
      try { write(); } catch { giveWay(/** @type {Storage} */ (storage), write); }
      this.#isKept = storage !== null;
      this.#text = text;
    } catch {
      this.#isKept = false;
    }
  }
}

/** Whether nothing more can come, and nobody has to say either that nobody plays. @param {Way} way */
const isOver = ({ open, asides }) => !open.length && !asides.get('plays')?.length;

/** Whether this deal can end before its last card: once the first one lies there, and as long as nothing is being put right.
 * @param {RealState} state */
export const canEndEarly = ({ stage, tricks, change }) => stage === 'asks' && tricks.length > 0 && !change;

/** @param {Real} real */
function viewOf(real) {
  const view = real.view();
  real.free();
  return view;
}

/** What the adviser and the screen want to know of a decision, as at the other table, where nobody is waited for.
 * @param {Real} real @param {number} at @param {number} deal @returns {import('./types.ts').State} */
const stateOf = (real, at, deal) => ({ stage: 'play', view: real.view(), choices: real.choices(), bill: null, deal, totals: [0, 0, 0, 0], window: null, stands: false, anew: false, at });

const isNamed = (/** @type {Entry} */ { move }) => move > PLAY && move < KONTRA;

/** Who has said that he plays and named the game, and where; and what came of the questions for Kontra and Re that were asked until the second card: who has said it, or the last one to which nobody did.
 * @param {Entry[]} told @returns {Pick<RealState, 'plays' | 'game' | 'kontra' | 're'>} */
function wordsOf(told) {
  const named = told.findIndex(isNamed), /** @type {Pick<RealState, 'plays' | 'game' | 'kontra' | 're'>} */ words = { plays: null, game: named < 0 ? null : named, kontra: null, re: null };
  if (named >= 0) words.plays = { at: told.findLastIndex(({ place, move }, at) => at < named && move === PLAY && place === told[named].place), place: told[named].place };
  for (let at = named + 1, cards = 0; named >= 0 && at < told.length && cards < 2; at++) {
    const { place, move } = told[at], word = words.kontra && words.kontra.place !== null ? 're' : 'kontra';
    if (isCard(move)) cards += 1;
    else if (place === null || move === KONTRA) words[word] = { at, place };
  }
  return words;
}

/** The tricks, four cards each but the last. Whoever leads the next one has taken it.
 * @param {Entry[]} entries @param {number} told so many of them somebody has told @param {import('./types.ts').View} view @returns {RealState['tricks']} */
function tricksOf(entries, told, view) {
  const cards = entries.flatMap(({ place, move }, at) => (isCard(move) && place !== null ? [{ place, card: move, at: at < told ? at : null }] : []));
  return Array.from({ length: Math.ceil(cards.length / 4) }, (_, trick) => {
    const four = cards.slice(4 * trick, 4 * trick + 4), by = (/** @type {number} */ place) => four.find(card => card.place === place);
    return { cards: PLACES.map(place => { const { card = 0, at = null } = by(place) ?? {}; return by(place) ? { card, at } : null; }), led: four[0].place, best: cards[4 * trick + 4]?.place ?? (view.trick ?? view.last)?.best ?? four[0].place };
  });
}

/** @param {string} text */
function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A deal as a record has it, null if it is none. Whether its entries can have been is the engine's to judge.
 * @param {any} record @returns {Dealt | null} */
function dealtOf(record) {
  const { deal, dealer, hand, answers, isWritten, name, isEarly, tipped } = record ?? {}, isEntry = (/** @type {any} */ entry) => (entry?.place === null || PLACES.includes(entry?.place)) && Number.isInteger(entry?.move);
  if (!Number.isSafeInteger(deal) || deal < 1 || dealer !== null && !PLACES.includes(dealer) || !Array.isArray(hand) || hand.length > HAND || !hand.every(isCard) || new Set(hand).size < hand.length) return null;
  const isAnswer = (/** @type {any} */ answer) => Array.isArray(answer) && answer.length > 0 && answer.every(isEntry), first = Array.isArray(answers) ? answers.findIndex(answer => !isAnswer(answer)) : 0;
  return { deal, dealer, hand, answers: first < 0 ? answers : (answers ?? []).slice(0, first), isWritten: isWritten === true, ...typeof name === 'string' ? { name, isEarly: isEarly === true } : {}, ...tipped === true ? { tipped } : {} };
}
