/** Why the KI does what it does: a rule of thumb that everybody knows who plays, and only where the network itself keeps to it in this very position. Nobody has
 * taught it any: it has learned from its own games alone, and found most of them by itself. None has a part in the tip, and of one that the tip breaks nothing is
 * said. All of it goes by what the player can know, by the shares and by the move, so whoever looks back at a deal finds the same reason in the same three,
 * but for one that his own move keeps as well where the KI wanted another. */
import { gameOf } from './screen.js';

/** @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').Place} Place
 * @typedef {import('./types.ts').Reason} Reason
 * @typedef {(card: number) => boolean} Is
 * What a rule has to say here: which moves keep it, `among` those that it is about, and what its sentence needs.
 * @typedef {{ right: number[], among: number[] } & Omit<Reason, 'rule'>} Says
 * @typedef {Partial<Record<Reason['rule'], Says | false>>} Found */

// The engine's moves: 0 to 31 a card, and then these. A card is suit x 8 + rank.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
const SAU = 7, ZEHN = 6, OBER = 4, UNTER = 3, HERZ = 2, SUITS = [0, 1, 2, 3];
/** The other three, by place. @type {Place[]} */
const OTHERS = [1, 2, 3];
/** The suits whose Sau can be called, in the order of the games that call her. */
const CALLABLE = [0, 1, 3];
/** The classes of two games (types.ts). */
const RUFSPIEL = 1, SOLO = 5;
/** The planes that the engine draws for whoever has the turn (engine/schafkopf-core/src/observe.rs), 32 cards each: added to a place the one with all that it may
 * still hold; the one that says that the called suit has been led; and added to a place the one that says that it has the called Sau, as far as he can know. */
const MAY = 90, SOUGHT = 95, HOLDS = 96, CARDS = 32;

const suitOf = (/** @type {number} */ card) => card >> 3, rankOf = (/** @type {number} */ card) => card & 7;
const points = (/** @type {number} */ card) => [0, 0, 0, 2, 3, 4, 10, 11][rankOf(card)];
/** @type {Is} */
const isSau = card => rankOf(card) === SAU;
/** @type {Is} */
const isFat = card => rankOf(card) >= ZEHN;
/** What one has of a suit beside its Ober and Unter. @param {number[]} hand @param {number} suit */
const plainOf = (hand, suit) => hand.filter(card => suitOf(card) === suit && rankOf(card) !== OBER && rankOf(card) !== UNTER);

/** The reason for a tip, or null where no rule gives one. Where counting has decided, that is the reason.
 * @param {View} view @param {import('./types.ts').Question} asked the question that it answers @param {Pick<import('./types.ts').Tip, 'advice' | 'game'>} tip
 * @param {number | null} [instead] for whoever looks back, the move that he made: a rule that this one keeps as well tells him nothing of the difference
 * @returns {Reason | null} */
export function reasonFor(view, asked, { advice, game }, instead = null) {
  if (advice?.by !== 'ki') return null;
  const { move, shares } = advice, open = [...asked.mask.keys()].filter(one => asked.mask[one]);
  /** How much the network is for these moves, in whole thousandths, as a deal that is kept has its shares: there a move with less than one has none.
   * @param {number[]} moves */
  const sum = moves => shares.reduce((sum, share) => sum + (moves.includes(share.move) ? Math.floor(share.part * 1000 + 1e-9) : 0), 0);
  const own = Object.entries(rulesFor(view, move, open, asked.planes, game)).flatMap(([rule, says]) => {
    if (!says || !says.right.includes(move) || says.among.every(other => says.right.includes(other))) return [];
    if (instead !== null && instead !== move && says.right.includes(instead)) return [];
    const { right, among, ...more } = says, [kept, all] = [right, among].map(sum);
    // It is the network's own if nine tenths of what it gives to the moves that the rule is about are for those that keep it. How clear it is for that counts as the
    // page writes it, or the wider of two rules would always seem the clearer one.
    return kept * 10 < all * 9 ? [] : [{ reason: { rule, ...more }, clear: Math.min(99, Math.round(100 * kept / all)), few: right.length }];
  });
  const [first] = own.sort((a, b) => b.clear - a.clear || a.few - b.few);
  return first ? /** @type {Reason} */ (first.reason) : null;
}

