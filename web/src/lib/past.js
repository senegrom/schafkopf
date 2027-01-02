/** What is drawn of a review: one pure function from what is known of a deal that is over (review.js) to its strip, its cards and its sentences. Nothing here
 * asks the engine or the KI. What is still to come has its place, so that nothing else moves as it comes. */
import { areAlike } from './alike.js';
import { isUnjudged, isWeighed } from './cost.js';
import { isReal } from './deals.js';
import { places } from './hand.js';
import { gameOf, questionOf, tagOf, wordsOf } from './screen.js';
import {
  asTheKi, AVERAGE, AVERAGE_ROOM, because, besideSign, bothHad, CANCEL, cardsDo, column, endedWith, gaveAway, KI_ASKED, KI_FLAG, kiLoads, kiSays, kiSpoken, likes, loadKi, NAMES, NAMES_THERE, onAverage, openCards, OPENING, openTout, percent, percentSpoken, plays, reviewOf,
  stepSpoken, THROWN, times, tookIt, TRY_AGAIN, WITHOUT_KI, yourHand,
} from './words.de.js';

/** @typedef {import('./types.ts').Reviewed} Reviewed
 * @typedef {import('./types.ts').Judged} Judged
 * @typedef {import('./types.ts').NetworkStatus} NetworkStatus
 * @typedef {import('./types.ts').Past} Past
 * @typedef {import('./types.ts').Flag} Flag
 * @typedef {Past['says'][number]} Sentence */

// The engine's moves: 0 to 31 a card, and then "Ich spiele", the games, and from 47 on each of them as a Tout.
const PLAY = 33, NAME = 34, TOUT = 47;
const PLACES = [0, 1, 2, 3], UNTER = 3, OBER = 4, HERZ = 2;
/** The least share that is told, one in a hundred, and how many answers have room in one row. */
const LEAST = .01, LISTED = 4;
/** Where the KI is a measure for what you did. Anywhere else it has no mark. */
const MARKS = ['same', 'other', 'far'];

/** `asked` is the card that you ask about in place of the one you played.
 * @param {Reviewed} review @param {number | null} asked @param {NetworkStatus} network @returns {Past} */
export function pastOf({ kept, isOpen, over, bill, steps, on, earlier, later }, asked, network) {
  const four = isReal(kept) ? NAMES_THERE : NAMES, step = on === null ? null : steps[on], isTout = Boolean(over.game?.tout), ended = endOf(bill, isTout);
  const whole = {
    title: reviewOf(kept.deal), played: over.game && over.declarer !== null ? plays(over.declarer, over.game, four) : THROWN, stake: over.stake > 1 ? times(over.stake) : '',
    count: countOf(kept.deal, ended, steps), ended: asTheKi(kept.deal, ended), earlier, later,
  };
  // A column that is not known to count yet may still go, and with it all the others would move.
  if (!step) return { ...whole, columns: [], at: -1, spoken: '', trumps: [], had: '', took: '', others: [], hand: [], gap: 0, answers: [], says: [] };
  const shown = steps.filter(one => one.counts || one === step), at = shown.indexOf(step), flags = flagsOf(step), isCard = step.kind === 'card', question = isCard ? '' : questionOf(step.view);
  const { view, open, move, facts, lies, like, trick } = step, card = isCard && asked !== null && facts[asked] ? asked : move, [before, after] = wonIn(step) ?? [null, null], [had, took] = hadBy(step, bill, isTout, four);
  // Your own lead lies on the table already as you are asked once more for Kontra or Re, and keeps its place here.
  const { slots, gap } = places(view.hand, view.gap, view.trumps, lies);
  return {
    ...whole,
    columns: shown.map(one => ({ step: steps.indexOf(one), words: column({ ...one, repeats: one.view.repeats }), mark: isUnjudged(one) ? 'asked' : one.like !== null && MARKS.includes(one.like) ? /** @type {'same'} */ (one.like) : null, less: costOf(one), won: isOpen ? wonIn(one) : null })), at,
    spoken: stepSpoken({ question, trick, like: isUnjudged(step) ? null : like, cost: costOf(step), move: wordsOf(move, step), before, after, nth: at + 1, steps: shown.length }),
    trumps: view.trumps, had: had || question, took, others: othersOf(step, over, four),
    hand: slots.map(one => ({ card: one, open: isCard && open.includes(one), closed: isCard && !open.includes(one), played: one === move, lies: one === lies, asked: isCard && one === card, flag: flags[one] ?? null })), gap,
    answers: answersOf(step, flags), says: saidOf(step, card, network, isTout, steps, four),
  };
}

