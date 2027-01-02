import { RealEvening } from '../src/lib/real.js';
import { RealTable } from '../src/lib/real-table.js';
import { RULES } from '../src/lib/settings.js';
import { PAGE } from '../src/lib/words.de.js';
import { LISTS } from './earlier.js';
import { c, cards, endsAt, facts, ki, noTip, tip } from './pictures.js';
import { THROWN, TWELVE } from './reviews.js';

/** Pictures of the real table, each told tap by tap, so that no state stands here that the page would not come to: the built engine says what is asked. What the KI says to it is made up.
 * It is the deal of the other pictures: you deal, Links plays with the Gras-Sau, which Drüben has, and you win with Rechts. */
const NO = 32, YES = 33, NAME = 34, KONTRA = 57, SIE = 59, [ICH, LINKS, DRUEBEN, RECHTS] = [0, 1, 2, 3];
const say = (place, move) => ({ place, move }), game = (place, number) => say(place, NAME + number), nobody = 'nobody';
const HAND = cards('EO HO GU SU H10 H8 G10 S9');
/** Cards one after another, whoever is asked for them. */
const lay = names => cards(names);

const START = [say(LINKS, YES), game(LINKS, 1)], FIRST = lay('GO H7 HA EO'), SECOND = lay('G10 G8 GA G9'), THIRD = lay('HK S10 HO H9'), FOURTH = lay('S9 HU SK S8'), LATER = lay('EU EA E9 H8 SO G7 EK SU');
const ON = { realTips: true, tally: false }, OFF = { realTips: false, tally: false }, COUNT = { realTips: true, tally: true }, COUNT_ALONE = { realTips: false, tally: true }, READY = { state: 'ready', part: 1 }, LOADING = { state: 'loading', part: .41 };
const SIX = { trumps: 6, ober: 2, unter: 2, saus: 0, free: [0] };

/** `taps` is all that is told, `held` what the screen knows beside it, and `tips` what the KI says to each of your decisions. */
const there = ({ dealer = ICH, hand = HAND, taps = [], held = {}, tips = [], ki = READY, settings = ON, totals = [-140, -20, 120, 40], ...more } = {}) => ({ dealer, hand, taps, held, tips, ki, settings, totals, ...more });

/** A hand on which nobody plays. */
const THIN = cards('H9 H8 H7 E8 GK G8 S10 S7'), WEITER = tip(ki([NO, 97.6], [YES, 2.4]), { hand: { trumps: 3, ober: 0, unter: 0, saus: 0, free: [] }, reason: { rule: 'weak', count: 3 } });
/** A hand to play with the Gras-Sau. */
const FINE = cards('EO SO EU HU HA H9 G9 S7'), GAMES = ki([35, 95.5], [36, 4.4], [45, .04], [46, .02], [44, .02], [55, .01], [54, .01], [56, 0], [37, 0], [47, 0]);
const PLAYS = tip(ki([YES, 99.97], [NO, .03]), { game: GAMES, hand: SIX, reason: { rule: 'strong', class: 1 } });
const NOT_HIGHER = tip(ki([NO, 98.9], [YES, 1.1]), { hand: SIX }), SAYS_KONTRA = tip(ki([KONTRA, 71], [NO, 29]), { hand: SIX, reason: { rule: 'kontra', who: LINKS } }), NO_KONTRA = tip(ki([NO, 99.7], [KONTRA, .3]), { hand: SIX, reason: { rule: 'unsure' } });
const UNTER = tip(ki([c('GU'), 56.9], [c('H10'), 35.1], [c('SU'), 7.4], [c('H8'), .4], [c('HO'), .2]), { facts: facts('open', 16, { who: [LINKS] }) });
/** What is counted out, and the longest of all that is said of a card. */
const COUNTED = tip({ move: c('SU'), shares: ki([c('GU'), 81], [c('SU'), 19]).shares, by: 'counted', alone: c('GU') }, { facts: facts('misses', 10, { does: [{ what: 'least', suit: null, points: 0 }] }) });
const LONGEST = tip(ki([c('H8'), 28], [c('SU'), 24], [c('S9'), 14], [c('G10'), 11], [c('H10'), 9], [c('GU'), 7], [c('HO'), 5], [c('EO'), 2]), { facts: facts('higher', 0, { count: 7, does: [{ what: 'draws', suit: null, points: 0 }] }), reason: { rule: 'helps' } });

