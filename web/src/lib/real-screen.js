/** What is drawn of a game with real cards: one pure function from what has been told (real-table.js), the tips, and what the page itself knows, to the words and signs on the screen;
 * and where each card has its place among those that one taps on. */
import { fieldsOf } from './counting.js';
import { canEndEarly } from './real-table.js';
import { flagsOf, moreOf, tagOf } from './screen.js';
import {
  ASIDES, ASKED_THERE, BACK, CHANGE, dealing, EARLY, LINE, MORE, NAMES_THERE, newsThere, NOBODY, noTip, OUT, percent, percentSpoken, playsThere, REAL_TABLE, SEATS, tag, times, TIP, TIP_ASKED, tipPercent, tipSpoken, wants,
} from './words.de.js';

/** @typedef {import('./types.ts').RealState} RealState
 * @typedef {import('./types.ts').RealHeld} Held
 * @typedef {import('./types.ts').RealPicture} Picture
 * @typedef {import('./types.ts').RealButton} Button
 * @typedef {import('./types.ts').Place} Place
 * @typedef {import('./types.ts').Tip} Tip */

const NO = 32;
/** The left one, the one opposite, the right one and you: so they play one after another. @type {Place[]} */
const ROUND = [1, 2, 3, 0];
const isCard = (/** @type {number} */ move) => move < NO;

/** @param {RealState} state @param {Held} held @returns {Picture} */
export function showReal(state, held) {
  const { asks, view } = state, zone = zoneOf(state, held), tip = held.tips[0] ?? null, main = asks && state.mine[0]?.about === asks.what ? state.mine[0] : null;
  const says = zone === 'who' || zone === 'tip' ? saysOf(state, held) : null;
  const isThere = main !== null && tip?.at === main.state.at && tip.advice !== null, all = isThere && tip.advice && !state.change ? flagsOf(main.state, tip.advice, true) : { flags: {}, tip: '' };
  return {
    bar: bar(state), stake: view && view.stake > 1 ? times(view.stake) : '', line: line(state, held), zone,
    seats: ROUND.map(place => seatOf(place, state, held.aside !== null)),
    open: openIn(state, zone), chosen: state.stage === 'hand' ? state.hand : null,
    who: zone === 'who' ? answers(state, held) : [], says,
    // On your own turn nothing is told, and without tips that room is free.
    fields: zone === 'tip' && !says && held.tally && view ? fieldsOf(held.tally, view, NAMES_THERE) : null,
    flags: zone === 'who' ? {} : all.flags, tip: state.mine.map((_, index) => heardOf(state, held, index)).filter(Boolean).join(' '),
    foot: foot(state, held, zone),
  };
}

/** Whether there is anything to look at in "Noch draußen": while something is asked, and not at the bill nor while the deal is told on the sheet for it.
 * @param {Pick<RealState, 'stage' | 'isEarly'>} state @param {Pick<Held, 'tally'>} held */
export const canCount = ({ stage, isEarly }, { tally }) => tally !== null && stage === 'asks' && !isEarly;

/** What lies between what is asked and your hand: the cards to tap on, the games, who it was, or on your own turn what the KI would do.
 * @param {RealState} state @param {Held} held @returns {Picture['zone']} */
function zoneOf({ stage, asks, change }, { aside }) {
  if (change) return change.about === 'card' ? 'keys' : change.about === 'game' ? 'games' : 'who';
  if (stage === 'hand') return 'keys';
  if (!asks) return null;
  if (aside || asks.what === 'plays') return 'who';
  return asks.what === 'game' ? 'games' : asks.place === 0 ? 'tip' : 'keys';
}

/** The moves that can be tapped on there.
 * @param {RealState} state @param {Picture['zone']} zone */
function openIn({ stage, asks, change }, zone) {
  if (stage === 'hand') return Array.from({ length: NO }, (_, card) => card);
  return zone === 'keys' || zone === 'games' ? (change ?? asks)?.open.map(({ move }) => move) ?? [] : [];
}

/** @param {RealState} state */
function bar({ deal, dealer, view }) {
  if (view?.game && view.declarer !== null) return playsThere(view.declarer, view.game);
  if (view && view.holder !== null) return wants(view.holder, view.promised, NAMES_THERE);
  return dealer === null ? REAL_TABLE : dealing(deal, dealer, NAMES_THERE);
}