/** The line under what was played. What your cards have cost in all is told at once, when every one of them is judged from the second trick on, and nothing in its place before that. Where it cannot be known,
 * without such a card, without the KI or with a card that could not be counted, it says how often you did as the KI. So it does where they have cost nothing, but a word or your first card was another than the
 * KI's: what that has cost nobody knows, and it may have been the whole deal. @param {number} deal @param {string} ended @param {Judged[]} steps */
function countOf(deal, ended, steps) {
  const weighed = steps.filter(({ trick }) => isWeighed(trick)), judged = steps.filter(({ tells, like }) => tells && like !== null && MARKS.includes(like));
  if (weighed.some(isUnjudged)) return asTheKi(deal, ended);
  const cost = weighed.reduce((sum, step) => sum + (costOf(step) ?? 0), 0), isCounted = weighed.length > 0 && weighed.every(({ like, costs }) => like === 'same' || like && costs);
  if (isCounted && cost) return gaveAway(deal, ended, cost);
  if (isCounted && steps.some(isUnjudged)) return asTheKi(deal, ended);
  if (isCounted && steps.every(({ trick, like }) => isWeighed(trick) || like === 'same')) return gaveAway(deal, ended, 0);
  return asTheKi(deal, ended, judged.filter(({ like }) => like === 'same').length, judged.length);
}
/** What your card has cost at this step, null if that is nothing that would be told. @param {Judged} step */
const costOf = ({ like, costs, move }) => (like === 'far' && costs?.[move] || null);

/** How the deal ended for your side, or nothing for one that was thrown in. The Augen are told where they are known. @param {Reviewed['bill']} bill @param {boolean} isTout */
function endOf(bill, isTout) {
  return bill ? endedWith(bill.paid[0] > 0, isTout ? null : bill.points?.[bill.side?.includes(0) ? 0 : 1]) : '';
}

/** Whether your side would have won with open cards, from before your card on and from after it; null for a word, of which that is not known.
 * @param {Judged} step @returns {import('./types.ts').Column['won']} */
function wonIn({ kind, move, reached }) {
  if (kind !== 'card') return null;
  return reached ? [reached.some(({ paid }) => paid > 0), reached.some(({ card, paid }) => card === move && paid > 0)] : [null, null];
}

/** What both sides had just before your card, yours first, and what became of the trick, if it came to its end. In a Tout tricks are counted. Where nobody knows who plays
 * together there are no sides.
 * @param {Judged} step @param {Reviewed['bill']} bill @param {boolean} isTout @param {string[]} four @returns {[string, string]} */
function hadBy({ view, points, after }, bill, isTout, four) {
  if (!after || !bill) return ['', ''];
  const took = isWhole(after) ? tookIt(after.best, isTout ? null : after.points, four) : '', { side } = bill;
  if (!side) return ['', took];
  const isYours = side.includes(0), sides = [isYours, !isYours].map(played => PLACES.filter(place => side.some(one => one === place) === played)), counts = isTout ? view.won : points;
  return [bothHad(sides, sides.map(places => places.reduce((sum, place) => sum + counts[place], 0)), isTout, four), took];
}

/** Whether all four have played to it. @param {NonNullable<Judged['after']>} trick */
const isWhole = ({ cards }) => cards.every(card => card !== null);

/** The other three. What they were in the deal is told at every step, for it is over, and all hands lie open, as far as they are known.
 * @param {Judged} step @param {Reviewed['over']} over @param {string[]} four @returns {Past['others']} */
function othersOf({ view, hands, closed, after }, over, four) {
  const trick = after ?? view.trick, nth = (/** @type {number} */ place) => (place - (trick?.led ?? 0) + 4) % 4;
  // Before the game is named the hands are sorted as for a Rufspiel.
  const isHigh = (/** @type {number} */ card) => (view.trumps.length ? view.trumps.includes(card) : [UNTER, OBER].includes(card & 7) || card >> 3 === HERZ);
  return /** @type {const} */ ([1, 2, 3]).map(place => {
    const lies = trick?.cards[place] ?? null, isThere = lies !== null, hand = hands[place].filter(card => card !== lies);
    return {
      place, name: four[place], tag: tagOf(place, over), lies, led: isThere && trick?.led === place, takes: isThere && after?.best === place && isWhole(after), later: isThere && after !== null && nth(place) > nth(0),
      hand, gap: hand.filter(isHigh).length, closed: closed[place],
    };
  });
}

/** What the KI thinks of each move, as at the table but always with its numbers. Where a card was counted out there are none.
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
 * @param {Judged} step @param {number} card @param {NetworkStatus} network @param {boolean} isTout @param {Judged[]} steps @param {string[]} four @returns {Sentence[]} */
