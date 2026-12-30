/** Deals with real cards for the tests: played by chance and by the careful player, heard from one of the four seats, and told to the real table tap by tap, as somebody does who
 * holds the phone there. */
import assert from 'node:assert/strict';
import { Deals, REAL_DEALS_KEY } from '../../src/lib/deals.js';
import { RealTable, TABLE_KEY } from '../../src/lib/real-table.js';
import { RealEvening } from '../../src/lib/real.js';
import { RULES } from '../../src/lib/settings.js';
import { price, Real } from '../../src/wasm/schafkopf.js';
import { Deal } from './engine.js';
import { chance } from './evening.js';

const NO = 32, KONTRA = 57, SIE = 59;
/** The cards of a Sie, and all others. */
const COURT = Array.from({ length: 32 }, (_, card) => card).filter(card => [3, 4].includes(card & 7)), OTHERS = Array.from({ length: 32 }, (_, card) => card).filter(card => ![3, 4].includes(card & 7));

/** One deal as it was played: 32 cards by the engine's seats, and every move. Every other one is played by the careful player, but for the words that he never says, and the rest by
 * chance alone; and in every fortieth somebody has a Sie. */
export function recorded(number) {
  const random = chance(number + 1), word = () => Math.floor(random() * 2 ** 32), others = OTHERS.toSorted(() => random() - .5);
  const deal = number % 40 === 39 ? Deal.restore(RULES, 0, [0, 1, 2, 3].flatMap(seat => (seat === (number >> 3) % 4 ? COURT : others.splice(0, 8))), []) : Deal.fresh(RULES, 0, word(), word());
  while (deal.turn() >= 0) {
    const { phase } = deal.view(), { mask } = deal.question(), open = [...mask.keys()].filter(move => mask[move]), isPlain = number % 2 === 0 && ['say', 'name', 'play'].includes(phase);
    deal.play(isPlain ? deal.plain(random()) : open.includes(NO) && random() < .75 ? NO : open[Math.floor(random() * open.length)]);
  }
  const { cards, moves } = deal.record();
  deal.free();
  return { cards, moves };
}

/** What is heard and seen of it at this seat, 0 for the one that leads first: a no to Kontra or Re once all four have said it, and a Sie that somebody else lays open. */
export function heardAt(seat, { cards, moves }) {
  const deal = Deal.restore(RULES, seat, cards, []), entries = [];
  for (const move of moves) {
    const { phase } = deal.view(), place = deal.turn(), isSilent = ['kontra', 're'].includes(phase) && move === NO;
    if (!isSilent) entries.push({ place, move });
    else if ((place + seat) % 4 === 3) entries.push({ place: null, move });
    deal.play(move);
  }
  const { game, declarer } = deal.view();
  if (game?.kind === 'sie' && declarer !== 0) entries.push({ place: declarer, move: SIE });
  deal.free();
  return entries;
}

/** The moves of a deal with these entries. In a round for Kontra or Re, which is asked of all four one after another, everybody before whoever says it has said no. */
export const movesOf = (seat, entries) => entries.flatMap(({ place, move }) => {
  if (place === null) return [NO, NO, NO, NO];
  return move === KONTRA ? [...Array((place + seat) % 4).fill(NO), KONTRA] : move === SIE ? [] : [move];
});

/** The real table in one window, beside its evening. `isWritten` says whether the evening is one that counts. */
export function sitDownAt(storage = null, { time = { now: 0 }, onChange = () => {} } = {}) {
  const shown = [], deals = new Deals(storage, REAL_DEALS_KEY), evening = new RealEvening({ price: told => price(RULES, told), storage, onChange: () => {}, onBill: (deal, told, paid) => deals.billed(deal, told, paid[0]) });
  const table = new RealTable({ Real, rules: RULES, storage, evening, deals, now: () => time.now, onChange: state => { assert.equal(state, table.state); shown.push(state); onChange(state); } });
  const page = {
    table, evening, deals, shown, storage,
    get state() { return table.state; },
    /** What the browser has kept of the deal. */
    get kept() { return JSON.parse(storage.getItem(TABLE_KEY)); },
    /** What has been told of it so far, entry by entry. */
    get told() { return page.kept.dealt.answers.flat(); },
  };
  storage?.listeners?.push(event => { table.changed(event); evening.changed(event); });
  return page;
}

/** What can be told now, and by how many taps: what is asked with one, a word beside it with one more if it is not settled who can have said it. */
export const offered = ({ asks }) => [...asks.open.map(entry => ({ entry, taps: 1 })), ...asks.asides.flatMap(({ open }) => open.map(entry => ({ entry, taps: open.length > 1 ? 2 : 1 })))];
export const isSame = (one, other) => one.place === other.place && one.move === other.move;

/** Tells who deals and the eight cards. */
export function tellHand({ table }, { seat, hand }) {
  if (table.state.dealer !== 3 - seat) table.deals(3 - seat);
  for (const card of hand) table.tap(card);
}

/** Tells the rest of a deal as it was heard, one tap after another, and gives back how many of them it took, by what they told. `look` is shown every state in which something is asked,
 * with what is told next, null for that nobody plays. Whatever comes that the table does not ask for has to have come there by itself. */
export async function tellRest(page, { entries }, look = () => {}) {
  const { table } = page, taps = { words: 0, own: 0, others: 0 }, { deal } = table.state;
  while (table.state.stage === 'asks' && table.state.deal === deal) {
    const { state } = table, left = entries.slice(page.told.length), all = offered(state), next = left.find(entry => all.some(({ entry: other }) => isSame(entry, other))) ?? null;
    await look(state, next);
    if (!next) {
      assert.ok(state.asks.what === 'plays' && left.every(({ move }) => move === NO), JSON.stringify([state.asks, left]));
      taps.words += 1;
      table.nobody();
      break;
    }
    const { taps: count } = all.find(({ entry }) => isSame(entry, next)), isCard = next.move < NO;
    taps[isCard ? (next.place === 0 ? 'own' : 'others') : 'words'] += count;
    if (isCard) table.tap(next.move);
    else table.tell(next);
  }
  return taps;
}
export async function tellAll(page, deal, look) {
  tellHand(page, deal);
  return tellRest(page, deal, look);
}

/** So many deals, each from all four seats. */
export const deals = (count, from = 0) => Array.from({ length: count }, (_, at) => recorded(from + at)).flatMap((deal, number) => [0, 1, 2, 3].map(seat => (
  { ...deal, number: from + number, seat, entries: heardAt(seat, deal), hand: deal.cards.slice(8 * seat, 8 * seat + 8) })));
