/** Pictures of what one can keep count of, at the table and on the sheet behind it: each a deal that was played, up to a card, as the built engine knows it, so that nothing stands here that
 * the page would not say. Only what the KI guesses is made up. `place` 1 is on your left; the seats are the engine's, from the one who leads first. */
import { newsOf } from '../src/lib/counting.js';
import { RULES } from '../src/lib/settings.js';
import { liftedDoes, plays } from '../src/lib/words.de.js';
import { c, cards, facts, made, pictures } from './pictures.js';

const NO = 32, YES = 33, NAME = 34, KONTRA = 57, NOS = [NO, NO, NO, NO];
/** The deal of the other pictures: Resi plays with the Gras-Sau, which Sepp has, and you say Kontra as the first card lies. */
const TWELVE = { seat: 3, hands: ['GO SO EU HU H9 E10 E7 G8', 'HK H7 EA E8 GA G7 SK S7', 'HA EK E9 GK G9 SA S10 S8', 'EO HO GU SU H10 H8 G10 S9'], said: [YES, NO, NO, NO, NAME + 1, ...NOS], after: [NO, NO, NO, KONTRA, ...NOS],
  played: 'GO H7 HA EO G10 G8 GA G9 HK S10 HO H9 S9 HU SK S8 EU EA E9 H8 SO G7 EK SU E10 E8 SA H10' };
/** Sepp plays with the Schellen-Sau, and Resi or Toni has her. */
const OPEN = { seat: 3, hands: ['G10 H9 HA SA E9 EA G8 S7', 'GU GO HK SO H7 SU SK S10', 'E8 E10 HO S9 E7 EU GK S8', 'EK G7 G9 H8 EO GA HU H10'], said: [NO, YES, NO, NO, NAME + 2, ...NOS], played: 'H9 H7 EU EO GA G8 GO GK SO HO' };
/** Toni plays with the Eichel-Sau, and nobody but Resi can have her any more. */
const KNOWN = { seat: 2, hands: ['EU E10 HK S9 G7 G8 GO S10', 'H8 HU HA S7 EK HO H10 SK', 'EO GU GA H7 E7 E8 SU SA', 'E9 GK H9 SO EA G9 G10 S8'], said: [NO, YES, NO, NO, NAME, ...NOS], played: 'E10 EK' };
/** Sepp plays with the Schellen-Sau, which Resi has. Toni has led Schellen with the Acht, and she has to come. */
const COMES = { seat: 3, hands: ['G7 HK SK SA E8 E9 EO H8', 'G9 GO HO SU EA G10 HA S9', 'GU GA H7 H9 EK G8 HU S8', 'GK H10 S7 SO E7 EU E10 S10'], said: [NO, YES, NO, NO, NAME + 2, ...NOS], played: 'EO SU H7 EU HK GO H9 SO HO HU H10 H8 EA EK E7 E8 G9 GA GK G7 S8' };
const SOLO = { seat: 0, hands: ['E9 G8 GK H10 G7 GA H7 H8', 'GO HU HO SU HA S7 S8 SO', 'E7 EU EK EA G9 HK S9 SA', 'EO E10 G10 S10 E8 GU H9 SK'], said: [NO, YES, NO, NO, NAME + 12, ...NOS], played: 'GA S7 G9 G10 GO S9 SK' };
const WENZ = { seat: 1, hands: ['E7 E9 HU SO GO H7 HK H10', 'GK HO S7 S9 E10 G7 H8 SA', 'E8 EK HA SK EO G8 G10 H9', 'EA G9 SU S10 EU GU GA S8'], said: [YES, NO, NO, YES, NO, NAME + 3, ...NOS], played: 'E7 E10 E8 EA EU HU G7 G8 GA GO GK G10 S8 SO SA SK S7 H9 S10 H7 G9 E9' };
/** Your own Eichel-Solo. */
const YOURS = { seat: 2, hands: ['E8 G8 H8 SK GA S7 S9 S10', 'E9 E10 H9 H10 EU GU HU SO', 'EK EA HO HK E7 EO GO SA', 'G7 G9 GK H7 G10 HA S8 SU'], said: [NO, YES, YES, NO, NO, NAME + 9, ...NOS], played: 'GA H9 EO G7 GO SU E8 E9 HO H7 S7 HU' };
const LATE = { seat: 2, hands: ['GA H9 SK SA GK H8 S7 S10', 'G7 HO HK SO EU G8 GU H10', 'E7 G10 HA S9 E9 E10 HU S8', 'E8 EK G9 GO EO EA H7 SU'], said: [NO, YES, NO, NO, NAME + 1, ...NOS], played: 'H9 HK HU GO G9 GA G7 G10 H8 GU HA EO EA S7 HO E7 SO S8 H7 SA EU E9 SU S10 G8' };
/** Hardly anything has been played, and you have a single trump. */
const EARLY = { seat: 0, hands: ['E9 EA EK GK G9 S9 S7 H7', 'EO HO SU HK H8 E10 G10 SA', 'GO EU HU H10 H9 E8 G8 SK', 'SO GU HA GA G7 E7 S10 S8'], said: [NO, YES, NO, NO, NAME + 1, ...NOS], played: 'H7' };

/** The deal as it stands after so many cards, as the engine gives it to the page. */
function at({ seat, hands, said, after = NOS, played }, count, Deal) {
  const all = cards(played).slice(0, count), moves = [...said, ...all.slice(0, 1), ...(all.length ? after : []), ...all.slice(1)];
  return Deal.restore(RULES, seat, hands.flatMap(cards), moves);
}

