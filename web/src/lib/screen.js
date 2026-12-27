/** What is drawn of the deal: one pure function from what the session shows, and what the page itself knows, to the words and cards on the screen. */

import {
  again, atLeast, BACK, called, dealing, LAST_TRICK, LINE, NAMES, NO, NO_CALL, noTip, only, plays, said, SIE, signed, tag, takes, THROWN, times, wants, why, YOUR_GAME,
} from './words.de.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').Held} Held
 * @typedef {import('./types.ts').Game} Game
 * @typedef {import('./types.ts').Button} Button
 * @typedef {import('./types.ts').Picture} Picture */

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
const SAU = 7;
/** From this game on there is a Tout, ten numbers higher. */
const WENZ = 3, ALSO_TOUT = 10;
const isCard = (/** @type {number} */ move) => move < PASS;

/** @param {State} state @param {Held} held @returns {Picture} */
export function show(state, held) {
  const { stage, view, choices } = state;
  return {
    bar: bar(state),
    stake: view.stake > 1 ? times(view.stake) : '',
    line: line(state, held),
    ...large(state),
    seats: NAMES.map((name, place) => ({ name, total: signed(state.totals[place]), tag: tagOf(place, view), ...onTable(place, state, held) })),
    outline: stage === 'play' && !held.last && choices.some(isCard),
    ...foot(state, held),
    dot: held.waits,
    // No help is drawn yet.
    help: false, ask: null, flags: {},
  };
}

/** The move that a button of the foot makes, or null if it makes none.
 * @param {string} id @param {State} state @param {Held} held */
export function moveOf(id, { choices }, held) {
  switch (id) {
    case 'pass':
    case 'no': return PASS;
    case 'yes': return PLAY;
    case 'kontra':
    case 're': return KONTRA;
    case 'tout': return choices.find(move => move >= NAME) ?? null;
    case 'name': return picked(choices, held);
    default: return null;
  }
}

/** What is held once game n is picked. A Tout that you have switched on goes along from one game to the next. One that came by itself, with a game that
 * only goes as a Tout because more was promised, goes again with that game.
 * @param {number} n @param {State} state @param {Held} held @returns {Pick<Held, 'picked' | 'tout'>} */
export function pick(n, { choices }, held) {
  const isOnlyTout = (/** @type {number | null} */ game) => game !== null && !choices.includes(NAME + game);
  return { picked: n, tout: n >= WENZ && (isOnlyTout(n) || (held.tout && !isOnlyTout(held.picked))) };
}

/** Game n, as the engine counts them.
 * @param {number} n @returns {Game} */
export function gameOf(n) {
  const tout = n >= WENZ + ALSO_TOUT, plain = tout ? n - ALSO_TOUT : n;
  if (plain < WENZ) return { kind: 'ruf', suit: [0, 1, 3][plain], tout };
  return plain === WENZ ? { kind: 'wenz', suit: null, tout } : { kind: 'solo', suit: plain - 9, tout };
}

/** @param {State} state */
function bar({ stage, view, deal }) {
  const { dealer, holder, promised, game, declarer } = view;
  if (game && declarer !== null && stage !== 'dealt') return plays(declarer, game);
  return holder === null ? dealing(deal, dealer) : wants(holder, promised);
}

/** @param {State} state @param {Held} held */
function line({ stage, view, choices, anew }, held) {
  const { phase, repeats, trick, last, promised, said } = view, cards = choices.filter(isCard);
  if (held.why) return 'missing' in held.why ? noTip(held.why) : why(held.why, promised);
  if (last && (held.last || (stage === 'full' && !hasLifted(cards, held)))) return takes(last.best);
  if (held.lifted !== null && hasLifted(cards, held)) return again(held.lifted);
  if (anew && (stage === 'dealt' || stage === 'say')) return LINE.anew;
  if (!choices.length) return '';
  if (stage === 'say') return phase === 'name' ? LINE.name : said.some(({ place }) => place === 0) ? LINE.higher : LINE.speak;
  if (phase === 'tout') return LINE.tout;
  if (choices.includes(KONTRA)) return phase === 're' ? (repeats ? LINE.stillRe : LINE.re) : repeats ? LINE.stillKontra : LINE.kontra;
  if (stage !== 'play') return '';
  if (cards.length > 1) return trick ? LINE.follow : LINE.lead;
  return isSought(view, cards[0]) ? why({ reason: 'sought', suit: cards[0] >> 3 }, promised) : only(trick ? 'follow' : 'lead', cards[0]);
}

/** Whether you have lifted a card that may go. The only one that may is lifted by the game.
 * @param {number[]} cards @param {Held} held */
const hasLifted = (cards, { lifted }) => cards.length > 1 && lifted !== null && cards.includes(lifted);

/** Whether this is the called Sau, and somebody has led her suit.
 * @param {View} view @param {number} card */
function isSought({ game, trick, trumps }, card) {
  const led = trick?.cards[trick.led] ?? null;
  return game?.kind === 'ruf' && card === (game.suit ?? 0) * 8 + SAU && led !== null && led >> 3 === game.suit && !trumps.includes(led);
}

