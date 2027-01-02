/** A deal that behaves to the page as the engine's `Deal` in types.ts does, with rules made up to be short: everybody speaks once, and whoever says last
 * that he plays has the game; a card follows the suit printed on it, and the highest card of the suit led takes the trick. Who is asked for Kontra, Re
 * and Tout, when, in which order, and what of all this is told are as in the real one. What a real one does not allow is thrown here too. */

const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
const SAU = 7, OBER = 4, UNTER = 3, SIE = [3, 4, 11, 12, 19, 20, 27, 28], AUGEN = [0, 0, 0, 2, 3, 4, 10, 11];
const NAMES = [0, 1, 2, 3, 9, 10, 11, 12, 13, 19, 20, 21, 22];
const isOnce = cards => cards.length === 32 && new Set(cards).size === 32 && cards.every(card => Number.isInteger(card) && card >= 0 && card < 32);

function gameOf(n) {
  const tout = n >= 13, plain = tout ? n - 10 : n;
  if (plain < 3) return { kind: 'ruf', suit: [0, 1, 3][plain], tout };
  return plain === 3 ? { kind: 'wenz', suit: null, tout } : { kind: 'solo', suit: plain - 9, tout };
}
const classOf = ({ kind, tout }) => ({ ruf: 1, wenz: 4, solo: 5 })[kind] + (tout ? 4 : 0);

export class MadeUpDeal {
  /** Deals that were made and not freed. */
  static alive = 0;

  #seat; #cards; #hands; #moves = []; #isFreed = false;
  #phase = 'say'; #turn = 0; #said = []; #holder = null; #n = null; #declarer = null; #partner = null;
  #kontra = null; #isEarly = false; #re = null; #tricks = []; #table = [null, null, null, null]; #led = 0; #won = [0, 0, 0, 0]; #sie = null;