function saidOf(step, card, network, isTout, steps, four) {
  const { kind, view, facts, hand, advice, counting, reached } = step, isAlike = advice !== null && kind === 'card' && areAlike(step, card, advice.move), other = kind === 'card' && advice && !isAlike ? advice.move : null;
  const own = kind === 'card' ? cardsDo({ card, facts: facts[card] }, other === null ? null : { card: other, facts: facts[other] }, view.trick?.best ?? null, isTout, four) : hand ? [yourHand(hand.strength, hand.game, view.game !== null || hand.game.kind === 'ruf')] : [];
  /** @type {Sentence[]} */
  const says = own.map(words => { const end = words.indexOf(': ') + 1; return { about: words.slice(0, end), words: words.slice(end).trim(), known: true, press: null }; });
  says.push(kiOf(step, card, network, isAlike, four));
  if (reached) says.push(known(opened(step, card, other, isTout)));
  else if (counting) says.push(waits(OPENING));
  else if (kind === 'name' && step.move >= TOUT) says.push(...toutOf(steps));
  return says;
}
/** @param {string} words @param {Sentence['press']} press the button behind it @returns {Sentence} */
const known = (words, press = null) => ({ about: '', words, known: true, press });
/** What stands in place of something that is still to come. @param {string} words @param {Sentence['press']} press @returns {Sentence} */
const waits = (words, press = null) => ({ about: '', words, known: false, press });

/** What the KI would have done, what its card brings beside the one that is spoken of, and why it would have done so, as behind a tip; or how it stands with it. Where it is not on the device it is on offer there for what it costs, it can be called off as long as it comes on that
 * word, and tried again if it did not come.
 * @param {Judged} step @param {number} card @param {NetworkStatus} network @param {boolean} isAlike @param {string[]} four @returns {Sentence} */
function kiOf(step, card, { state, part, size, isAsked }, isAlike, four) {
  const { kind, move, like, advice, reason, asking, trick, weighing, costs } = step, isCard = kind === 'card';
  if (like) {
    const its = wordsOf(advice?.move ?? move, step), isAnother = isAlike && card !== advice?.move, of = card === move ? like : isAnother ? 'same' : 'other';
    // How sure it was of a card is of no interest where it is known, or could be, what the other one costs.
    const says = kiSays(of === 'far' && isWeighed(trick) ? 'other' : of, advice?.by ?? 'ki', its, isCard, isAnother), average = costs && !isAlike ? onAverage(costs[card]) : '', why = reason ? because(reason, four) : '';
    // As long as that is to come its beginning stands there, with the room for the rest, or the sentence below would go down a line as it comes; and all of it is heard once.
    if (weighing && !isAlike) return { ...waits(`${says} ${AVERAGE}`), room: [AVERAGE_ROOM, why].filter(Boolean).join(' ') };
    return known([says, average, likedBy(step), why].filter(Boolean).join(' '));
  }
  if (state === 'loading') return waits(part < 1 ? kiLoads(part) : KI_ASKED, isAsked ? { does: 'stop', words: CANCEL } : null);
  if (asking) return waits(KI_ASKED);
  if (size) return known('', { does: 'bring', words: loadKi(size) });
  return known(WITHOUT_KI, state === 'failed' ? { does: 'bring', words: TRY_AGAIN } : null);
}

/** Whether a Tout that you have named could be won with open cards, from the first trick on. @param {Judged[]} steps @returns {Sentence[]} */
function toutOf(steps) {
  const first = steps.find(({ trick }) => trick === 0), [isWon = null] = (first && wonIn(first)) ?? [];
  return isWon !== null ? [known(openTout(isWon))] : first?.counting ? [waits(OPENING)] : [];
}

/** Which game it would have been, where the KI would have played and you did not. @param {Judged} step */
function likedBy({ move, advice, game }) {
  return advice?.move === PLAY && move !== PLAY && game ? likes(gameOf(game.move - NAME)) : '';
}

/** @param {Judged} step @param {number} card @param {number | null} other @param {boolean} isTout */
function opened({ reached, open, move }, card, other, isTout) {
  const all = reached ?? [], of = (/** @type {number | null} */ wanted) => all.find(one => one.card === wanted) ?? null;
  // Of several that are the best the first in your hand.
  const inHand = [...all].sort((one, other) => open.indexOf(one.card) - open.indexOf(other.card)), best = inHand.reduce((best, one) => (one.paid > best.paid || one.paid === best.paid && one.points > best.points ? one : best));
  return openCards(of(card) ?? best, of(other), best, { isTout, isPlayed: card === move, isAll: all.every(({ points, paid }) => paid === best.paid && (isTout || points === best.points)) });
}