/** The words across the table: the game while nobody has played a card, with the Sau that is called or the sign of the Solo.
 * @param {State} state */
function large({ stage, view }) {
  const { game, declarer, trick } = view, nothing = { large: '', largeCard: null, largeSign: null };
  if (stage === 'thrown') return { ...nothing, large: THROWN };
  if (stage === 'sie' && declarer !== null) return { ...nothing, large: SIE(declarer) };
  if (stage !== 'named' || trick || !game) return nothing;
  const { kind, suit } = game;
  return { large: called(game), largeCard: kind === 'ruf' && suit !== null ? suit * 8 + SAU : null, largeSign: kind === 'solo' ? suit : null };
}

/** The last thing somebody is. Who has the called Sau stands in the view only once it may be known.
 * @param {number} place @param {View} view */
function tagOf(place, { game, dealer, declarer, partner, said }) {
  if (!game || game.kind === 'sie') return place === dealer ? tag(place, 'deals') : '';
  const doubled = said.findLast(entry => entry.place === place && (entry.word === 'kontra' || entry.word === 're'));
  if (doubled) return tag(place, doubled.word === 'kontra' ? 'kontra' : 're');
  return place === declarer ? tag(place, 'plays') : place === partner ? tag(place, 'partner') : '';
}

/** What lies and is said at a place. A full trick still lies there, so nobody has it yet.
 * @param {number} place @param {State} state @param {Held} held */
function onTable(place, state, held) {
  const { stage, view } = state;
  const trick = held.last || stage === 'full' ? view.last : stage === 'play' || stage === 'named' ? view.trick : null;
  const card = trick?.cards[place] ?? null, isThere = card !== null;
  return {
    won: view.won[place] - (stage === 'full' && view.last?.best === place ? 1 : 0),
    next: view.turn === place && stage !== 'full' && !held.last,
    words: held.last ? '' : bubble(place, state),
    card, led: isThere && trick?.led === place, takes: isThere && trick?.best === place,
  };
}

/** Somebody's last words, for as long as they stand there.
 * @param {number} place @param {State} state */
function bubble(place, state) {
  const last = standing(state, place).findLast(entry => entry.place === place);
  return last ? said(last) : '';
}

/** All words stay while there is bidding, and go when you name your game or somebody has named his. From then on they are about that game: yours stands
 * across the table already, and once a card lies there, a Kontra or a Re stands only while it is new.
 * @param {State} state @param {number} place */
function standing({ stage, view, choices }, place) {
  const { phase, trick, said } = view;
  if (stage === 'thrown' || (stage === 'say' && !(phase === 'name' && choices.length))) return said;
  if (stage !== 'named') return [];
  if (trick) return said.slice(-1);
  return place === 0 ? [] : said.slice(said.findIndex(({ word }) => word === 'game'));
}

/** The buttons: over the whole foot where something is to be said, the harmless one left; else at the side of your name.
 * @param {State} state @param {Held} held @returns {Pick<Picture, 'left' | 'right' | 'wide'>} */
function foot({ stage, view, choices }, held) {
  const { phase, yes, won } = view;
  if (held.last) return { left: button('back', BACK), right: null, wide: false };
  if (stage === 'say' && choices.length) {
    if (phase === 'name') return { left: null, right: naming(choices, held), wide: true };
    if (yes) return { left: button('pass', said({ word: 'weiter' })), right: button('yes', said(yes), small(yes)), wide: true };
  }
  if (choices.length && (phase === 'tout' || choices.includes(KONTRA))) {
    const word = phase === 'tout' || phase === 're' ? phase : 'kontra';
    return { left: button('no', NO), right: button(word, said({ word })), wide: true };
  }
  // From the second trick on, and not yet while the first one lies there.
  const taken = won.reduce((sum, tricks) => sum + tricks, 0) - (stage === 'full' ? 1 : 0);
  return { left: taken > 0 && (stage === 'play' || stage === 'full') ? button('last', LAST_TRICK) : null, right: null, wide: false };
}

/** What "Ich spiele" binds you to, unless it is a Rufspiel or said in the words themselves. "Mindestens" is only for what somebody has said before: where
 * your own hand is the reason it says so, or it would sound as if one of the others played.
 * @param {NonNullable<View['yes']>} yes */
const small = yes => {
  if (yes.least <= 1 || yes.word === 'haette' && yes.least === yes.class) return '';
  return yes.word === 'spiele' ? NO_CALL : atLeast(yes.least);
};

/** @param {number[]} choices @param {Held} held */
function naming(choices, held) {
  const move = picked(choices, held);
  return move === null ? button('name', YOUR_GAME, '', true) : button('name', called(gameOf(move - NAME)));
}

/** The move that names the picked game: as a Tout if that is switched on, or if a Tout was promised.
 * @param {number[]} choices @param {Held} held */
function picked(choices, { picked: game, tout }) {
  if (game === null) return null;
  const plain = NAME + game, asTout = game >= WENZ ? plain + ALSO_TOUT : plain;
  return [tout ? asTout : plain, asTout].find(move => choices.includes(move)) ?? null;
}

/** @param {string} id @param {string} words @returns {Button} */
const button = (id, words, small = '', faint = false) => ({ id, words, small, faint });