/** Your Schellen-Solo as a Tout, doubled and doubled again, and the first card of the one on the left. */
const SOLO = cards('EO GO HO SO EU SA S10 HA'), DOUBLED = [say(ICH, YES), game(ICH, 12), say(RECHTS, KONTRA), say(ICH, KONTRA)];
const DRUEBENS = [say(DRUEBEN, YES), game(DRUEBEN, 22), say(ICH, KONTRA), say(DRUEBEN, KONTRA)];
const WHOLE = [...START, FIRST[0], say(ICH, KONTRA), ...FIRST.slice(1), ...SECOND, ...THIRD, ...FOURTH, ...LATER, ...lay('E10 E8 SA H10 E7 S7')];

/** Somebody lays his cards down; and what is tapped on the sheet for the bill, there or by hand. */
const EARLY = { early: true }, on = (...tap) => ({ on: tap }), tells = told => Object.entries(told).map(([part, value]) => on('tell', part, value));
const FINISH = { finish: true };
/** A Solo of the one on the left, of which you have seen the three highest trumps. */
const LOW = cards('S9 S8 S7 E9 E8 G9 G8 H7'), LINKS_SOLO = [say(LINKS, YES), game(LINKS, 12), c('EO'), say(RECHTS, KONTRA), say(LINKS, KONTRA), ...lay('SK S10 S7 GO SU HU S8 HO')];

/** A deal that is over, looked back at in this trick, or at the first question. What the KI says of each decision is what it says in the other review of the same deal, and `known` goes over it. */
const back = (of, trick = null, known = () => ({}), more = {}) => ({ sheet: 'review', of, trick, known, ...more });
/** Drüben has a Schellen-Solo as a Tout, doubled twice, and you lay your cards down after the first trick. */
const LONG_ONE = { like: 'other', counts: true, tells: true, advice: ki([c('S9'), 48], [c('SK'), 27], [c('S10'), 14], [c('SA'), 11]), reason: { rule: 'little' } };