/** @param {RealState} state @param {Held} held */
function line({ stage, dealer, hand, asks, change, news, view }, { aside, tips, ki }) {
  if (news) return newsThere(news, view);
  if (change) return change.about === 'plays' ? ASKED_THERE.plays : change.about === 'card' ? ASKED_THERE.instead(change.was, change.at === null) : change.about === 'game' ? ASKED_THERE.game(change.place ?? 0) : ASKED_THERE.who[change.about];
  if (stage === 'hand') return dealer === null ? ASKED_THERE.dealer : ASKED_THERE.hand(8 - hand.length);
  if (!asks) return '';
  if (aside) return ASKED_THERE.who[aside];
  if (asks.what === 'plays') return ASKED_THERE.plays;
  const place = asks.place ?? 0;
  // Beside the games there is no room for why there is no tip, and one would wait for it.
  if (asks.what === 'game') return place === 0 && tips[0]?.missing === 'passed' ? noTip({ missing: 'passed', part: ki.part }) : ASKED_THERE.game(place);
  return place ? ASKED_THERE.card(place) : view?.trick ? LINE.follow : LINE.lead;
}

/** Somebody at the table: what he is, and what he has laid into this trick, or as long as nobody has led to it into the last one.
 * @param {Place} place @param {RealState} state @param {boolean} isAside whether it is asked who has said some word @returns {Picture['seats'][number]} */
function seatOf(place, { stage, dealer, view, asks, change, tricks }, isAside) {
  const trick = tricks.at(-1), card = trick?.cards[place] ?? null, isOld = trick?.cards.every(Boolean) ?? false;
  const role = view?.game ? tagOf(place, view) : place === view?.holder ? tag(place, 'plays') : place === dealer ? tag(place, 'deals') : '';
  return {
    place, name: NAMES_THERE[place], tag: role, won: view?.won[place] ?? 0, next: change ? change.place === place : stage === 'hand' ? dealer === null : asks?.place === place,
    card, isTrump: card !== null && (view?.trumps.includes(card.card) ?? false), led: card !== null && trick?.led === place, takes: card !== null && trick?.best === place, isOld,
    // As long as nobody has said anything it can be put right who deals.
    deals: stage === 'hand' || asks?.what === 'plays' && !isAside ? place === dealer : null, isChanged: card !== null && change !== null && card.at === change.at && card.card === change.was,
  };
}

// ---- What the KI would do.

/** The tip for this one of your decisions, or null: if there is none, `missing` says why. @param {RealState} state @param {Held} held @param {number} index */
function tipOf({ mine }, { tips }, index) {
  const tip = index < 0 ? null : tips[index] ?? null;
  return tip && tip.at === mine[index]?.state.at ? tip : null;
}

/** What the page has to say for the tip that comes: that it is on its way, or why there is none.
 * @param {Tip | null} tip @param {Held} held */
function waitsFor(tip, { ki }) {
  if (!tip) return '';
  if (tip.state === 'asked') return TIP_ASKED;
  const { missing } = tip;
  return missing && missing !== 'single' && missing !== 'turn' && missing !== 'dropped' ? noTip({ missing, part: ki.part }) : '';
}

/** What the KI would do in your place, in full: with the card, if it is one, and why. Where you decide nothing there is nothing, and with a word beside the question it is about that.
 * @param {RealState} state @param {Held} held @returns {Picture['says']} */
function saysOf(state, held) {
  const index = state.change ? -1 : decisionOf(state, held.aside), tip = tipOf(state, held, index), { mine } = state;
  if (index < 0 || !tip) return null;
  const more = moreOf(mine[index].state, tip, NAMES_THERE), move = tip.advice?.move ?? null;
  return more ? { title: more.title, lines: more.says, card: move !== null && isCard(move) ? move : null } : { title: waitsFor(tip, held), lines: [], card: null };
}

/** Which of your decisions this is about: the word, or without one what is asked. @param {RealState} state @param {Held['aside']} aside */
const decisionOf = ({ mine, asks }, aside) => mine.findIndex(({ about }) => about === (aside ?? asks?.what));

/** What is heard of a tip as it comes. @param {RealState} state @param {Held} held @param {number} index */
function heardOf(state, held, index) {
  const { advice } = tipOf(state, held, index) ?? {};
  return advice ? flagsOf(state.mine[index].state, advice, true).tip : '';
}

/** How much the KI is for your saying this word, on the button that says it: its choice, or the share of what it would not do. Where nobody is asked whether he would rather not, that
 * is seen here too, however little it is.
 * @param {RealState} state @param {Held} held @param {number} index @param {number} move */
function flagOn(state, held, index, move) {
  const { advice } = tipOf(state, held, index) ?? {};
  if (!advice) return null;
  const { part } = advice.shares.find(share => share.move === move) ?? { part: 0 };
  return /** @type {import('./types.ts').Flag} */ (advice.move === move ? { kind: 'tip', words: tipPercent(part), spoken: tipSpoken(part) } : { kind: 'share', words: percent(part), spoken: percentSpoken(part) });
}

// ---- The buttons.

/** Who it was: whoever can have been it, and that nobody plays.
 * @param {RealState} state @param {Held} held @returns {Button[]} */
