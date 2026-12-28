/** What is drawn of the deal: one pure function from what the session shows, and what the page itself knows, to the words and cards on the screen. */

import { isCounted } from './measured.js';
import {
  again, atLeast, BACK, called, cardDoes, cardName, countedOut, dealing, doubles, givenAway, HELP_OFFER, LAST_TRICK, likes, LINE, MORE, NAMES, nearly, NO, NO_CALL, notEnough, noTip, only, PASSED,
  percent, percentSpoken, plays, REVIEW, said, SIE, signed, smeared, tag, takes, thin, THROWN, times, TIP, TIP_ASKED, tipFor, tipHeard, tipPercent, tipSpoken, usually, wants, wasted, why, YOUR_GAME, yourHand,
} from './words.de.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').Held} Held
 * @typedef {import('./types.ts').Game} Game
 * @typedef {import('./types.ts').Button} Button
 * @typedef {import('./types.ts').Ask} Ask
 * @typedef {import('./types.ts').Flag} Flag
 * @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').Advice} Advice
 * @typedef {import('./types.ts').Picture} Picture
 * What of the settings is about help.
 * @typedef {Pick<import('./types.ts').Settings, 'tips' | 'shares' | 'offered' | 'offeredIn'>} Help */

// The engine's moves: 0 to 31 a card, and then these.
const PASS = 32, PLAY = 33, NAME = 34, KONTRA = 57;
const ZEHN = 6, SAU = 7, AUGEN = [0, 0, 0, 2, 3, 4, 10, 11];
/** From this game on there is a Tout, ten numbers higher. The first of all is a Rufspiel. */
const WENZ = 3, ALSO_TOUT = 10, RUFSPIEL = 0;
const isCard = (/** @type {number} */ move) => move < PASS;
const augen = (/** @type {number} */ card) => AUGEN[card & 7];

/** In so many deals the page offers its help. */
export const OFFERS = 3;
/** @type {Help} */
const NO_HELP = { tips: 'aus', shares: false, offered: OFFERS, offeredIn: null };
/** The least share that is told, one in a hundred, and how many hundredths behind the first the second is still nearly as good. */
const LEAST = .01, NEAR = 10;

/** Without its settings there is no help, and none is offered.
 * @param {State} state @param {Held} held @param {Help} settings @returns {Picture} */
