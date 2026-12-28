/** What is drawn of a review: one pure function from what is known of a deal that is over (review.js) to its strip, its cards and its sentences. Nothing here
 * asks the engine or the KI. What is still to come has its place, so that nothing else moves as it comes. */
import { gameOf, tagOf, wordsOf } from './screen.js';
import {
  asTheKi, besideSign, bothHad, cardsDo, column, KI_ASKED, KI_FLAG, kiSays, kiSpoken, likes, loadKi, NAMES, noTip, openCards, OPENING, percent, percentSpoken, plays, reviewOf, stepSpoken,
  THROWN, times, tookIt, TRY_AGAIN, WITHOUT_KI, yourHand,
} from './words.de.js';

/** @typedef {import('./types.ts').Reviewed} Reviewed
 * @typedef {import('./types.ts').Judged} Judged
 * @typedef {import('./types.ts').NetworkStatus} NetworkStatus
 * @typedef {import('./types.ts').Past} Past
 * @typedef {import('./types.ts').Flag} Flag
 * @typedef {Past['says'][number]} Sentence */

// The engine's moves: 0 to 31 a card, and then "Ich spiele" and the games.
const PLAY = 33, NAME = 34;
const PLACES = [0, 1, 2, 3], UNTER = 3, OBER = 4, HERZ = 2;
/** The least share that is told, one in a hundred, and how many answers have room in one row. */
const LEAST = .01, LISTED = 4;

/** `asked` is the card that you ask about in place of the one you played.
 * @param {Reviewed} review @param {number | null} asked @param {NetworkStatus} network @returns {Past} */
export function pastOf({ kept, over, bill, steps, on, earlier, later }, asked, network) {
  const step = on === null ? null : steps[on], judged = steps.filter(({ counts, like }) => counts && like !== null && like !== 'weak');
  const whole = {
    title: reviewOf(kept.deal), played: over.game && over.declarer !== null ? plays(over.declarer, over.game) : THROWN, stake: over.stake > 1 ? times(over.stake) : '',
    count: asTheKi(kept.deal, judged.filter(({ like }) => like === 'same').length, judged.length), earlier, later, loads: steps.some(({ like }) => like === null) ? loads(network) : '',
  };
  // A column that is not known to count yet may still go, and with it all the others would move.
  if (!step) return { ...whole, columns: [], at: -1, spoken: '', trumps: [], had: '', took: '', others: [], hand: [], gap: 0, answers: [], says: [] };
  const shown = steps.filter(one => one.counts || one === step), at = shown.indexOf(step), flags = flagsOf(step), isTout = Boolean(over.game?.tout), isCard = step.kind === 'card';
  const { view, open, move, facts } = step, card = isCard && asked !== null && facts[asked] ? asked : move, [before, after] = wonIn(step) ?? [null, null], [had, took] = hadBy(step, bill, isTout);
  return {
    ...whole,
    columns: shown.map(one => ({ step: steps.indexOf(one), words: column(one), mark: one.asking ? 'asked' : one.like === 'weak' ? null : one.like, won: wonIn(one) })), at,
    spoken: stepSpoken({ ...step, move: wordsOf(move, step), before, after, nth: at + 1, steps: shown.length }),
    trumps: view.trumps, had, took, others: othersOf(step, over),
    hand: view.hand.map(one => ({ card: one, open: isCard && open.includes(one), closed: isCard && !open.includes(one), played: one === move, asked: isCard && one === card, flag: flags[one] ?? null })), gap: view.gap,
    answers: answersOf(step, flags), says: saidOf(step, card, network, isTout),
  };
}

/** What is on the button that brings the KI: it did not come, or nobody has wanted it yet, and then so much has to be loaded.
 * @param {NetworkStatus} network */
const loads = ({ state, size }) => (state === 'failed' ? TRY_AGAIN : state === 'off' && size ? loadKi(size) : '');

/** Whether your side would have won with open cards, from before your card on and from after it; null for a word, of which that is not known.
 * @param {Judged} step @returns {import('./types.ts').Column['won']} */
function wonIn({ kind, move, reached }) {
  if (kind !== 'card') return null;
  return reached ? [reached.some(({ paid }) => paid > 0), reached.some(({ card, paid }) => card === move && paid > 0)] : [null, null];
}

/** What both sides had just before your card, yours first, and what became of the trick. In a Tout tricks are counted.
 * @param {Judged} step @param {Reviewed['bill']} bill @param {boolean} isTout @returns {[string, string]} */
function hadBy({ view, points, after }, bill, isTout) {
  if (!after || !bill) return ['', ''];
  const isYours = bill.side.includes(0), sides = [isYours, !isYours].map(played => PLACES.filter(place => bill.side.some(one => one === place) === played)), counts = isTout ? view.won : points;
  return [bothHad(sides, sides.map(places => places.reduce((sum, place) => sum + counts[place], 0)), isTout), tookIt(after.best, isTout ? null : after.points)];
}

/** The other three. What they were in the deal is told at every step, for it is over, and all hands lie open.
 * @param {Judged} step @param {Reviewed['over']} over @returns {Past['others']} */
