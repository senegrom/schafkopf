/** The customs of the game, as those who teach it have them, for whatever position comes up: which moves are right by each. The tips are held to them
 * (adviser.js), and so is every move of whole deals, as it is measured whether the KI gives good tips (scripts/measure-help.mjs). In help-positions.mjs
 * beside that script each has its sentence, and positions to which it gives a clear answer; the tests hold these functions to those. All of it goes by what
 * the player can know: whose side somebody is on, and what he can still have. For a few answers there is no custom: they are measured all the same. */

/** @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').Question} Question
 * What a custom has to say in a position: which moves are `right`, `among` those that it is about.
 * @typedef {{ kind: string, right: number[], among: number[] }} Custom
 * The same of all of them, by their kinds: nothing, or the moves that are right among all that are open, or both.
 * @typedef {Record<string, false | number[] | Pick<Custom, 'right' | 'among'>>} Found
 * @typedef {(card: number) => boolean} Is */

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
const SAU = 7, ZEHN = 6, OBER = 4, UNTER = 3, HERZ = 2;
/** The suits whose Sau can be called, in the order of the games that call them. */
const CALLABLE = [0, 1, 3];
const ALL = Array.from({ length: 32 }, (_, card) => card);

/** @param {number} card */
const suitOf = card => card >> 3;
/** @param {number} card */
const rankOf = card => card & 7;
/** @param {number} card */
const points = card => [0, 0, 0, 2, 3, 4, 10, 11][rankOf(card)];
/** @type {Is} */
const isSau = card => rankOf(card) === SAU;
/** @type {Is} */
const isZehn = card => rankOf(card) === ZEHN;
/** @param {number[]} cards */
const fat = cards => cards.filter(card => points(card) >= 10);
/** @param {number[]} cards */
const empty = cards => cards.filter(card => !points(card));
/** From so many Augen on the engine too says of a card that it smears. */
const WORTH = 4;

/** Whoever has said yes against the KI's advice names a game that it has never had to name: held against the one in which he has the most trumps. */
export const NAMED_ANYHOW = 'names the game with the most trumps';

/** Of the planes that the engine draws for whoever has the turn (engine/schafkopf-core/src/observe.rs): added to a place that with what it may still hold; the
 * one that says that the called suit has been led; and added to a place the one that says that it has the called Sau, as far as he can know. */
const MAY = 90, SOUGHT = 95, HOLDS = 96;
/** @param {Uint8Array} planes @param {number} plane */
const shown = (planes, plane) => ALL.filter(card => planes[plane * ALL.length + card]);

/** The customs that have something to say where you are asked, and that leave you a choice.
 * @param {View} view @param {Question} asked @returns {Custom[]} */
export function customsIn(view, asked) {
  const open = [...asked.mask].flatMap((can, move) => (can ? [move] : []));
  return Object.entries(found(view, open, asked.planes))
    .flatMap(([kind, said]) => (said ? [{ kind, among: open, ...(Array.isArray(said) ? { right: said } : said) }] : []))
    .filter(({ right, among }) => right.length > 0 && among.some(move => !right.includes(move)));
}

/** The kinds of those that this move breaks. @param {Custom[]} customs @param {number} move */
export const brokenBy = (customs, move) => customs.filter(({ right, among }) => among.includes(move) && !right.includes(move)).map(({ kind }) => kind);

/** @param {View} view @param {number[]} open @param {Uint8Array} planes @returns {Found} */
function found(view, open, planes) {
  switch (view.phase) {
    case 'say': return speaking(view);
    case 'name': return naming(view, open);
    case 'kontra': return doubling(view);
    // When to say Re, or to make it a Tout, nobody teaches: so either answer is held against the other, and only what was measured tells.
    case 're': return { 'says Re': open.filter(move => move === KONTRA), 'says no to Re': [PASS] };
    case 'tout': return { 'says Tout': open.filter(move => move >= NAME), 'says no to Tout': [PASS] };
    case 'play': return view.trick ? following(view, view.trick, open, planes) : leading(view, open, planes);
    default: return {};
  }
}

// ---- The cards.

/** The game as you can know it. @param {View} view @param {Uint8Array} planes */
function known({ game, declarer, trumps }, planes) {
  const isRuf = game?.kind === 'ruf', isAlone = !isRuf, plays = declarer === 0;
  const partner = isRuf ? [0, 1, 2, 3].find(place => shown(planes, HOLDS + place).length) : undefined;
  /** @type {Is} */
  const isTrump = card => trumps.includes(card);
  return {
    isRuf, isAlone, plays, isPartner: partner === 0, isTrump,
    /** Whether a card takes a trick from another. @param {number} card @param {number} other */
    beats(card, other) {
      if (isTrump(card)) return !isTrump(other) || trumps.indexOf(card) < trumps.indexOf(other);
      return !isTrump(other) && suitOf(card) === suitOf(other) && card > other;
    },
    /** Whether a place is on your side, null as long as you cannot know. @param {number} place */
    side(place) {
      if (place === 0) return true;
      if (isAlone || partner !== undefined) return (place === declarer || place === partner) === (plays || partner === 0);
      return !plays && place === declarer ? false : null;
    },
    /** Whether a place may still have such a card. @param {number} place @param {Is} is */
    mayHave: (place, is) => shown(planes, MAY + place).some(is),
  };
}

