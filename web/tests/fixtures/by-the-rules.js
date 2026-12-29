/** What types.ts promises of a card, and of a hand, read off the rules one after another (R and X are the numbers of RULES.md): from the cards of one player
 * and from what everybody has heard and seen, in cards by their names. It has no line in common with the engine, which facts.test.js holds to it. */

const SUITS = ['E', 'G', 'H', 'S'], RANKS = ['7', '8', '9', 'U', 'O', 'K', '10', 'A'];
const AUGEN = { A: 11, 10: 10, K: 4, O: 3, U: 2, 9: 0, 8: 0, 7: 0 }; // R2
const DECK = SUITS.flatMap(suit => RANKS.map(rank => suit + rank));
export const nameOf = card => DECK[card];
const suitOf = card => card[0], rankOf = card => card.slice(1);

/** The trumps of a game and the ranks of its plain suits, both from the top (R6 to R9, X2, X3). */
function order({ kind, suit }) {
  const [obers, unters] = ['O', 'U'].map(rank => SUITS.map(one => one + rank)), low = ['A', '10', 'K', '9', '8', '7'], withOber = ['A', '10', 'K', 'O', '9', '8', '7'];
  const own = ranks => ranks.map(rank => SUITS[suit] + rank);
  switch (kind) {
    case 'ruf': return { trumps: [...obers, ...unters, 'HA', 'H10', 'HK', 'H9', 'H8', 'H7'], ranks: low };
    case 'solo': return { trumps: [...obers, ...unters, ...own(low)], ranks: low };
    case 'wenz': return { trumps: unters, ranks: withOber };
    case 'farbwenz': return { trumps: [...unters, ...own(withOber)], ranks: withOber };
    case 'geier': return { trumps: obers, ranks: ['A', '10', 'K', 'U', '9', '8', '7'] };
    default: throw new Error(`nobody names ${kind}`);
  }
}

/** The games by their numbers in types.ts. */
export function gameOf(n) {
  const plain = n < 13 ? n : n - 10, kinds = [...[0, 1, 3].map(suit => ['ruf', suit]), ['wenz', null], ['geier', null], ...[0, 1, 2, 3].map(suit => ['farbwenz', suit]), ...[0, 1, 2, 3].map(suit => ['solo', suit])];
  const [kind, suit] = kinds[plain];
  return { kind, suit, tout: n >= 13 };
}

/** A hand in one game. */
export function handIn(game, hand) {
  const { trumps } = order(game), own = hand.filter(card => trumps.includes(card)), beside = hand.filter(card => !trumps.includes(card)), plain = SUITS.filter(suit => !trumps.includes(`${suit}A`));
  const count = (cards, rank) => cards.filter(card => rankOf(card) === rank).length;
  return { trumps: own.length, ober: count(own, 'O'), unter: count(own, 'U'), saus: count(beside, 'A'), free: plain.filter(suit => !beside.some(card => suitOf(card) === suit)).map(suit => SUITS.indexOf(suit)) };
}

/** Whether it is the same which of these two cards of one player goes: they are of one kind and worth as much, and each card that `others` still have, or have laid to this
 * trick, is above both of them or below both. */
export function isSame(game, others, one, other) {
  const { trumps, ranks } = order(game), kind = card => (trumps.includes(card) ? 'trump' : suitOf(card)), depth = card => (trumps.includes(card) ? trumps.indexOf(card) : ranks.indexOf(rankOf(card)));
  return kind(one) === kind(other) && AUGEN[rankOf(one)] === AUGEN[rankOf(other)] && others.every(card => kind(card) !== kind(one) || depth(card) < depth(one) === depth(card) < depth(other));
}

/** What an open card does for the player at place 0, whose turn it is. `tricks` are all so far, with who led and the cards by place, null where none lies yet;
 * the last one is on the table. `kontra` and `re` are the places that said them, or null. */
