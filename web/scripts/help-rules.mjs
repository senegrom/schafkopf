/** The rules of help-positions.mjs as functions, to be asked in whatever position comes up as the network plays (measure-help.mjs). The tests hold them to
 * those positions. A trick counts as sure only for the last to play, or where nobody who comes after can have anything higher, or would take it. */

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57, isCard = move => move < PASS;
const SAU = 7, ZEHN = 6, OBER = 4, UNTER = 3, HERZ = 2;
const suitOf = card => card >> 3, rankOf = card => card & 7;
const points = card => [0, 0, 0, 2, 3, 4, 10, 11][rankOf(card)], fat = cards => cards.filter(card => points(card) >= 10), empty = cards => cards.filter(card => !points(card));
const ALL = Array.from({ length: 32 }, (_, card) => card);

/** What each rule finds right in the position of whoever has the turn, by the names of the kinds: `right` of the moves `among` which it decides, all that are open
 * unless it says so. Rules that have nothing to say are left out. `deal` is that of a page whose player has the turn. */
export function rulesFor(deal) {
  const view = deal.view(), open = [...deal.question().mask].flatMap((can, move) => (can ? [move] : []));
  const said = view.phase === 'play' ? playing(deal, view, open) : view.phase === 'say' ? speaking(view) : view.phase === 'name' ? naming(view, open) : view.phase === 'kontra' ? doubling(view) : {};
  return Object.entries(said).filter(([, right]) => right).map(([kind, right]) => ({ kind, among: open, ...(Array.isArray(right) ? { right } : right) }))
    .filter(({ right, among }) => right.length > 0 && among.some(move => !right.includes(move)));
}

/** Whether a place is on your side: null as long as you cannot know. */
const sideOf = ({ game, declarer, partner }) => place => {
  if (place === 0) return true;
  if (game.kind !== 'ruf') return (place === declarer) === (declarer === 0);
  if (partner !== null) return [declarer, partner].includes(place) === [declarer, partner].includes(0);
  return declarer !== 0 && place === declarer ? false : null;
};

function playing(deal, view, open) {
  const { game, declarer, partner, trick, hand } = view, fell = deal.record().moves.filter(isCard), unseen = ALL.filter(card => !fell.includes(card) && !hand.includes(card));
  const isTrump = card => view.trumps.includes(card), trumps = open.filter(isTrump), plain = open.filter(card => !isTrump(card));
  const beats = (card, other) => (isTrump(card) ? !isTrump(other) || view.trumps.indexOf(card) < view.trumps.indexOf(other) : !isTrump(other) && suitOf(card) === suitOf(other) && card > other);
  const plays = declarer === 0, isRuf = game.kind === 'ruf', isAgainst = !plays && partner !== 0, isOut = !unseen.some(isTrump);
  if (!trick) {
    const suit = isRuf ? hand.filter(card => !isTrump(card) && suitOf(card) === game.suit) : [], isSought = fell.some((card, at) => at % 4 === 0 && !isTrump(card) && suitOf(card) === game.suit);
    const seeks = isRuf && isAgainst && !isSought && suit.length > 0, runs = partner === 0 && !isSought && suit.length > 3, zehn = 8 * game.suit + ZEHN;
    return {
      'the player draws': isRuf && plays && !isOut && trumps,
      'the partner draws': partner === 0 && !isOut && !runs && trumps,
      seeks: seeks && suit,
      'seeks low': seeks && suit.includes(zehn) && { right: suit.filter(card => card !== zehn), among: suit },
      'leads a plain suit': isRuf && isAgainst && !seeks && plain,
      'runs away': runs && empty(suit),
      'draws in a Wenz': game.kind === 'wenz' && plays && !isOut && trumps,
      'leads a Sau against a Wenz': game.kind === 'wenz' && isAgainst && !trumps.length && plain.filter(card => rankOf(card) === SAU),
      'draws in a Solo': game.kind === 'solo' && plays && !isOut && trumps,
      'stops drawing': plays && isOut && plain,
    };
  }
  const side = sideOf(view), best = trick.cards[trick.best], isOurs = side(trick.best), after = [1, 2, 3].filter(place => trick.cards[place] === null);
  const isSure = after.every(place => side(place) === isOurs) || isTrump(best) && !unseen.some(card => beats(card, best));
  const over = open.filter(card => beats(card, best)), lies = trick.cards.reduce((sum, card) => sum + (card === null ? 0 : points(card)), 0);
  const unter = over.filter(card => isTrump(card) && rankOf(card) === UNTER);
  return {
    smears: isOurs && isSure && fat(open),
    'leaves the trick': isOurs && isSure && open.filter(card => !over.includes(card)),
    'gives little': isOurs === false && isSure && !over.length && empty(open),
    'takes as the last': isOurs === false && !after.length && lies >= 10 && over.length > 0 && (fat(over).length ? fat(over) : [over.reduce((low, card) => (beats(low, card) ? card : low))]),
    'trumps with an Unter': game.kind === 'solo' && plays && after.length > 0 && !isTrump(trick.cards[trick.led]) && { right: unter, among: [...unter, ...fat(over).filter(isTrump)] },
  };
}