/** @param {View} view @param {number} move @param {number[]} open @param {Uint8Array} planes @param {import('./types.ts').Advice | null} game @returns {Found} */
function rulesFor(view, move, open, planes, game) {
  switch (view.phase) {
    case 'say': return speaking(view, open, game);
    case 'name': return naming(view, move, open);
    case 'kontra': return doubling(view, open);
    case 'play': return view.trick ? following(view, view.trick, move, open, planes) : leading(view, open, planes);
    // When to say Re, or to make it a Tout, nobody teaches.
    default: return {};
  }
}

// ---- The cards.

/** The game as you can know it. @param {View} view @param {Uint8Array} planes */
function known({ game, declarer, trumps }, planes) {
  const shown = (/** @type {number} */ plane) => [...planes.subarray(plane * CARDS, (plane + 1) * CARDS)].flatMap((is, card) => (is ? [card] : []));
  const isRuf = game?.kind === 'ruf', plays = declarer === 0, places = /** @type {Place[]} */ ([0, ...OTHERS]);
  /** Who has the called Sau. */
  const partner = isRuf ? places.find(place => shown(HOLDS + place).length) : undefined;
  /** @type {Is} */
  const isTrump = card => trumps.includes(card);
  return {
    plays, partner, isPartner: partner === 0, isAgainst: !plays && partner !== 0, isTrump, isSought: shown(SOUGHT).length > 0,
    /** Whether a card takes a trick from another. @param {number} card @param {number} other */
    beats(card, other) {
      if (isTrump(card)) return !isTrump(other) || trumps.indexOf(card) < trumps.indexOf(other);
      return !isTrump(other) && suitOf(card) === suitOf(other) && card > other;
    },
    /** Whether somebody is on your side, null as long as you cannot know. @param {number} place */
    side(place) {
      if (!isRuf || partner !== undefined) return (place === declarer || place === partner) === (plays || partner === 0);
      return !plays && place === declarer ? false : null;
    },
    /** Whether somebody may still have such a card. @param {number} place @param {Is} is */
    mayHave: (place, is) => shown(MAY + place).some(is),
  };
}

/** Before you lead. @param {View} view @param {number[]} open @param {Uint8Array} planes @returns {Found} */
function leading(view, open, planes) {
  const { plays, partner, isPartner, isAgainst, isTrump, isSought, beats, side, mayHave } = known(view, planes), { game, hand } = view, isWenz = game?.kind === 'wenz';
  const trumps = open.filter(isTrump), plain = open.filter(card => !isTrump(card)), suit = game?.kind === 'ruf' ? plainOf(hand, game.suit ?? 0) : [];
  // Nobody who may be on the other side can have a trump any more.
  const isOut = OTHERS.every(place => side(place) || !mayHave(place, isTrump));
  // The last trump is kept for the end; but in a Wenz a single Unter draws as well if nobody has a higher one.
  const canDraw = trumps.length > 1 || isWenz && trumps.some(card => !OTHERS.some(place => mayHave(place, other => isTrump(other) && beats(other, card))));
  const canSeek = isAgainst && !isSought && suit.length > 0;
  return {
    draws: plays && !isOut && canDraw && { right: trumps, among: open },
    helps: isPartner && !isOut && canDraw && { right: trumps, among: open },
    stops: plays && isOut && { right: plain, among: open },
    // With whoever has her, if you know that already; else it shows now.
    seeks: canSeek && { right: suit, among: open, ...partner && { who: partner } },
    // Once nobody else has a trump none can be drawn; and of the last two cards everybody keeps his trump for the end.
    plain: isAgainst && !canSeek && open.length > 2 && OTHERS.some(place => mayHave(place, isTrump)) && { right: plain, among: open },
    sau: isWenz && isAgainst && !isOut && !trumps.length && { right: plain.filter(isSau), among: open },
  };
}