function answers(state, held) {
  const { asks, change } = state, open = change?.open ?? (held.aside ? asks?.asides.find(({ word }) => word === held.aside)?.open : asks?.open) ?? [], index = change ? -1 : decisionOf(state, held.aside);
  const those = ROUND.flatMap(place => open.filter(entry => entry.place === place).map(entry => ({ id: `tell-${place}`, words: SEATS[place], entry, flag: place === 0 ? flagOn(state, held, index, entry.move) : null })));
  // Nobody is the one before you, on the side of the harmless answers: where it is asked who plays, and where a Kontra that somebody was to have said is put right.
  const nobody = change ? open.find(({ place }) => place === null) ?? null : null, isThere = change ? nobody !== null : !held.aside, others = those.filter(({ entry }) => entry.place !== 0);
  return isThere ? [...others, { id: 'nobody', words: NOBODY, entry: nobody, flag: null }, ...those.slice(others.length)] : those;
}

/** Four places, each for one thing alone: the way back, what can be told beside the question, which once the words are said is that the deal is over, what stands behind the tip where it is not in
 * sight, or once cards lie all that is still out, if you keep count of it, and the way to put a card right.
 * @param {RealState} state @param {Held} held @param {Picture['zone']} zone @returns {(Button | null)[]} */
function foot(state, held, zone) {
  const { asks, change, canGoBack, stage } = state, back = { id: 'back', words: BACK, entry: null, flag: null, faint: !canGoBack && !change && !held.aside };
  if (change || held.aside) return [back, null, null, null];
  const asides = (asks?.asides ?? []).map(({ word, open }) => {
    const index = decisionOf(state, word), own = open.find(({ place }) => place === 0);
    return { id: `aside-${word}`, words: ASIDES[word], entry: open.length === 1 ? open[0] : null, flag: own ? flagOn(state, held, index, own.move) : null };
  });
  const early = canEndEarly(state) ? { id: 'early', words: EARLY, entry: null, flag: null } : null;
  const out = canCount(state, held) ? { id: 'out', words: OUT, entry: null, flag: null } : null;
  return [back, asides[0] ?? early, asides[1] ?? more(state, held, zone) ?? out, stage === 'asks' ? { id: 'change', words: CHANGE, entry: null, flag: null } : null];
}

/** What stands behind a tip that is not told at length on the screen, for want of room; and the button that asks once more for one that came too late.
 * @param {RealState} state @param {Held} held @param {Picture['zone']} zone @returns {Button | null} */
function more(state, held, zone) {
  const find = (/** @type {(tip: Tip) => boolean} */ is, /** @type {number} */ from) => state.mine.findIndex((_, index) => { const tip = tipOf(state, held, index); return index >= from && tip !== null && is(tip); });
  const late = find(({ missing }) => missing === 'late', 0), behind = zone === 'who' ? -1 : find(({ advice }) => advice !== null, zone === 'tip' ? 1 : 0);
  if (late >= 0) return { id: `tip-${late}`, words: TIP, entry: null, flag: null };
  return behind < 0 ? null : { id: `more-${behind}`, words: MORE, entry: null, flag: null };
}

// ---- The places of the cards.

const RANKS = [7, 6, 5, 4, 2, 1, 0], ALL = [0, 1, 2, 3], OBER = 4, UNTER = 3, HERZ = 2;
const suitOf = (/** @type {number} */ suit, /** @type {boolean} */ withOber) => RANKS.filter(rank => withOber || rank !== OBER).map(rank => suit * 8 + rank);

/** The 32 cards in rows, trumps first and then suit by suit, each from the highest: on a phone that is held upright the Ober, the Unter and the suits below each other, so that every card has the
 * place that one looks for it at, in every deal; and in a wide window the fourteen trumps in two rows. In a Wenz there are the four Unter alone, and the Ober stand in their suits.
 * @param {number[]} trumps from the highest, none before the game is named, and then they stand as in a Rufspiel @returns {{ high: number[][], wide: number[][] }} */
export function rowsOf(trumps) {
  const isWenz = trumps.length === ALL.length, all = trumps.length ? trumps : [...ALL.map(suit => suit * 8 + OBER), ...ALL.map(suit => suit * 8 + UNTER), ...suitOf(HERZ, false)];
  const plain = ALL.map(suit => suitOf(suit, isWenz)).filter(([sau]) => !all.includes(sau));
  if (isWenz) return { high: [all, ...plain], wide: [all, ...plain] };
  return { high: [all.slice(0, 4), all.slice(4, 8), all.slice(8), ...plain], wide: [all.slice(0, 7), all.slice(7), ...plain] };
}

/** Your cards as they lie while they come, sorted as for a Rufspiel. @param {number[]} hand */
export function sortedHand(hand) {
  const [ober, unter, herz, ...plain] = rowsOf([]).high, isIn = (/** @type {number} */ card) => hand.includes(card), trumps = [...ober, ...unter, ...herz].filter(isIn);
  return { hand: [...trumps, ...plain.flat().filter(isIn)], gap: trumps.length, trumps: [] };
}