export function show(state, held, settings = NO_HELP) {
  const { stage, view, choices } = state, buttons = foot(state, held);
  return {
    bar: bar(state),
    stake: view.stake > 1 ? times(view.stake) : '',
    line: line(state, held),
    ...large(state),
    seats: NAMES.map((name, place) => ({ name, total: signed(state.totals[place]), tag: tagOf(place, view), ...onTable(place, state, held) })),
    outline: stage === 'play' && !held.last && choices.some(isCard),
    ...buttons,
    dot: held.waits,
    ...helpOf(state, held, settings, buttons),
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
export function tagOf(place, { game, dealer, declarer, partner, said }) {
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
  // There is no bill from which one could look back at a deal that was thrown in.
  if (stage === 'thrown') return { left: null, right: held.decided ? button('review', REVIEW) : null, wide: false };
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

// ---- Help.

/** What help adds: the button for a tip, or the offer of help where that would stand; and once the tip is there, its flag, and what is heard of it.
 * @param {State} state @param {Held} held @param {Help} settings @param {Pick<Picture, 'left' | 'wide'>} buttons
 * @returns {Pick<Picture, 'help' | 'ask' | 'flags' | 'tip'>} */
function helpOf(state, held, { tips, shares, offered, offeredIn }, { left, wide }) {
  // The deal in which it is offered for the last time has been counted already.
  const isOffered = left?.id === 'pass' && (offered < OFFERS || offeredIn === state.deal);
  if (tips === 'aus') return { help: false, ask: isOffered ? askFor('help', HELP_OFFER, 'corner') : null, flags: {}, tip: '' };
  // A tip for another position is none.
  const tip = held.tip?.at === state.at ? held.tip : null, ask = tipButton(state, held, tip, wide, tips === 'immer');
  if (tip?.state !== 'there' || !tip.advice) return { help: true, ask, flags: {}, tip: '' };
  const { move, by } = tip.advice, isNaming = state.view.phase === 'name', on = isNaming ? withoutTout(move) : move;
  /** How much the KI is for what stands on each card or button: a game and its Tout have one together. Where the engine has put another move in place of the
   * KI's own there are no numbers, or the tip would have less than the move that it is better than. @type {Map<number, number>} */
  const parts = new Map();
  for (const share of shares && by === 'ki' ? tip.advice.shares : []) {
    const at = isNaming ? withoutTout(share.move) : share.move;
    parts.set(at, (parts.get(at) ?? 0) + share.part);
  }
  /** @type {Record<number, Flag>} */
  const flags = { [on]: flagOf(on, parts.get(on) ?? null) };
  for (const [at, part] of parts) if (at !== on && part >= LEAST) flags[at] = { kind: 'share', words: percent(part), spoken: percentSpoken(part) };
  // The Tout is meant for its own game alone.
  if (on !== move && (held.picked === null || NAME + held.picked === on)) flags[move] = flagOf(move, null);
  return { help: true, ask, flags: held.last ? {} : flags, tip: tipHeard(wordsOf(move, state), parts.get(move) ?? null) };
}

/** "Tipp" as long as there is none, faint where it would bring nothing, and then "Genauer": above the foot where that has a question, and else in it. Until a
 * game is named it is there only when you are asked. With every question the tip `comes` by itself, mostly before anybody could read the button: so that says
 * "Genauer" at once, faint until there is something behind it.
 * @param {State} state @param {Held} held @param {Tip | null} tip @param {boolean} wide @param {boolean} comes @returns {Ask | null} */
function tipButton({ stage, view, choices }, held, tip, wide, comes) {
  if (!wide && !(view.game && ['named', 'play', 'full'].includes(stage))) return null;
  const place = !wide ? 'right' : view.phase === 'name' ? 'left' : 'corner';
  if (held.last) return askFor('tip', TIP, place, true);
  if (tip?.state === 'there') return askFor('more', MORE, place);
  if (tip?.state === 'asked') return askFor('tip', TIP_ASKED, place);
  if (tip && tip.missing === null && comes) return askFor('more', MORE, place, true);
  // One that came too late may be asked for again.
  const isOpen = tip ? tip.missing === null || tip.missing === 'late' || tip.missing === 'dropped' : choices.length > 0;
  return askFor('tip', TIP, place, !isOpen);
}

/** @param {Ask['id']} id @param {string} words @param {Ask['place']} place @returns {Ask} */
const askFor = (id, words, place, faint = false) => ({ id, words, small: '', faint, place });

/** The flag of the tip. A card has no room for the word beside the number. @param {number} move @param {number | null} part @returns {Flag} */
const flagOf = (move, part) => ({ kind: 'tip', words: part === null ? TIP : isCard(move) ? percent(part) : tipPercent(part), spoken: tipSpoken(part) });

/** The move that names the same game without the Tout. @param {number} move that names one */
const withoutTout = move => (move >= NAME + WENZ + ALSO_TOUT ? move - ALSO_TOUT : move);

/** A move in the words of its card or button.
 * @param {number} move @param {Pick<State, 'view'>} state */
export function wordsOf(move, { view: { phase, yes } }) {
  if (isCard(move)) return cardName(move);
  switch (move) {
    case PASS: return phase === 'say' ? said({ word: 'weiter' }) : NO;
    case PLAY: return said(yes ?? { word: 'spiele' });
    case KONTRA: return said({ word: phase === 're' ? 're' : 'kontra' });
    default: return phase === 'tout' ? said({ word: 'tout' }) : called(gameOf(move - NAME));
  }
}

/** What stands behind the tip that is there: what the card does, or what the word brings; why it is not what the KI alone would do, or what else would nearly
 * do; and your hand, where something is said, with a "Weiter" as in a Rufspiel. With the card or the hand stands what is usual, where the tip is something
 * else. The shares of the auction stand on its buttons alone, and where the engine has decided there are none.
 * @param {State} state @param {Tip | null} tip @returns {import('./types.ts').More | null} */
export function moreOf(state, tip) {
  if (!tip?.advice) return null;
  const { advice, game, hidesSau, facts, hand } = tip, { move, shares, by } = advice, { view } = state, isPass = !view.game && move === PASS;
  const named = view.game ?? (isPass ? gameOf(RUFSPIEL) : gameIn(game ?? advice)), usual = usualOf(state, tip), words = (/** @type {number} */ other) => wordsOf(other, state);
  const together = (/** @type {string[]} */ ...sentences) => sentences.filter(Boolean).join(' ');
  return {
    title: tipFor(words(move)),
    says: [
      facts ? together(...cardDoes(facts, move, view.trick?.best ?? null), usual) : isPass ? view.yes && view.yes.least > 1 && !usual ? notEnough(view.yes.least) : '' : brings(move, view, game, hidesSau),
      by === 'ki' ? second(state, tip) : reasonOf(state, tip),
      hand && named ? together(yourHand(hand, named), usual) : '',
    ].filter(Boolean),
    rows: view.game && by === 'ki' ? shares.filter(({ part }) => part >= LEAST).map(share => ({ ...share, card: isCard(share.move) ? share.move : null, words: words(share.move), isTip: share.move === move })) : [],
  };
}

/** What the KI would nearly as soon do, if that could be the tip as well. @param {State} state @param {Tip} tip */
function second(state, { advice, second }) {
  const [first, other] = advice?.shares ?? [], hundredths = (/** @type {number} */ part) => Math.round(part * 100);
  return other && other.move === second && hundredths(first.part) - hundredths(other.part) <= NEAR ? nearly(wordsOf(second, state)) : '';
}

/** Why it is not what the KI alone would do. For most cards that is counted out. But nothing has to be counted if you are the last to play, know whose trick it
 * is, and leave it there: then a Sau or a Zehn goes to your own side, and none to the other. Nor if the KI would throw away the higher of two trumps that are
 * worth as much.
 * @param {State} state @param {Tip} tip */
function reasonOf(state, { advice, facts, hand }) {
  const { move = 0, alone = 0, by } = advice ?? {}, { view } = state, { trick, trumps } = view, other = wordsOf(alone, state);
  if (by === 'thin') return thin(hand?.trumps ?? 0);
  if (by === 'passed') return PASSED;
  const isLast = trick?.cards.filter(lying => lying !== null).length === 3, isRich = (/** @type {number} */ card) => (card & 7) >= ZEHN, isLeft = trick !== null && !isAbove(move, view) && !isAbove(alone, view);
  if (isLeft && isLast && isRich(move) !== isRich(alone) && facts?.ours === isRich(move)) return (isRich(move) ? smeared : givenAway)(other);
  if (isLeft && augen(move) === augen(alone) && trumps.indexOf(move) > trumps.indexOf(alone) && trumps.includes(alone)) return wasted(alone);
  return countedOut(wordsOf(move, state), other);
}

/** The game that this advice names, or null if it names none. @param {Advice} advice */
const gameIn = ({ move }) => (move >= NAME && move < KONTRA ? gameOf(move - NAME) : null);

/** What comes of a word: which game it would be, or what is doubled. A no brings nothing.
 * @param {number} move @param {View} view @param {Advice | null} after which game, as you are asked whether you play @param {boolean} hidesSau */
function brings(move, { phase, game, hand }, after, hidesSau) {
  const liked = move === PLAY && after ? gameIn(after) : null;
  if (liked) return likes(liked, hidesSau);
  if (move === KONTRA && phase === 'kontra') return doubles('kontra', { tout: Boolean(game?.tout) });
  // The called Sau is a secret only while you hold it.
  if (move === KONTRA) return doubles('re', { suit: game?.kind === 'ruf' && game.suit !== null && hand.includes(game.suit * 8 + SAU) ? game.suit : null });
  return phase === 'tout' && move >= NAME ? doubles('tout') : '';
}

/** What is usual, if the tip breaks a custom; from the fifth trick on nothing is, for then one counts. Whoever takes a trick from his own side and makes it no
 * safer breaks one also where somebody may still take it from both, unless he adds something to it or has no other card.
 * @param {State} state @param {Tip} tip */
function usualOf({ view, choices }, { facts, breaks }) {
  if (isCounted(view)) return '';
  const isForNothing = facts?.about === 'robs' && !facts.does.some(({ what }) => what === 'smears') && choices.some(move => isCard(move) && !isAbove(move, view));
  return breaks.map(usually).find(Boolean) ?? (isForNothing ? usually('leaves the trick') : '');
}

/** Whether this card takes the trick on the table. @param {number} card @param {View} view */
function isAbove(card, { trick, trumps }) {
  const best = trick?.cards[trick.best] ?? null, isTrump = (/** @type {number} */ one) => trumps.includes(one);
  if (best === null) return false;
  return isTrump(card) ? !isTrump(best) || trumps.indexOf(card) < trumps.indexOf(best) : !isTrump(best) && card >> 3 === best >> 3 && card > best;
}


