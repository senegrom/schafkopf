/** The customs of the game, as those who teach it have them, for whatever position comes up: which moves are right by each. The tips are held to them
 * (adviser.js), and so is every move of whole deals, as it is measured whether the KI gives good tips (scripts/measure-help.mjs). In help-positions.mjs
 * beside that script each has its sentence, and positions to which it gives a clear answer; the tests hold these functions to those. All of it goes by what
 * the player can know: whose side somebody is on, and what he can still have. */

/** @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').Game} Game
 * What a custom has to say in a position: which moves are `right`, `among` those that it is about.
 * @typedef {{ kind: string, right: number[], among: number[] }} Custom
 * The same of all of them, by their kinds: nothing, or the moves that are right among all that are open, or both.
 * @typedef {Record<string, false | number[] | Pick<Custom, 'right' | 'among'>>} Found */

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
const SAU = 7, ZEHN = 6, OBER = 4, UNTER = 3, HERZ = 2;
const suitOf = (/** @type {number} */ card) => card >> 3, rankOf = (/** @type {number} */ card) => card & 7;
const points = (/** @type {number} */ card) => [0, 0, 0, 2, 3, 4, 10, 11][rankOf(card)];
const fat = (/** @type {number[]} */ cards, least = 10) => cards.filter(card => points(card) >= least), empty = (/** @type {number[]} */ cards) => cards.filter(card => !points(card));
/** From so many Augen on the engine too says of a card that it smears. */
const WORTH = 4;
const ALL = Array.from({ length: 32 }, (_, card) => card);

/** Of the planes that the engine draws for whoever has the turn (engine/schafkopf-core/src/observe.rs): added to a place that with what it may still hold; the
 * one that says that the called suit has been led; and added to a place the one that says that it has the called Sau, as far as he can know. */
const MAY = 90, SOUGHT = 95, HOLDS = 96;
const shown = (/** @type {Uint8Array} */ planes, /** @type {number} */ plane) => ALL.filter(card => planes[plane * ALL.length + card]);

/** The customs that have something to say where you are asked, and that leave you a choice.
 * @param {View} view @param {import('./types.ts').Question} asked @returns {Custom[]} */
export function customsIn(view, { planes, mask }) {
  const open = [...mask].flatMap((can, move) => (can ? [move] : []));
  const found = view.phase === 'play' ? playing(view, open, planes) : view.phase === 'say' ? speaking(view) : view.phase === 'name' ? naming(view, open) : view.phase === 'kontra' ? doubling(view) : {};
  return Object.entries(found).flatMap(([kind, said]) => (said ? [{ kind, among: open, ...(Array.isArray(said) ? { right: said } : said) }] : []))
    .filter(({ right, among }) => right.length > 0 && among.some(move => !right.includes(move)));
}

/** The kinds of those that this move breaks. @param {Custom[]} customs @param {number} move */
export const brokenBy = (customs, move) => customs.filter(({ right, among }) => among.includes(move) && !right.includes(move)).map(({ kind }) => kind);

/** @param {View} view @param {number[]} open @param {Uint8Array} planes @returns {Found} */
function playing({ game, declarer, trick, hand, trumps: all }, open, planes) {
  if (!game) return {};
  const isTrump = (/** @type {number} */ card) => all.includes(card), trumps = open.filter(isTrump), plain = open.filter(card => !isTrump(card));
  const beats = (/** @type {number} */ card, /** @type {number} */ other) => (isTrump(card) ? !isTrump(other) || all.indexOf(card) < all.indexOf(other) : !isTrump(other) && suitOf(card) === suitOf(other) && card > other);
  const isRuf = game.kind === 'ruf', plays = declarer === 0, partner = isRuf ? [0, 1, 2, 3].find(place => shown(planes, HOLDS + place).length) : undefined, isPartner = partner === 0;
  /** Whether a place is on your side, null as long as you cannot know. @param {number} place */
  const side = place => {
    if (place === 0) return true;
    if (!isRuf || partner !== undefined) return (place === declarer || place === partner) === (plays || isPartner);
    return !plays && place === declarer ? false : null;
  };
  /** Whether he may still have such a card. @param {number} place @param {(card: number) => boolean} is */
  const mayHave = (place, is) => shown(planes, MAY + place).some(is);
  if (!trick) {
    const isCalled = (/** @type {number} */ card) => isRuf && !isTrump(card) && suitOf(card) === game.suit, suit = hand.filter(isCalled), isSought = shown(planes, SOUGHT).length > 0;
    const isAgainst = !plays && !isPartner, seeks = isAgainst && !isSought && suit.length > 0, runs = isPartner && !isSought && suit.length > 3 ? suit.filter(card => rankOf(card) !== SAU) : [];
    const isZehn = (/** @type {number} */ card) => rankOf(card) === ZEHN, isOut = [1, 2, 3].every(place => side(place) || !mayHave(place, isTrump));
    return {
      'the player draws': isRuf && plays && !isOut && trumps,
      'the partner draws': isPartner && !isOut && !runs.length && trumps,
      seeks: seeks && suit,
      'seeks with the Zehn alone': seeks && suit.length === 1 && suit.filter(isZehn),
      'seeks low': seeks && { right: empty(suit).length ? empty(suit) : suit.filter(card => !isZehn(card)), among: suit },
      'leads a plain suit': isRuf && isAgainst && !seeks && plain,
      'leads a plain suit against one alone': !isRuf && isAgainst && plain,
      'runs away': runs,
      'runs away low': { right: empty(runs), among: runs },
      'draws in a Wenz': game.kind === 'wenz' && plays && !isOut && trumps,
      'leads a Sau against a Wenz': game.kind === 'wenz' && isAgainst && !trumps.length && plain.filter(card => rankOf(card) === SAU),
      'draws in a Solo': game.kind === 'solo' && plays && !isOut && trumps,
      'stops drawing': plays && isOut && plain,
    };
  }
  const best = /** @type {number} */ (trick.cards[trick.best]), led = /** @type {number} */ (trick.cards[trick.led]), isOurs = side(trick.best), after = [1, 2, 3].filter(place => trick.cards[place] === null);
  // Sure is a trick if nobody who still plays can take it, or would.
  const isSure = after.every(place => side(place) === isOurs || !mayHave(place, card => beats(card, best))), isOurSure = isOurs === true && isSure;
  const over = open.filter(card => beats(card, best)), under = open.filter(card => !over.includes(card)), lies = trick.cards.reduce((/** @type {number} */ sum, card) => sum + (card === null ? 0 : points(card)), 0);
  // Whoever goes over his own side with a card that is worth something adds to its trick.
  const leaves = [...under, ...fat(over, WORTH)], unter = over.filter(card => isTrump(card) && rankOf(card) === UNTER), isLast = isOurs === false && !after.length && lies >= 10;
  return {
    'leaves the trick': isOurSure && leaves,
    'leaves a plain trick': isOurSure && !isTrump(best) && over.some(isTrump) && leaves,
    smears: isOurSure && fat(open),
    'gives little': isOurs === false && isSure && !over.length && empty(open),
    'takes as the last': isLast && over,
    'takes with the right card': isLast && over.length > 0 && { right: fat(over).length ? fat(over) : [over.reduce((low, card) => (beats(low, card) ? card : low))], among: over },
    'trumps with an Unter': game.kind === 'solo' && plays && after.length > 0 && !isTrump(led) && { right: unter, among: [...unter, ...fat(over).filter(isTrump)] },
  };
}

