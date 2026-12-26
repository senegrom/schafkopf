/** What is drawn of the deal: one pure function from what the session shows and what the page itself knows to the words and cards of the screen. */

import {
  again, atLeast, BACK, called, dealing, LAST_TRICK, LINE, NAMES, NO, plays, said, SIE, signed, tag, takes, THROWN, times, TOUT, wants, why, YOUR_GAME,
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
  const { phase, trick, last, promised } = view;
  if (held.why) return why(held.why, promised);
  if (last && (held.last || (stage === 'full' && !isLifted(choices, held)))) return takes(last.best);
  if (held.lifted !== null && isLifted(choices, held)) return again(held.lifted);
  if (anew && (stage === 'dealt' || stage === 'say')) return LINE.anew;
  if (!choices.length) return '';
  if (stage === 'say') return phase === 'name' ? LINE.name : LINE.speak;
  if (phase === 'tout') return LINE.tout;
  return stage !== 'play' || !choices.some(isCard) ? '' : trick ? LINE.follow : LINE.lead;
}

/** Whether a card is lifted that may go. @param {number[]} choices @param {Held} held */
const isLifted = (choices, { lifted }) => lifted !== null && choices.includes(lifted);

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

/** Somebody's last words. They stay while there is bidding, and go when you name your game or somebody has named his. Then it is only what is said about
 * that game: yours stands across the table already, and once a card lies there, a Kontra or a Re stands for as long as it is new.
 * @param {number} place @param {State} state */
function bubble(place, { stage, view, choices }) {
  const { phase, trick } = view;
  const isBidding = stage === 'thrown' || (stage === 'say' && !(phase === 'name' && choices.length));
  if (!isBidding && stage !== 'named') return '';
  const about = isBidding ? view.said : trick ? view.said.slice(-1) : place === 0 ? [] : view.said.slice(view.said.findIndex(({ word }) => word === 'game'));
  const last = about.findLast(entry => entry.place === place);
  return last ? said(last) : '';
}

/** The buttons: two over the whole foot where something is to be said, the harmless one left, or one to name the game; and at the side of your name the
 * one for the last trick, from the second trick on.
 * @param {State} state @param {Held} held @returns {Pick<Picture, 'left' | 'right' | 'wide'>} */
function foot({ stage, view, choices }, held) {
  const { phase, yes, won } = view;
  if (held.last) return { left: button('back', BACK), right: null, wide: false };
  if (stage === 'say' && phase === 'name' && choices.length) return { left: null, right: naming(choices, held), wide: true };
  if (stage === 'say' && choices.length && yes) return { left: button('pass', said({ word: 'weiter', class: 0 })), right: button('yes', said(yes), small(yes)), wide: true };
  if (choices.includes(KONTRA)) {
    const word = phase === 're' ? 're' : 'kontra';
    return { left: button('no', NO), right: button(word, said({ word, class: 0 })), wide: true };
  }
  if (phase === 'tout' && choices.length) return { left: button('no', NO), right: button('tout', TOUT), wide: true };
  const taken = won.reduce((sum, tricks) => sum + tricks, 0) - (stage === 'full' ? 1 : 0);
  return { left: taken > 0 && (stage === 'play' || stage === 'full') ? button('last', LAST_TRICK) : null, right: null, wide: false };
}

/** What "Ich spiele" binds you to, unless it is a Rufspiel or said in the words themselves.
 * @param {NonNullable<View['yes']>} yes */
const small = yes => (yes.least > 1 && !(yes.word === 'haette' && yes.least === yes.class) ? atLeast(yes.least) : '');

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