/** Before you lead. @param {View} view @param {number[]} open @param {Uint8Array} planes @returns {Found} */
function leading(view, open, planes) {
  const { isRuf, isAlone, plays, isPartner, isTrump, beats, side, mayHave } = known(view, planes), { game, hand } = view;
  const trumps = open.filter(isTrump), plain = open.filter(card => !isTrump(card)), isAgainst = !plays && !isPartner;
  // Nobody who may be on the other side can have a trump any more.
  const isOut = [1, 2, 3].every(place => side(place) || !mayHave(place, isTrump));
  const suit = isRuf ? hand.filter(card => !isTrump(card) && suitOf(card) === game?.suit) : [], isSought = shown(planes, SOUGHT).length > 0;
  // The last trump is kept for the end; and in a Wenz a single Unter draws nothing while somebody has a higher one.
  const hasSome = trumps.length > 1, canDraw = hasSome || trumps.some(card => ![1, 2, 3].some(place => mayHave(place, other => isTrump(other) && beats(other, card))));
  const seeks = isAgainst && !isSought && suit.length > 0, runs = isPartner && !isSought && suit.length > 3 ? suit.filter(card => !isSau(card)) : [];
  /** A Zehn that is all he has of her suit, while her Sau may be with somebody who is not surely on his side. In the called suit one seeks. @type {Is} */
  const isBare = card => isZehn(card) && plain.filter(other => suitOf(other) === suitOf(card)).length === 1 && !(isRuf && suitOf(card) === game?.suit)
    && [1, 2, 3].some(place => side(place) !== true && mayHave(place, other => other === card + 1));
  return {
    'the player draws': isRuf && plays && !isOut && hasSome && trumps,
    'the partner draws': isPartner && !isOut && !runs.length && hasSome && trumps,
    seeks: seeks && suit,
    'seeks with the Zehn alone': seeks && suit.length === 1 && suit.filter(isZehn),
    'seeks low': seeks && { right: empty(suit).length ? empty(suit) : suit.filter(card => !isZehn(card)), among: suit },
    'leads a plain suit': isRuf && isAgainst && !seeks && plain,
    'leads a plain suit against one alone': isAlone && isAgainst && plain,
    'runs away': runs,
    'runs away low': { right: empty(runs), among: runs },
    'draws in a Wenz': game?.kind === 'wenz' && plays && !isOut && canDraw && trumps,
    'leads a Sau against a Wenz': game?.kind === 'wenz' && isAgainst && !trumps.length && plain.filter(isSau),
    'draws in a Solo': game?.kind === 'solo' && plays && !isOut && hasSome && trumps,
    'stops drawing': plays && isOut && plain,
    'leads no bare Zehn': plain.some(isBare) && open.filter(card => !isBare(card)),
  };
}

/** Before you add a card. @param {View} view @param {NonNullable<View['trick']>} trick @param {number[]} open @param {Uint8Array} planes @returns {Found} */
function following(view, trick, open, planes) {
  const { isAlone, plays, isTrump, beats, side, mayHave } = known(view, planes), [best, led] = [trick.best, trick.led].map(place => Number(trick.cards[place]));
  const isOurs = side(trick.best), after = [1, 2, 3].filter(place => trick.cards[place] === null), lies = trick.cards.reduce((sum, card) => Number(sum) + (card === null ? 0 : points(card)), 0);
  // A trick is sure if nobody who still plays can take it, or would.
  const isSure = after.every(place => side(place) === isOurs || !mayHave(place, card => beats(card, best)));
  const isOurSure = isOurs === true && isSure, isLastToARichOne = isOurs === false && !after.length && Number(lies) >= 10;
  const over = open.filter(card => beats(card, best)), under = open.filter(card => !over.includes(card));
  // Whoever goes over his own side with a card that is worth something adds to its trick.
  const leaves = [...under, ...over.filter(card => points(card) >= WORTH)];
  const lowest = over.filter(card => over.every(other => other === card || beats(other, card)));
  const unter = over.filter(card => isTrump(card) && rankOf(card) === UNTER);
  /** @type {Is} */
  const isInDanger = card => after.some(place => mayHave(place, other => beats(other, card)));
  return {
    'leaves the trick': isOurSure && leaves,
    'leaves a plain trick': isOurSure && !isTrump(best) && over.some(isTrump) && leaves,
    smears: isOurSure && fat(open),
    'gives little': isOurs === false && isSure && !over.length && empty(open),
    'takes as the last': isLastToARichOne && over,
    // Without a Sau or a Zehn that takes it a König brings something home as well.
    'takes with the right card': isLastToARichOne && { right: fat(over).length ? fat(over) : over.filter(card => lowest.includes(card) || points(card) >= WORTH), among: over },
    'trumps with an Unter': isAlone && plays && view.game?.kind === 'solo' && after.length > 0 && !isTrump(led) && { right: unter, among: [...unter, ...fat(over).filter(isInDanger)] },
  };
}