/** The trumps of a hand in a Rufspiel or a Solo, the high ones among them, and the Sauen beside them. @param {number[]} hand */
function strength(hand, suit = HERZ) {
  const isHigh = (/** @type {number} */ card) => rankOf(card) === OBER || rankOf(card) === UNTER, count = (/** @type {(card: number) => boolean} */ is) => hand.filter(is).length;
  return { trumps: count(card => isHigh(card) || suitOf(card) === suit), ober: count(card => rankOf(card) === OBER), unter: count(card => rankOf(card) === UNTER), saus: count(card => rankOf(card) === SAU && suitOf(card) !== suit) };
}

/** The suits whose Sau can be called, each with the plain cards that one has of it. @param {number[]} hand */
const callable = hand => [0, 1, 3].map(suit => hand.filter(card => suitOf(card) === suit && ![OBER, UNTER].includes(rankOf(card)))).filter(cards => cards.length && !cards.some(card => rankOf(card) === SAU));

/** @param {View} view @returns {Found} */
function speaking({ hand, holder }) {
  const { trumps, ober, unter, saus } = strength(hand), high = ober + unter, solo = Math.max(...[0, 1, 2, 3].map(suit => strength(hand, suit).trumps));
  if (holder !== null) return { 'passes after a player': solo < 6 && unter < 2 && [PASS], plays: solo > 6 && ober > 1 && [PLAY] };
  // Of the four Ober that of Schellen is not enough to play with so few.
  const isThin = trumps < 4 || !high || trumps === 4 && (!ober || high < 2), isFour = trumps === 4 && unter > 0 && saus > 1 && hand.some(card => rankOf(card) === OBER && suitOf(card) <= HERZ), can = callable(hand).length > 0;
  return {
    passes: isThin && unter < 2 && [PASS],
    plays: can && ober > 0 && (trumps > 5 && unter > 0 || trumps === 5 && high > 1 && saus > 0 || isFour) && [PLAY],
    'plays with four': can && isFour && [PLAY],
  };
}

/** @param {View} view @param {number[]} open @returns {Found} */
function naming({ hand }, open) {
  const suits = callable(hand), least = Math.min(...suits.map(cards => cards.length)), few = suits.filter(cards => cards.length === least), rich = few.filter(cards => cards.some(card => rankOf(card) === ZEHN));
  const moveOf = (/** @type {number[]} */ [card]) => NAME + (suitOf(card) === 3 ? 2 : suitOf(card));
  return { calls: { right: (rich.length ? rich : few).map(moveOf), among: open.filter(move => move < NAME + 3) } };
}

/** @param {View} view @returns {Found} */
function doubling({ hand, game, declarer, partner, trumps }) {
  if (!game || declarer === 0 || partner === 0) return {};
  // A trump is a sure trick if there are enough smaller ones to be thrown under all that are higher elsewhere.
  const own = trumps.filter(card => hand.includes(card)), above = (/** @type {number} */ card) => trumps.slice(0, trumps.indexOf(card)).filter(other => !hand.includes(other)).length;
  const sure = own.filter((card, at) => above(card) < own.length - at).length, saus = hand.filter(card => rankOf(card) === SAU).length;
  const isStrong = game.kind === 'wenz' ? own.length > 1 && saus > 1 : sure > 2, isWeak = !sure && (game.kind !== 'wenz' || saus < 2);
  return { 'says Kontra': isStrong && [KONTRA], 'says no to Kontra': isWeak && [PASS] };
}