export const THERE = {
  'there-first': there({ dealer: null, hand: [], totals: [0, 0, 0, 0] }),
  'there-hand': there({ hand: HAND.slice(0, 5) }),
  'there-plays': there({ hand: THIN, tips: [WEITER] }),
  'there-plays-yes': there({ hand: FINE, tips: [PLAYS] }),
  'there-plays-loading': there({ tips: [noTip('loading')], ki: LOADING }),
  'there-plays-off': there({ settings: OFF }),
  'there-higher': there({ taps: START.slice(0, 1), tips: [NOT_HIGHER] }),
  'there-who-higher': there({ taps: START.slice(0, 1), tips: [NOT_HIGHER], held: { aside: 'higher' } }),
  'there-who-sie': there({ hand: cards('HA H10 HK EA E9 GK G7 SA'), held: { aside: 'sie' } }),
  'there-name': there({ hand: FINE, taps: [say(ICH, YES)], tips: [tip(GAMES, { hand: SIX, reason: { rule: 'short', card: c('G9'), count: 1 } })] }),
  'there-name-passed': there({ hand: THIN, taps: [say(ICH, YES)], tips: [noTip('passed')] }),
  'there-lead': there({ taps: START, tips: [SAYS_KONTRA] }),
  'there-lead-no': there({ taps: START, tips: [NO_KONTRA] }),
  'there-who-kontra': there({ taps: START, tips: [SAYS_KONTRA], held: { aside: 'kontra' } }),
  'there-card': there({ taps: [...START, ...FIRST, ...SECOND, THIRD[0]] }),
  'there-late-card': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD, ...FOURTH, ...lay('EU')] }),
  'there-wenz': there({ hand: cards('EA E10 E9 GK G9 HA S8 S7'), taps: [say(LINKS, YES), game(LINKS, 3)], tips: [NO_KONTRA] }),
  'there-turn': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], tips: [UNTER] }),
  'there-turn-asked': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], tips: [noTip(null, 'asked')] }),
  'there-turn-late': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], tips: [noTip('late')] }),
  'there-turn-off': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], settings: OFF }),
  'there-turn-counted': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD, ...FOURTH, ...LATER.slice(0, 7)], tips: [COUNTED] }),
  'there-own-lead': there({ dealer: RECHTS, taps: [say(DRUEBEN, YES), game(DRUEBEN, 1)], tips: [LONGEST, SAYS_KONTRA] }),
  'there-refused': there({ taps: [...START, ...FIRST, ...SECOND, THIRD[0], c('HO')] }),
  'there-instead': there({ taps: [...START, ...FIRST, ...SECOND, THIRD[0], { change: 8 }] }),
  'there-instead-refused': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD, ...FOURTH, { change: 8 }, c('E7')] }),
  'there-instead-own': there({ taps: [...START, ...FIRST, { own: c('H8') }] }),
  'there-instead-game': there({ taps: [...START, ...FIRST, { change: 4 }] }),
  'there-instead-plays': there({ taps: [...START, ...FIRST, { change: 'plays' }] }),
  'there-instead-kontra': there({ taps: [...START, ...FIRST, ...SECOND, { change: 'kontra' }] }),
  'there-swapped': there({ taps: [...START, ...FIRST, { change: 8 }, c('HA')] }),
  'there-change': there({ taps: [...START, ...FIRST, ...SECOND, THIRD[0]], held: { sheet: 'change' } }),
  'there-change-late': there({ taps: WHOLE.slice(0, -3), held: { sheet: 'change' } }),
  'there-early': there({ taps: [...WHOLE.slice(0, 19), EARLY] }),
  'there-early-told': there({ taps: [...WHOLE.slice(0, 19), EARLY, on('tell', 'points', 48)] }),
  'there-early-first': there({ taps: [...START, ...FIRST, EARLY] }),
  'there-early-tout': there({ hand: LOW, taps: [say(LINKS, YES), game(LINKS, 22), ...lay('HU SK SO S7'), EARLY] }),
  'there-early-twice': there({ taps: [...tells({ declarer: LINKS, kind: 'ruf', partner: DRUEBEN, points: 48, kontra: true }), on('write'), ...WHOLE.slice(0, 19), EARLY, on('tell', 'points', 48), on('write')] }),
  'longest-early': there({ hand: LOW, taps: [...LINKS_SOLO, EARLY, on('tell', 'points', 119)], totals: [-12340, 12340, -1340, 1340] }),
  'there-thrown': there({ taps: [nobody] }),
  'there-bill': there({ taps: WHOLE }),
  'there-bill-sie': there({ hand: cards('HA H10 HK EA E9 GK G7 SA'), taps: [say(RECHTS, SIE)] }),
  'there-said': there({ taps: [...START, FIRST[0], say(ICH, KONTRA)], held: { sheet: 'said' } }),
  'there-more': there({ taps: START, tips: [SAYS_KONTRA], held: { sheet: 'more' } }),
  'there-menu': there({ taps: START, held: { sheet: 'menu' } }),
  'there-menu-early': there({ taps: [...START, ...FIRST], held: { sheet: 'menu', canLook: true } }),
  'there-menu-off': there({ taps: START, held: { sheet: 'menu' }, settings: OFF }),
  'there-menu-tally': there({ taps: START, held: { sheet: 'menu' }, settings: COUNT }),
  'there-tally': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], settings: COUNT_ALONE }),
  'there-tally-tips': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], tips: [UNTER], settings: COUNT }),
  'there-tally-card': there({ taps: [...START, ...FIRST, ...SECOND, THIRD[0]], settings: COUNT }),
  'there-out': there({ taps: [...START, ...FIRST, ...SECOND, THIRD[0]], held: { sheet: 'out' }, settings: COUNT }),
  'there-out-guess': there({ taps: [...START, ...FIRST, ...SECOND, ...THIRD.slice(0, 2)], tips: [UNTER], settings: COUNT, canGuess: true,
    held: { sheet: 'out', guess: { at: 1, state: 'there', missing: null, parts: [[.71, .66], [.18, .24], [.11, .1]].map(row => Array.from({ length: 32 }, (_, card) => row[card % 2])) } } }),
  'there-menu-loading': there({ taps: START, held: { sheet: 'menu' }, ki: LOADING }),
  'there-menu-failed': there({ held: { sheet: 'menu' }, ki: { state: 'failed', part: 0, isGivenUp: true }, isKept: false }),
  'there-menu-update': there({ held: { sheet: 'menu' }, waits: true, note: PAGE.otherWindows }),
  'there-earlier': there({ taps: START, held: { sheet: 'earlier', earlier: LISTS.there } }),
  'there-review': there({ taps: WHOLE, held: back(TWELVE, 2) }),
  'there-review-kontra': there({ taps: WHOLE, held: back(TWELVE) }),
  'there-review-early': there({ taps: [...WHOLE.slice(0, 19), EARLY, on('tell', 'points', 48), FINISH], held: back(TWELVE, 3) }),
  'there-review-cut': there({ taps: [...WHOLE.slice(0, 14), EARLY, on('tell', 'partner', DRUEBEN), on('tell', 'points', false), FINISH], held: back(TWELVE, 3) }),
  'there-review-nobody-knows': there({ taps: [...START, ...FIRST, EARLY, on('tell', 'declarer', RECHTS), on('tell', 'kind', 'wenz'), on('tell', 'points', 71), FINISH], held: back(TWELVE, 1) }),
  'there-review-thrown': there({ dealer: LINKS, taps: [nobody], held: back(THROWN) }),
  'there-review-guide': there({ taps: [...WHOLE.slice(0, 19), EARLY, on('tell', 'points', 48), FINISH], held: back(TWELVE, 3, undefined, { explains: true }) }),
  'longest-there-review': there({ dealer: DRUEBEN, hand: cards('SA S10 SK S9 HA H10 EA GA'), taps: [...DRUEBENS, ...lay('HU SK E8 EO'), EARLY, on('tell', 'all', false), FINISH], held: back(null, 1, () => LONG_ONE) }),
  'longest-there': there({ dealer: DRUEBEN, hand: cards('SA S10 SK S9 HA H10 EA GA'), taps: [...DRUEBENS, c('EO')] }),
  'longest-there-own': there({ hand: SOLO, taps: DOUBLED.slice(0, 3), tips: [tip(ki([NO, 64], [KONTRA, 36]), { hand: { trumps: 7, ober: 4, unter: 1, saus: 1, free: [0, 1] } }), tip(ki([NO, 91], [56, 9]), { hand: { trumps: 7, ober: 4, unter: 1, saus: 1, free: [0, 1] } })] }),
};