const COUNT = { tally: true }, TIPS = { tally: true, tips: 'immer', shares: true };
const counted = (deal, count, more = {}) => ({ deal, count, held: {}, settings: COUNT, ...more }), sheet = (deal, count, more = {}) => counted(deal, count, { held: { sheet: 'out' }, ...more });
/** How likely the KI finds a card with each of the three: made up, but fitted to nothing that the engine rules out. */
const parts = named => [0, 1, 2].map(row => Array.from({ length: 32 }, (_, card) => (Object.entries(named).find(([name]) => c(name) === card)?.[1][row] ?? 33.3) / 100));
const guessed = (named, more) => ({ at: 1, state: 'there', missing: null, parts: parts(named), ...more }), none = missing => ({ at: 1, state: 'none', missing, parts: null });
const KI = { canGuess: true, part: 1 }, SAYS = { SO: [71, 18, 11], EU: [66, 24, 10], HU: [52, 48, 0], EA: [21, 58, 21], SA: [8, 27, 65] };

export const COUNTED = {
  tally: counted(TWELVE, 10),
  'tally-lifted': counted(TWELVE, 10, { held: { lifted: c('HO') } }),
  'tally-open': counted(TWELVE, 10, { held: { lifted: c('GU') } }),
  'tally-comes': counted(COMES, 21, { held: { lifted: c('S7') } }),
  'tally-tips': counted(TWELVE, 10, { settings: TIPS, ki: { state: 'ready', part: 1 } }),
  'tally-quiet': counted(TWELVE, 10, { settings: { tally: true, tips: 'warnen' }, held: { lifted: c('GU'), tip: pictures.warn.held.tip } }),
  'tally-warn': counted(TWELVE, 10, { settings: { tally: true, tips: 'warnen' }, held: { lifted: c('H10'), tip: pictures['warn-costs'].held.tip } }),
  'tally-news': counted(TWELVE, 10, { news: 0 }),
  'tally-news-two': counted(LATE, 25, { news: 0 }),
  'tally-full': counted(TWELVE, 12),
  'tally-last': counted(TWELVE, 10, { held: { last: true } }),
  'tally-unknown': counted(OPEN, 10),
  'tally-sau': counted(KNOWN, 2),
  'tally-solo': counted(SOLO, 7),
  'tally-yours': counted(YOURS, 12),
  'tally-wenz': counted(WENZ, 10),
  'tally-won': counted(WENZ, 22),
  'tally-late': counted(LATE, 25),
  'tally-first': counted(EARLY, 1),
  'tally-help': counted(TWELVE, 10, { held: { sheet: 'help' } }),
  out: sheet(TWELVE, 10, KI),
  'out-first': sheet(EARLY, 1, KI),
  'out-unknown': sheet(OPEN, 10),
  'out-sau': sheet(KNOWN, 2),
  'out-solo': sheet(SOLO, 7),
  'out-wenz': sheet(WENZ, 10),
  'out-won': sheet(WENZ, 22),
  'out-late': sheet(LATE, 25, KI),
  'out-guess': sheet(TWELVE, 10, { ...KI, held: { sheet: 'out', guess: guessed(SAYS) } }),
  'out-guess-nothing': sheet(TWELVE, 10, { ...KI, held: { sheet: 'out', guess: guessed({}) } }),
  'out-guess-asked': sheet(TWELVE, 10, { ...KI, held: { sheet: 'out', guess: { ...none(null), state: 'asked' } } }),
  'out-guess-turn': sheet(TWELVE, 9, { ...KI, held: { sheet: 'out', guess: none('turn') } }),
  'out-guess-loading': sheet(TWELVE, 10, { ...KI, part: .41, held: { sheet: 'out', guess: none('loading') } }),
  'out-guess-failed': sheet(TWELVE, 10, { ...KI, held: { sheet: 'out', guess: none('failed') } }),
  'longest-tally': counted(YOURS, 12, { seats: true }),
  // The longest that can be said of a card, beside the longest game.
  'longest-lifted': counted(COMES, 21, { held: { lifted: c('S7') }, words: { bar: plays(1, { kind: 'ruf', suit: 3, tout: false }), stake: '×4', line: liftedDoes(c('S7'), facts('ruffed', 0, { who: [1, 3] })) } }),
};

/** What the page would show there: `Deal` is that of the built engine. `news` is which of all that has become certain with the last card stands in the line. */
export function counts(name, { Deal }) {
  const { deal: dealt, count, held, settings, seats = false, news = null, ...more } = COUNTED[name], deal = at(dealt, count, Deal), view = deal.view(), tally = deal.tally(), choices = deal.choices();
  const before = news === null ? null : at(dealt, count - 1, Deal), told = before && newsOf(before.tally(), tally, before.view())[news], isFull = view.trick === null && view.last !== null && held.last !== true && count % 4 === 0;
  const FAR = '−1.340', shown = made({ stage: isFull ? 'full' : 'play', view, choices: isFull ? [] : choices, settings,
    held: { ...held, tally, news: told ?? null, does: held.lifted === undefined ? null : deal.facts(held.lifted, true), ...held.guess && { guess: held.guess } }, ...more,
    ...seats && { seats: [{ total: FAR, won: 8 }, ...[1, 2, 3].map(() => ({ tag: 'spielt mit', won: 8 }))] } });
  before?.free();
  deal.free();
  return shown;
}