// ---- The words.

/** The trumps of a hand in a Rufspiel or a Solo, the high ones among them, and the Sauen beside them. @param {number[]} hand */
function strength(hand, suit = HERZ) {
  /** @param {Is} is */
  const count = is => hand.filter(is).length;
  const ober = count(card => rankOf(card) === OBER), unter = count(card => rankOf(card) === UNTER);
  return { ober, unter, trumps: ober + unter + count(card => suitOf(card) === suit && rankOf(card) !== OBER && rankOf(card) !== UNTER), saus: count(card => isSau(card) && suitOf(card) !== suit) };
}

/** The suits whose Sau can be called, each with the plain cards that one has of it. @param {number[]} hand */
const callable = hand => CALLABLE.map(suit => hand.filter(card => suitOf(card) === suit && rankOf(card) !== OBER && rankOf(card) !== UNTER))
  .filter(cards => cards.length > 0 && !cards.some(isSau));

/** The classes from here on are those of a Tout (types.ts). */
const TOUTS = 6;

/** @param {View} view @returns {Found} */
function speaking({ hand, holder, yes }) {
  const { trumps, ober, unter, saus } = strength(hand), high = ober + unter, most = Math.max(...[0, 1, 2, 3].map(suit => strength(hand, suit).trumps));
  // One may think of a Wenz with two Unter, or with one and three Sauen, and of a Solo with six trumps, or with five and three Ober.
  const mayPlayAlone = unter > 1 || unter === 1 && hand.filter(isSau).length > 2 || most > 5 || most === 5 && ober > 2;
  if (holder !== null) return { 'passes after a player': !mayPlayAlone && [PASS], plays: most > 6 && ober > 1 && yes !== null && yes.class < TOUTS && [PLAY] };
  const can = callable(hand).length > 0, isThin = trumps < 4 || !high || trumps === 4 && (!ober || high < 2);
  // Of the four Ober that of Schellen is not enough to play with so few.
  const isFour = trumps === 4 && unter > 0 && saus > 1 && hand.some(card => rankOf(card) === OBER && suitOf(card) <= HERZ);
  return {
    passes: isThin && !mayPlayAlone && [PASS],
    plays: can && ober > 0 && (trumps > 5 && unter > 0 || trumps === 5 && high > 1 && saus > 0 || isFour) && [PLAY],
    'plays with four': can && isFour && [PLAY],
  };
}

/** @param {View} view @param {number[]} open @returns {Found} */
function naming({ hand }, open) {
  const suits = callable(hand), least = Math.min(...suits.map(cards => cards.length)), few = suits.filter(cards => cards.length === least);
  // The partner's Sau takes the card that is laid to her, so of two suits the one is better whose card is worth more.
  const most = Math.max(...few.flat().map(points)), higher = few.filter(cards => cards.some(card => points(card) === most));
  /** @param {number[][]} suits */
  const moves = suits => suits.map(([card]) => NAME + CALLABLE.indexOf(suitOf(card)));
  return {
    calls: { right: moves(few), among: open.filter(move => move < NAME + CALLABLE.length) },
    'calls by the higher card': { right: moves(higher), among: moves(few) },
  };
}

/** @param {View} view @returns {Found} */
function doubling({ hand, game, declarer, partner, trumps }) {
  if (!game || declarer === 0 || partner === 0) return {};
  const own = trumps.filter(card => hand.includes(card)), saus = hand.filter(isSau).length;
  /** @param {number} card */
  const above = card => trumps.slice(0, trumps.indexOf(card)).filter(other => !hand.includes(other)).length;
  // A trump is a sure trick if there are enough smaller ones to be thrown under all that are higher elsewhere.
  const sure = own.filter((card, at) => above(card) < own.length - at).length, isWenz = game.kind === 'wenz';
  return {
    'says Kontra': (isWenz ? own.length > 1 && saus > 1 : sure > 2) && [KONTRA],
    'says no to Kontra': !sure && (!isWenz || saus < 2) && [PASS],
  };
}
