/** What you can keep count of, as the table and the sheet show it: from what the engine tells for certain (`Tally` in types.ts) to the places of the cards and the words beside
 * them. Nothing is concluded here. What the KI guesses is fitted to it in reading.js, and stands apart. */
import { augenSpoken, bothHave, eachHas, NAMES, OUT, outSpoken, sauOf, sauWith, sideHas, sortName, trumpsOut } from './words.de.js';

/** @typedef {import('./types.ts').Tally} Tally
 * @typedef {import('./types.ts').View} View
 * @typedef {import('./types.ts').News} News
 * @typedef {import('./types.ts').Place} Place */

const SAU = 7, ZEHN = 6, KOENIG = 5, OBER = 4, UNTER = 3;
/** The places of the others. @type {Place[]} */
const OTHERS = [1, 2, 3];
/** So many cards the KI is asked about at most, and only those that it gives somebody with that much. */
const ROWS = 6, LIKELY = .45;

/** The Augen, one line for each side, or as long as one cannot know who plays together two of two each; none in a Tout.
 * @param {Tally} tally @param {string[]} four */
function augen({ taken, sides }, four) {
  if (sides) return sides.map(side => sideHas(side, four));
  return taken ? [eachHas(taken, [0, 1], four), eachHas(taken, [2, 3], four)] : [];
}

/** The two fields at the table. Every card has its place there, whether it is out or not.
 * @param {Tally} tally @param {Pick<View, 'trumps' | 'game'>} view @returns {import('./types.ts').Fields} */
export function fieldsOf(tally, { trumps, game }, four = NAMES) {
  const { out, sorts: [trump, ...plain], sides, taken, sau } = tally, slot = (/** @type {number} */ card) => ({ card, isOut: out.includes(card) });
  const court = [OBER, UNTER].map(rank => ({ by: /** @type {const} */ ('suit'), head: rank, slots: trumps.filter(card => (card & 7) === rank).map(slot) })), rest = trumps.filter(card => ![OBER, UNTER].includes(card & 7));
  const rows = [...court, { by: /** @type {const} */ ('rank'), head: rest.length ? rest[0] >> 3 : 0, slots: rest.map(slot) }].filter(({ slots }) => slots.length);
  const whose = sau && game && game.suit !== null ? /** @type {[string, string]} */ ([sauOf(game.suit), sauWith(sau, four)]) : null;
  /** @type {[string, string]} */
  const spoken = [[`${OUT}:`, outSpoken(null, trump.out), augenSpoken(tally, four)].filter(Boolean).join(' '), [`${OUT}:`, ...plain.map(({ suit, out }) => outSpoken(suit, out)), whose ? `${whose.join(' ')}.` : ''].filter(Boolean).join(' ')];
  return {
    trumps: trumpsOut(trump.out.length), rows, augen: augen(tally, four), brief: sides ? bothHave(sides, four) : taken ? eachHas(taken, [0], four) : '', sau: whose,
    suits: plain.map(({ suit, out }) => ({ suit: suit ?? 0, out: out.length, slots: [SAU, ZEHN, KOENIG].map(rank => slot((suit ?? 0) * 8 + rank)) })),
    spoken,
  };
}

/** The sheet with everything that is out, row by row, and who can have any of it.
 * @param {Tally} tally @param {Pick<View, 'game'>} view @returns {import('./types.ts').Out} */
export function outOf(tally, { game }, four = NAMES) {
  const { sorts, may, sau } = tally;
  /** Who surely has it, since nobody else can. @param {number} card */
  const withOne = card => { const can = OTHERS.filter(place => may[place].includes(card)); return can.length === 1 ? four[can[0]] : ''; };
  return {
    rows: sorts.map(({ suit, out }) => ({ suit, words: `${sortName(suit)} ${out.length}`, spoken: outSpoken(suit, out), cards: out.map(card => ({ card, with: withOne(card) })) })),
    augen: tally.sides ? `${augen(tally, four).join('; ')}.` : augen(tally, four).join(', '), sau: sau && game && game.suit !== null ? `${sauOf(game.suit)} ${sauWith(sau, four)}` : '',
    names: OTHERS.map(place => four[place]), who: sorts.filter(({ out }) => out.length).map(({ suit, has }) => ({ suit, words: sortName(suit), has: OTHERS.map(place => has[place]) })),
  };
}

/** What has become certain between two tallies of one deal, the trumps first: who has none of a suit any more, that nobody has any, and who has the called Sau. With a single card left
 * you decide nothing, and are told nothing.
 * @param {Tally | null} before @param {Tally | null} now @param {Pick<View, 'game'>} view @returns {News[]} */
export function newsOf(before, now, { game }) {
  if (!before || !now || now.left[0] < 2 || before.out.length < now.out.length) return [];
  /** @type {News[]} */
  const news = [];
  now.sorts.forEach(({ suit, out }, at) => {
    const places = OTHERS.filter(place => now.free[place].includes(suit) && !before.free[place].includes(suit));
    if (out.length && places.length) news.push({ what: 'free', places, suit });
    else if (!out.length && before.sorts[at].out.length) news.push({ what: 'gone', suit });
  });
  if (now.sau?.length === 1 && before.sau && before.sau.length > 1 && game && game.suit !== null) news.push({ what: 'sau', place: /** @type {Place} */ (now.sau[0]), suit: game.suit });
  return news;
}

/** The cards of which the KI has something to say, those first that one asks for first: the called Sau, the trumps from the highest, then the Sauen, Zehner and Könige. None that is
 * certain anyway is among them, and none of which it only says that anybody may have it.
 * @param {number[][]} parts how likely each card is with each of the three (reading.js) @param {Tally} tally @param {Pick<View, 'game'>} view
 * @returns {{ card: number, parts: number[] }[]} */
export function guessesOf(parts, { sorts, may }, { game }) {
  const called = game?.kind === 'ruf' && game.suit !== null ? game.suit * 8 + SAU : -1, [trump, ...plain] = sorts.map(({ out }) => out);
  const order = [...[called].filter(card => plain.flat().includes(card)), ...trump, ...[SAU, ZEHN, KOENIG].flatMap(rank => plain.flat().filter(card => (card & 7) === rank && card !== called))];
  const isOpen = (/** @type {number} */ card) => OTHERS.filter(place => may[place].includes(card)).length > 1;
  return order.filter(isOpen).map(card => ({ card, parts: parts.map(row => row[card]) })).filter(({ parts }) => Math.max(...parts) >= LIKELY).slice(0, ROWS);
}