export function read({ game, declarer, kontra, re, hand, open, tricks }, card) {
  if (!open.includes(card)) return null;
  const { trumps, ranks } = order(game), table = tricks.at(-1), lying = table.cards.filter(Boolean), lies = tricks.flatMap(trick => trick.cards).filter(Boolean);
  /** An Ober or Unter that is trump belongs to no suit (R10). */
  const kind = one => (trumps.includes(one) ? 'trump' : suitOf(one));
  const isOut = one => !lies.includes(one) && !hand.includes(one);
  /** Whether a card takes the trick from another, if this kind was led (R31). */
  const beats = (one, other, led) => {
    if (kind(one) === 'trump') return kind(other) !== 'trump' || trumps.indexOf(one) < trumps.indexOf(other);
    if (kind(one) !== led || kind(other) === 'trump') return false;
    return kind(other) !== led || ranks.indexOf(rankOf(one)) < ranks.indexOf(rankOf(other));
  };

  // What everybody has seen. Whoever does not follow has nothing to follow with (R29).
  const begun = tricks.filter(trick => trick.cards[trick.led]), ledTo = trick => kind(trick.cards[trick.led]);
  const played = place => tricks.map(trick => trick.cards[place]).filter(Boolean);
  const hasNone = (place, what) => begun.some(trick => ledTo(trick) === what && trick.cards[place] && kind(trick.cards[place]) !== what);

  // Who can have the called Sau. She lies on the table; or she is in his own hand; or somebody said Re who does not play (R40). It is neither the one who
  // called her (R11) nor whoever said Kontra (R39), nor anybody who did not bring her as her suit was led for the first time (R35): from whoever led it she
  // may have run away (R34).
  const sau = game.kind === 'ruf' ? `${SUITS[game.suit]}A` : null, called = sau && suitOf(sau), searches = begun.filter(trick => ledTo(trick) === called);
  const canHave = place => {
    if (lies.includes(sau)) return played(place).includes(sau);
    if (hand.includes(sau)) return place === 0;
    if (place === 0 || place === declarer || place === kontra) return false;
    if (re !== null && re !== declarer) return place === re;
    return !searches.length || searches[0].led === place || searches[0].cards[place] === null;
  };
  const holders = sau ? [0, 1, 2, 3].filter(canHave) : [], partner = holders.length === 1 ? holders[0] : null;
  /** Whose side somebody is on; null if one cannot know it (R38). */
  const side = place => {
    const team = sau ? [declarer, partner] : [declarer];
    if (!sau || partner !== null) return team.includes(place) === team.includes(0) ? 'ours' : 'theirs';
    return place === declarer ? 'theirs' : null;
  };

  /** Whether somebody can have a card and could play it to a trick led with this kind, by what one knows for certain; `whose` if he is thought to be on that side.
   * Where one does not know it that says whether he has the called Sau: then she has to come as somebody else leads her suit (R35), and else he has not got her. */
  const couldPlay = (place, one, led, whose) => {
    if (!isOut(one) || hasNone(place, kind(one)) || one === sau && !canHave(place)) return false;
    if (led === called && whose && side(place) === null) return (one === sau) === (whose === (declarer === 0 ? 'ours' : 'theirs'));
    if (led !== called || kind(one) === called) return true;
    // Nobody trumps a suit of which he has a card (R29): the Sau, if one knows who has her, or the one with which he could call her (R11).
    return !(place === partner && isOut(sau)) && !(place === declarer && !played(place).some(before => kind(before) === called));
  };
  /** Who may be on this side, or on either, and could still play a higher card, and which. */
  const above = (best, led, whose = null) => [1, 2, 3].filter(place => table.cards[place] === null && (!whose || [whose, null].includes(side(place))))
    .map(place => ({ place, cards: DECK.filter(one => beats(one, best, led) && couldPlay(place, one, led, whose)) })).filter(({ cards }) => cards.length);
  const places = found => found.map(({ place }) => place);

  const leads = lying.length === 0, led = leads ? null : ledTo(table), best = leads ? null : lying.reduce((top, one) => (beats(one, top, led) ? one : top));
  const has = leads ? null : side(table.cards.indexOf(best)), ours = has && has === 'ours';
  const says = (about, who = [], count = 0, over = null) => ({ about, who, count, over, ours });
  const isSearch = leads && kind(card) === called && !searches.length && !hand.includes(sau);
  const suitFromTheTop = ranks.map(rank => suitOf(card) + rank).filter(one => kind(one) !== 'trump');
  /** The highest of its suit above it that an enemy can have. */
  const higher = () => suitFromTheTop.find(one => above(card, kind(card), 'theirs').some(({ cards }) => cards.includes(one)));
  const ledCard = () => {
    // Nobody else has any of a suit of which the rest is in one's own hand.
    const danger = above(card, kind(card), 'theirs'), isLast = !suitFromTheTop.some(isOut), shown = danger.filter(({ place, cards }) => (isLast || hasNone(place, kind(card))) && cards.some(one => kind(one) === 'trump'));
    if (isSearch) return says('comes');
    if (!danger.length) return says('safe');
    if (kind(card) === 'trump') return says('higher', [], trumps.slice(0, trumps.indexOf(card)).filter(isOut).length);
    if (shown.length) return says('ruffed', places(shown));
    if (higher() && augen(card) >= 4) return says('under', [], 0, DECK.indexOf(higher()));
    return says(suitFromTheTop.find(one => !lies.includes(one)) === card ? 'top' : null);
  };
  const added = one => {
    const before = above(best, led, 'theirs'), after = above(one, led, 'theirs');
    if (!beats(one, best, led)) {
      if (has !== 'ours') return says('misses', places(above(best, led, has ? 'ours' : null)));
      return before.length ? says('oursOpen', places(before)) : says('ours');
    }
    if (has === 'ours' && JSON.stringify(before) === JSON.stringify(after)) return says('robs', places(after));
    return after.length ? says('open', places(after)) : says('takes');
  };
  const augen = one => AUGEN[rankOf(one)], stands = leads ? ledCard() : added(card);

  const points = augen(card), suit = SUITS.indexOf(suitOf(card)), does = [];
  const add = (is, what, more) => { if (is && does.length < 2) does.push({ what, suit: null, points: 0, ...more }); };
  // In the seventh trick it is of no use any more: the last card goes by itself.
  const isLastOfSuit = kind(card) !== 'trump' && hand.filter(one => kind(one) === kind(card)).length === 1 && tricks.length < 7;
  if (leads) {
    const isAgainst = isSearch && declarer !== 0;
    add(isAgainst, 'seeks', { suit });
    add(kind(card) === 'trump' && trumps.some(isOut), 'draws');
    add(kind(card) === called && hand.includes(sau) && card !== sau, 'runs', { suit });
    add(isAgainst && points >= 4, 'gives', { points });
    add(isLastOfSuit, 'frees', { suit });
    add(kind(card) !== 'trump' && !begun.some(trick => ledTo(trick) === kind(card)), 'fresh', { suit });
  } else {
    const goesOver = beats(card, best, led), surely = open.filter(one => added(one).about === 'takes'), isLost = has === 'theirs' && !above(best, led, 'ours').length;
    add(has === 'ours' && points >= 4 && (!goesOver || stands.about === 'robs'), 'smears', { points });
    add(isLost && points >= 4 && !goesOver, 'gives', { points });
    add(has !== 'ours' && !isLost && points >= 4 && !goesOver, 'adds', { points });
    add(surely.includes(card) && surely.length > 1 && surely.every(one => one === card || beats(one, card, led)), 'lowest');
    // Of what is worth as little a plain card goes before a trump, and the lower one before the higher one. On a trick of one's own that is safe no Augen are lost.
    const isCheaper = one => augen(one) === points && (kind(one) === kind(card) ? beats(card, one, kind(card)) : kind(card) === 'trump');
    add(!goesOver && stands.about !== 'ours' && open.every(one => augen(one) >= points) && open.some(one => augen(one) > points) && !open.some(isCheaper), 'least');
    add(isLastOfSuit && kind(card) !== led, 'frees', { suit });
  }
  // Where there is nothing else to say of a card that is led, it is at least said that a higher one is out.
  const all = leads && stands.about === null && !does.length && higher() ? says('under', [], 0, DECK.indexOf(higher())) : stands;
  return { ...all, there: [...lying, card].reduce((sum, one) => sum + augen(one), 0), does };
}