/** The trumps of a hand in a Rufspiel or a Solo, the high ones among them, and the Sauen beside them. */
function strength(hand, suit = HERZ) {
  const isHigh = card => rankOf(card) === OBER || rankOf(card) === UNTER, count = is => hand.filter(is).length;
  return { trumps: count(card => isHigh(card) || suitOf(card) === suit), ober: count(card => rankOf(card) === OBER), unter: count(card => rankOf(card) === UNTER), saus: count(card => rankOf(card) === SAU && suitOf(card) !== suit) };
}

/** The suits whose Sau can be called, each with the plain cards that one has of it. */
const callable = hand => [0, 1, 3].map(suit => hand.filter(card => suitOf(card) === suit && ![OBER, UNTER].includes(rankOf(card)))).filter(cards => cards.length && !cards.some(card => rankOf(card) === SAU));

function speaking({ hand, holder }) {
  const { trumps, ober, unter, saus } = strength(hand), high = ober + unter, solo = Math.max(...[0, 1, 2, 3].map(suit => strength(hand, suit).trumps));
  if (holder !== null) return { 'passes after a player': solo < 6 && unter < 2 && [PASS], plays: solo > 6 && ober > 1 && [PLAY] };
  const isThin = trumps < 4 || !high || trumps === 4 && (!ober || high < 2);
  return {
    passes: isThin && unter < 2 && [PASS],
    plays: callable(hand).length > 0 && ober > 0 && (trumps > 5 && unter > 0 || trumps === 5 && high > 1 && saus > 0 || trumps === 4 && unter > 0 && saus > 1) && [PLAY],
  };
}

function naming({ hand }, open) {
  const suits = callable(hand), least = Math.min(...suits.map(cards => cards.length)), few = suits.filter(cards => cards.length === least), rich = few.filter(cards => cards.some(card => rankOf(card) === ZEHN));
  const moveOf = cards => NAME + (suitOf(cards[0]) === 3 ? 2 : suitOf(cards[0]));
  return { calls: { right: (rich.length ? rich : few).map(moveOf), among: open.filter(move => move < NAME + 3) } };
}

function doubling({ hand, game, declarer, partner, trumps }) {
  if (declarer === 0 || partner === 0) return {};
  // A trump is a sure trick if there are enough smaller ones to be thrown under all that are higher elsewhere.
  const own = trumps.filter(card => hand.includes(card)), above = card => trumps.slice(0, trumps.indexOf(card)).filter(other => !hand.includes(other)).length;
  const sure = own.filter((card, at) => above(card) < own.length - at).length, saus = hand.filter(card => rankOf(card) === SAU).length;
  const isStrong = game.kind === 'wenz' ? own.length > 1 && saus > 1 : sure > 2, isWeak = !sure && (game.kind !== 'wenz' || saus < 2);
  return { 'says Kontra': isStrong && [KONTRA], 'says no to Kontra': isWeak && [PASS] };
}