function othersOf({ view, hands, after }, over) {
  const trick = after ?? view.trick, nth = (/** @type {number} */ place) => (place - (trick?.led ?? 0) + 4) % 4;
  // Before the game is named the hands are sorted as for a Rufspiel.
  const isHigh = (/** @type {number} */ card) => (view.trumps.length ? view.trumps.includes(card) : [UNTER, OBER].includes(card & 7) || card >> 3 === HERZ);
  return /** @type {const} */ ([1, 2, 3]).map(place => {
    const lies = trick?.cards[place] ?? null, isThere = lies !== null, hand = hands[place].filter(card => card !== lies);
    return {
      place, name: NAMES[place], tag: tagOf(place, over), lies, led: isThere && trick?.led === place, takes: isThere && after?.best === place, later: isThere && after !== null && nth(place) > nth(0),
      hand, gap: hand.filter(isHigh).length,
    };
  });
}

/** What the KI thinks of each move, as at the table but always with its numbers. Where the engine has decided for it there are none.
 * @param {Judged} step @returns {Record<number, Flag>} */
function flagsOf({ advice }) {
  /** @type {Record<number, Flag>} */
  const flags = {};
  if (advice && advice.by !== 'ki') flags[advice.move] = { kind: 'tip', words: KI_FLAG, spoken: kiSpoken() };
  for (const { move, part } of sharesOf(advice)) {
    if (move === advice?.move) flags[move] = { kind: 'tip', words: percent(part), spoken: kiSpoken(part) };
    else if (part >= LEAST) flags[move] = { kind: 'share', words: percent(part), spoken: percentSpoken(part) };
  }
  return flags;
}
/** Its numbers, which are told only where it has decided itself. @param {Judged['advice']} advice */
const sharesOf = advice => (advice?.by === 'ki' ? advice.shares : []);

/** The answers that there were to a question, in the order of their buttons: both of two, and of many games yours, the KI's and those that it is most for.
 * @param {Judged} step @param {Record<number, Flag>} flags @returns {Past['answers']} */
function answersOf(step, flags) {
  const { kind, open, move, advice } = step;
  if (kind === 'card') return [];
  const liked = [move, advice?.move ?? move, ...sharesOf(advice).filter(({ part }) => part >= LEAST).map(share => share.move)], first = [...new Set(liked)].slice(0, LISTED);
  return open.filter(one => open.length <= 2 || first.includes(one)).map(one => {
    const game = kind === 'name' ? gameOf(one - NAME) : null, words = wordsOf(one, step);
    return { move: one, words, short: game ? besideSign(game) : words, suit: game?.suit ?? null, said: one === move, flag: flags[one] ?? null };
  });
}

/** What there is to be said: what the card does that you ask about, beside the KI's, or how your hand was; what the KI would have done; and what it came to with
 * open cards.
 * @param {Judged} step @param {number} card @param {NetworkStatus} network @param {boolean} isTout @returns {Sentence[]} */
function saidOf(step, card, network, isTout) {
  const { kind, view, move, facts, hand, like, advice, asking, counting, reached } = step, isCard = kind === 'card', other = advice && advice.move !== card ? advice.move : null;
  const known = (/** @type {string} */ words) => ({ about: '', words, known: true }), waits = (/** @type {string} */ words) => ({ about: '', words, known: false });
  const own = isCard ? cardsDo({ card, facts: facts[card] }, other === null ? null : { card: other, facts: facts[other] }, view.trick?.best ?? null) : hand ? [yourHand(hand.strength, hand.game)] : [];
  const says = own.map(words => { const end = words.indexOf(': ') + 1; return { about: words.slice(0, end), words: words.slice(end).trim(), known: true }; });
  if (like) says.push(known([kiSays(card !== move && like !== 'weak' ? 'other' : like, advice?.by ?? 'ki', wordsOf(advice?.move ?? move, step), isCard, hand?.strength.trumps), likedBy(step)].filter(Boolean).join(' ')));
  else if (network.state === 'loading') says.push(waits(noTip({ missing: 'loading', part: network.part })));
  else says.push(asking ? waits(KI_ASKED) : known(WITHOUT_KI));
  if (reached) says.push(known(opened(reached, card, other, { isTout, isPlayed: card === move })));
  else if (counting) says.push(waits(OPENING));
  return says;
}

/** Which game it would have been, where the KI would have played and you did not. @param {Judged} step */
function likedBy({ move, advice, game, hidesSau }) {
  return advice?.move === PLAY && move !== PLAY && game ? likes(gameOf(game.move - NAME), hidesSau) : '';
}

/** @param {NonNullable<Judged['reached']>} reached @param {number} card @param {number | null} other @param {{ isTout: boolean, isPlayed: boolean }} how */
function opened(reached, card, other, how) {
  const of = (/** @type {number | null} */ wanted) => reached.find(one => one.card === wanted) ?? null, own = of(card);
  const best = reached.reduce((best, one) => (one.paid > best.paid || one.paid === best.paid && one.points > best.points ? one : best));
  return openCards(own ?? best, of(other), best, how);
}