/** Before you add a card. @param {View} view @param {NonNullable<View['trick']>} trick @param {number} move @param {number[]} open @param {Uint8Array} planes @returns {Found} */
function following(view, trick, move, open, planes) {
  const { plays, beats, side, mayHave } = known(view, planes), best = Number(trick.cards[trick.best]), isOurs = side(trick.best), after = OTHERS.filter(place => trick.cards[place] === null);
  // A trick is sure if nobody who still plays can take it, or would.
  const isSure = after.every(place => side(place) === isOurs || !mayHave(place, card => beats(card, best)));
  // No Augen count in a Tout, so there they are no reason for anything.
  const doCount = !view.game?.tout, over = open.filter(card => beats(card, best)), lies = trick.cards.reduce((/** @type {number} */ sum, card) => sum + (card === null ? 0 : points(card)), 0);
  const isRich = doCount && isOurs === false && !after.length && lies >= 10;
  return {
    leaves: isOurs === true && isSure && { right: open.filter(card => !over.includes(card)), among: open, who: trick.best },
    smears: doCount && isOurs === true && isSure && { right: open.filter(isFat), among: open },
    // Whoever plays a Solo or a Wenz is the only one against you, and is named.
    little: doCount && isOurs === false && isSure && !over.length && { right: open.filter(card => !points(card)), among: open, ...!plays && view.game?.kind !== 'ruf' && { who: trick.best } },
    takes: isRich && { right: over, among: open, count: lies },
    home: isRich && { right: over.filter(isFat), among: over, card: move },
  };
}

// ---- The words.

/** @param {View} view @param {number[]} open @param {import('./types.ts').Advice | null} game which it would be @returns {Found} */
function speaking({ hand, yes }, open, game) {
  const count = (/** @type {Is} */ is) => hand.filter(is).length, ober = count(card => rankOf(card) === OBER), unter = count(card => rankOf(card) === UNTER), high = ober + unter;
  const trumpsIn = (/** @type {number} */ suit) => high + plainOf(hand, suit).length, trumps = trumpsIn(HERZ), most = Math.max(...SUITS.map(trumpsIn)), least = yes?.least ?? 0;
  // One may think of a Wenz with two Unter, or with one and three Sauen, and of a Solo with six trumps, or with five and three Ober.
  const isForMore = unter > 1 || unter === 1 && count(isSau) > 2 || most > 5 || most === 5 && ober > 2, passes = { right: [PASS], among: open }, plays = { right: [PLAY], among: open };
  const { kind, suit } = game ? gameOf(game.move - NAME) : { kind: null, suit: null };
  const isForRuf = ober > 0 && (trumps > 5 && unter > 0 || trumps === 5 && high > 1 && hand.some(card => isSau(card) && suitOf(card) !== HERZ));
  return {
    weak: least === RUFSPIEL && !isForMore && (trumps < 4 || !high || trumps === 4 && (!ober || high < 2)) && { ...passes, count: trumps },
    higher: least > RUFSPIEL && least <= SOLO && !isForMore && { ...passes, class: least },
    strong: kind === 'ruf' ? isForRuf && { ...plays, class: RUFSPIEL } : kind === 'solo' && ober > 1 && trumpsIn(suit ?? HERZ) > 6 && { ...plays, class: SOLO },
  };
}

/** @param {View} view @param {number} move @param {number[]} open @returns {Found} */
function naming({ hand }, move, open) {
  const suits = CALLABLE.map(suit => plainOf(hand, suit)).filter(cards => cards.length && !cards.some(isSau)), least = Math.min(...suits.map(cards => cards.length));
  const short = suits.filter(cards => cards.length === least), best = (/** @type {number[]} */ cards) => Math.max(...cards), most = Math.max(...short.map(cards => points(best(cards))));
  const moves = (/** @type {number[][]} */ suits) => suits.map(([card]) => NAME + CALLABLE.indexOf(suitOf(card))), card = best(plainOf(hand, CALLABLE[move - NAME]));
  return {
    // With three of it nobody is rid of a suit soon.
    short: least < 3 && { right: moves(short), among: open.filter(other => other < NAME + CALLABLE.length), card, count: least },
    fat: { right: moves(short.filter(cards => points(best(cards)) === most)), among: moves(short), card },
  };
}

/** @param {View} view @param {number[]} open @returns {Found} */
function doubling({ hand, trumps, game, declarer, trick }, open) {
  // Your own first card may lie there already.
  const own = trumps.filter(card => hand.includes(card) || trick?.cards[0] === card);
  // The third highest of all, say, is as good as a trick for whoever has three: two smaller ones go under what is higher elsewhere.
  const good = own.filter(card => trumps.indexOf(card) < own.length).length;
  return {
    kontra: good > 2 && { right: [KONTRA], among: open, who: declarer ?? 0 },
    unsure: !good && (game?.kind !== 'wenz' || hand.filter(isSau).length < 2) && { right: [PASS], among: open },
  };
}