  constructor(rules, seat, cards) {
    if (!rules || typeof rules.kontra !== 'boolean' || ![0, 1, 2, 3].includes(seat) || !isOnce(cards)) throw new Error('no such deal');
    this.rules = rules;
    this.#seat = seat;
    this.#cards = [...cards];
    this.#hands = [0, 1, 2, 3].map(at => cards.slice(8 * at, 8 * at + 8));
    const sie = this.#hands.findIndex(hand => hand.every(card => SIE.includes(card)));
    if (sie >= 0) [this.#sie, this.#declarer, this.#phase] = [SIE, sie, 'over'];
    MadeUpDeal.alive += 1;
  }

  static fresh(rules, seat, high, low) {
    for (const word of [high, low]) if (!Number.isInteger(word) || word < 0 || word >= 2 ** 32) throw new Error(`${word} is no number of 32 bits`);
    let state = (high ^ (low << 7) ^ low) >>> 0;
    const cards = Array.from({ length: 32 }, (_, card) => card);
    for (let i = 31; i > 0; i -= 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((state / 2 ** 32) * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return new this(rules, seat, cards);
  }

  static restore(rules, seat, cards, moves) {
    if (!Array.isArray(cards) || !Array.isArray(moves)) throw new Error('no record');
    const deal = new this(rules, seat, cards);
    try {
      for (const move of moves) deal.play(move);
    } catch (error) {
      deal.free();
      throw error;
    }
    return deal;
  }

  #use() { if (this.#isFreed) throw new Error('null pointer passed to rust'); }
  #place(seat) { return seat === null ? null : (seat - this.#seat + 4) % 4; }
  #byPlace(bySeat) { return [0, 1, 2, 3].map(place => bySeat[(this.#seat + place) % 4]); }
  #lying() { return this.#table.filter(card => card !== null).length; }
  #declares(seat) { return seat === this.#declarer || seat === this.#partner; }
  #sees(cards, led, best) { return { cards: this.#byPlace(cards), led: this.#place(led), best: this.#place(best) }; }
  /** Seat 0 leads the first trick, so as many cards lie there as seats have played. */
  #next() { return this.#phase === 'over' ? null : ['kontra', 're', 'tout'].includes(this.#phase) ? this.#lying() : this.#turn; }

  record() { this.#use(); return { cards: [...this.#cards], moves: [...this.#moves] }; }
  turn() { this.#use(); return this.#phase === 'over' ? -1 : this.#place(this.#turn); }
  free() { this.#use(); this.#isFreed = true; MadeUpDeal.alive -= 1; }

  /** What the seat to move may do, the engine's `legal`. */
  #legal() {
    const seat = this.#turn;
    switch (this.#phase) {
      case 'say': return [PASS, PLAY];
      case 'name': return NAMES.map(n => NAME + n);
      case 'kontra': return this.#declares(seat) ? [PASS] : [PASS, KONTRA];
      case 're': return this.#declares(seat) ? [PASS, KONTRA] : [PASS];
      case 'tout': return [PASS, NAME + this.#n + 10];
      case 'play': return this.#follows(seat);
      default: return [];
    }
  }

  #follows(seat) {
    const hand = this.#hands[seat], led = this.#table[this.#led];
    const same = led === null ? [] : hand.filter(card => card >> 3 === led >> 3);
    return same.length ? same : hand;
  }

  choices() {
    this.#use();
    if (this.#phase === 'over' || this.#turn !== this.#seat) return [];
    const legal = this.#legal(), playsNext = ['kontra', 're'].includes(this.#phase) && this.#next() === this.#seat;
    return playsNext ? [...legal, ...this.#follows(this.#seat)] : legal;
  }

  /** The engine alone knows better than a network. */
  counted([first]) { this.#use(); return first; }
  corrected(move) { this.#use(); return move; }
  /** What it is given to count out elsewhere says nothing of the other hands. */
  position() {
    this.#use();
    return this.#phase === 'play' && this.#tricks.length > 0 && this.#legal().length > 1 ? { rules: this.rules, cards: [], moves: [...this.#moves] } : null;
  }
  /** Every game is open after a yes. */
  ifYes() {
    this.#use();
    return this.#phase === 'say' ? { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(NAMES.includes(move - NAME))) } : null;
  }
  /** Whoever plays the next card may pick it while he is asked for Kontra or Re. */
  ifNo() {
    this.#use();
    const isPicked = ['kontra', 're'].includes(this.#phase) && this.#next() === this.#seat && this.#turn === this.#seat;
    return isPicked ? { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(this.#follows(this.#seat).includes(move))) } : null;
  }
  /** Too thin is a hand without an Ober. */
  isThin() {
    this.#use();
    return this.#phase === 'say' && this.#holder === null && !this.#hands[this.#turn].some(card => (card & 7) === OBER);
  }
  /** Whoever names a game was asked before whether he plays. */
  beforeYes() {
    this.#use();
    return this.#phase === 'name' ? { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number([PASS, PLAY].includes(move))) } : null;
  }
  /** Whoever may say Kontra or Re once more was asked for it before the lead. */
  beforeLead() {
    this.#use();
    return this.#repeats() ? { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(this.#legal().includes(move))) } : null;
  }
  #repeats() { return this.#lying() > 0 && (this.#phase === 'kontra' || (this.#phase === 're' && this.#isEarly)); }
  /** What there is to say is the engine's to know. This is for a card of yours that may go, and says no more than what lies there with it. */
  facts(card) {
    this.#use();
    const isOpen = this.#phase === 'play' && this.choices().includes(card), there = [...this.#table, card].reduce((sum, one) => sum + (one === null ? 0 : AUGEN[one & 7]), 0);
    return isOpen ? { about: this.#lying() ? 'misses' : 'safe', who: [], count: 0, over: null, ours: null, there, does: [] } : null;
  }
  /** Of what can be kept count of only which cards are still with the others. */
  tally() {
    this.#use();
    const gone = [...this.#tricks.flatMap(({ cards }) => cards), ...this.#table, ...this.#hands[this.#seat]];
    return this.#phase === 'play' && gone.length > 12 - this.#lying() ? { out: this.#cards.filter(card => !gone.includes(card)) } : null;
  }
  strength(game) {
    this.#use();
    const { kind, suit } = gameOf(game), own = kind === 'ruf' ? 2 : suit, isTrump = card => (card & 7) === UNTER || (kind !== 'wenz' && ((card & 7) === OBER || card >> 3 === own));
    const hand = this.#hands[this.#seat], trumps = hand.filter(isTrump), plain = hand.filter(card => !isTrump(card)), of = (cards, rank) => cards.filter(card => (card & 7) === rank).length;
    return { trumps: trumps.length, ober: of(trumps, OBER), unter: of(trumps, UNTER), saus: of(plain, SAU), free: [0, 1, 2, 3].filter(one => one !== own && !plain.some(card => card >> 3 === one)) };
  }

  /** Without the planes, which only the engine can draw. */
  question() {
    this.#use();
    const legal = this.#legal();
    return { planes: new Uint8Array(), mask: Uint8Array.from({ length: 59 }, (_, move) => Number(legal.includes(move))) };
  }

  why(move) {
    this.#use();
    const open = this.choices();
    return open.length && this.#hands[this.#seat].includes(move) && !open.includes(move) ? { reason: 'suit', suit: this.#table[this.#led] >> 3 } : null;
  }

  sorted() { this.#use(); return { hand: [...this.#hands[this.#seat]].sort((a, b) => b - a), gap: 0, trumps: this.#n === null ? [] : [...SIE] }; }

  plain() {
    this.#use();
    const open = this.#legal();
    return this.#phase === 'say' ? (this.#holder === null ? PLAY : PASS) : open[0];
  }

  play(move) {
    this.#use();
    if (!this.#legal().includes(move)) throw new Error(`move ${move} is not open in ${this.#phase}`);
    this.#moves.push(move);
    const say = (word, game = null) => this.#said.push({ place: this.#place(this.#turn), word, class: game ? classOf(game) : word === 'spiele' ? 1 : 0, game });
    switch (this.#phase) {
      case 'say': return this.#speak(move, say);
      case 'name': return this.#name(move - NAME, say);
      case 'kontra':
      case 're': return this.#answer(move === KONTRA, say);
      case 'tout':
        if (move !== PASS) {
          this.#n = move - NAME;
          say('tout', gameOf(this.#n));
        }
        [this.#phase, this.#turn] = ['play', 0];
        return undefined;
      default: return this.#lay(move);
    }
  }

  #speak(move, say) {
    say(move === PASS ? 'weiter' : this.#holder === null ? 'spiele' : 'auch');
    if (move === PLAY) this.#holder = this.#turn;
    this.#turn += 1;
    if (this.#turn < 4) return;
    [this.#phase, this.#turn] = this.#holder === null ? ['over', 0] : ['name', this.#holder];
  }

  #name(n, say) {
    const game = gameOf(n);
    say('game', game);
    [this.#n, this.#declarer] = [n, this.#turn];
    if (game.kind === 'ruf') this.#partner = this.#hands.findIndex(hand => hand.includes(game.suit * 8 + SAU));
    if (this.#partner === this.#declarer) this.#partner = null;
    this.#ask();
  }

  #ask() {
    this.#phase = this.rules.kontra && this.#kontra === null ? 'kontra' : this.#kontra !== null && this.#re === null ? 're' : 'play';
    this.#turn = this.#phase === 'play' ? this.#lying() : 0;
  }

  #answer(doubles, say) {
    const seat = this.#turn, isKontra = this.#phase === 'kontra';
    if (doubles) say(isKontra ? 'kontra' : 're');
    this.#turn += 1;
    if (doubles && isKontra) {
      [this.#kontra, this.#isEarly] = [seat, !this.#lying()];
      this.#ask();
      return;
    }
    if (doubles) this.#re = seat;
    if (!doubles && this.#turn < 4) return;
    const asksForTout = this.#lying() === 0 && this.#kontra !== null && this.#n >= 3 && this.#n < 13;
    [this.#phase, this.#turn] = asksForTout ? ['tout', this.#declarer] : ['play', this.#lying()];
  }

  #lay(card) {
    const seat = this.#turn;
    if (!this.#lying()) this.#led = seat;
    this.#table[seat] = card;
    this.#hands[seat] = this.#hands[seat].filter(other => other !== card);
    if (this.#lying() < 4) {
      this.#turn = (seat + 1) % 4;
      if (this.rules.kontra && !this.#tricks.length && this.#lying() === 1) this.#ask();
      return;
    }
    const best = this.#best();
    this.#tricks.push({ cards: this.#table, led: this.#led, best });
    this.#won[best] += 1;
    [this.#table, this.#turn] = [[null, null, null, null], best];
    if (this.#tricks.length === 8) this.#phase = 'over';
  }

  #best() {
    const led = this.#table[this.#led] >> 3;
    const counts = this.#table.map(card => (card !== null && card >> 3 === led ? card : -1));
    return counts.indexOf(Math.max(...counts));
  }

  view() {
    this.#use();
    const seat = this.#seat, isYours = this.#phase === 'say' && this.#turn === seat, last = this.#tricks.at(-1);
    const isOpen = this.#partner !== null && (this.#partner === seat || this.#re === this.#partner || this.#shown());
    return {
      phase: this.#phase, repeats: this.#repeats(), dealer: this.#place(3), turn: this.#place(this.#next()), ...this.sorted(), hidden: 0, said: this.#said.map(entry => ({ ...entry })),
      holder: this.#place(this.#holder), promised: this.#holder === null ? 0 : 1, yes: isYours ? { word: this.#holder === null ? 'spiele' : 'auch', class: 1, least: 1 } : null,
      game: this.#sie ? { kind: 'sie', suit: null, tout: false } : this.#n === null ? null : gameOf(this.#n),
      declarer: this.#place(this.#declarer), partner: isOpen ? this.#place(this.#partner) : null,
      stake: 2 ** ((this.#kontra !== null) + (this.#re !== null)),
      trick: this.#lying() ? this.#sees(this.#table, this.#led, this.#best()) : null, last: last ? this.#sees(last.cards, last.led, last.best) : null,
      won: this.#byPlace(this.#won), sie: this.#sie && [...this.#sie],
    };
  }

  #shown() {
    const sau = gameOf(this.#n).suit * 8 + SAU;
    return this.#table.includes(sau) || this.#tricks.some(({ cards }) => cards.includes(sau));
  }

  bill() {
    this.#use();
    if (this.#phase !== 'over' || this.#declarer === null) return null;
    const tricks = [0, 1, 2, 3].filter(seat => this.#declares(seat)).reduce((sum, seat) => sum + this.#won[seat], 0);
    const won = this.#sie !== null || tricks > 4, value = 10 * this.view().stake * (won ? 1 : -1), share = this.#partner === null ? 3 : 1;
    const side = [this.#declarer, this.#partner].filter(seat => seat !== null).map(seat => this.#place(seat));
    return {
      side, won, points: [tricks * 15, 120 - tricks * 15], tricks: [tricks, 8 - tricks], parts: [{ what: 'game', count: 1, value: Math.abs(value), times: 1 }],
      value: Math.abs(value), paid: this.#byPlace([0, 1, 2, 3].map(seat => (this.#declares(seat) ? share * value : -value))),
      all: this.#tricks.map(({ cards, led, best }) => ({ ...this.#sees(cards, led, best), points: 15 })),
    };
  }
}