/** What the page would hold of the look back at this deal: what follows from the cards comes from the page's own `Reviewer` and the engine, and the rest is made up. */
function lookedAt(Reviewer, kept, { of, trick, known, explains = false }) {
  const never = () => new Promise(() => {});
  let review = null;
  const reviewer = new Reviewer({ advise: never, status: () => ({ state: 'off', part: 0 }), net: '', needs() {}, reckoner: { reached: never }, deals: { all: () => [kept], found() {} }, onChange: now => { review = now ?? review; } });
  reviewer.open(kept);
  reviewer.close();
  const steps = review.steps.map((step, nth) => {
    const { like, advice, game, reason, counts, tells, hand, reached, costs } = { ...step, ...of?.steps.find(({ kind, trick }) => kind === step.kind && trick === step.trick), ...known(nth) };
    return { ...step, asking: false, counting: false, like, advice, game, reason, counts, tells, hand, reached: review.isOpen ? reached : null, weighing: false, costs };
  });
  const on = steps.findIndex(step => step.counts && (trick === null || step.trick === trick - 1));
  return { review: { ...review, steps, on, ...endsAt(steps, on) }, asked: null, explains, ki: READY };
}

/** What the page would hand to its screen: `engine` is the built one, and the `Reviewer` that asks it. */
export function laid(name, { Real, price, Reviewer }) {
  const { dealer, hand, taps, held, tips, ki: stands, settings, totals, isKept = true, waits = false, note = '', canGuess = false } = THERE[name];
  const evening = new RealEvening({ price: told => price(RULES, told), storage: null, onChange: () => {}, onBill: () => {} });
  /** The deal that ended last, as it is kept. */
  let kept = null;
  const table = new RealTable({ Real, rules: RULES, storage: null, evening, deals: { add(deal) { kept = deal; }, drop() { kept = null; } }, now: () => 0, onChange: () => {} });
  if (dealer !== null) table.deals(dealer);
  for (const card of hand) table.tap(card);
  for (const tap of taps) {
    if (typeof tap === 'number') table.tap(tap);
    else if (tap.on) evening[tap.on[0]](...tap.on.slice(1));
    else if (tap.early) table.open(true), table.early(true);
    else if (tap.finish) table.finish();
    else if (tap === nobody) table.nobody();
    else if (tap.change !== undefined) table.change(table.state[tap.change]?.at ?? tap.change);
    else if (tap.own !== undefined) table.changeOwn(tap.own);
    else table.tell(tap);
  }
  const state = { ...table.state, isKept }, { of, trick, known, explains, ...rest } = held, looked = held.sheet === 'review' ? lookedAt(Reviewer, kept, { of, trick, known, explains }) : null;
  return { state, held: { lifted: null, aside: null, sheet: null, more: 0, ki: stands, tally: settings.tally ? table.tally() : null, guess: null, canLook: false, back: looked, ...rest, tips: tips.map((tip, index) => ({ ...tip, at: state.mine[index].state.at })) }, settings, ledger: { ...evening.state, totals, saved: isKept }, isPaid: false, canGuess, waits, note };
}
