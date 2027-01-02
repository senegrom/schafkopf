/** Pictures of the side table: a deal once more from one of your decisions on, and the KI that plays for you. They are made of those of your own table, and drawn by the
 * page's own SideScreen, which says itself what stands there. */
import { counts } from './counts.js';
import { noTip, pictures } from './pictures.js';

const READY = { state: 'ready', part: 1 }, FAR = [-1340, -1340, 2020, 660];

/** One of the other pictures at the side table. */
function side(name, { then = null, watch = null, held = {}, now = {} }, shown = pictures[name]) {
  const { state, held: before, hand, settings, network, canGuess, part } = shown;
  return { guess: before.guess, canGuess, part, side: { now: { ...state, ...now }, held: { ...before, decided: false, waits: false, ...held }, hand: now.view ?? hand, round: 1, then, watch }, settings, network, ki: watch?.ki ?? READY };
}
/** A deal once more that was `paid` so much then, with so many Augen. */
const again = (name, { paid = -40, points = 52, isThrown = false, ...more } = {}) => side(name, { ...more, then: { paid, isThrown, points } });
const watch = (name, { isAuto = false, isReady = true, ki = READY, ...more } = {}) => side(name, { ...more, watch: { isAuto, isReady, ki } });
/** The KI is not there yet, or not any more. */
const without = ki => watch('dealt', { isReady: false, ki, held: { tip: noTip('turn') } }), LOADING = { state: 'loading', part: .41 }, FAILED = { state: 'failed', part: 0 };

/** No clock runs there for your own Kontra. */
const ALL_THE_TIME = { now: { window: null, stands: false } };
/** A card that may go, and is not that of the KI. */
const { state: third, held: { tip: its } } = pictures['tip-lifted'], OTHER = third.choices.find(card => card !== its.advice.move);
/** Here the Schellen-Sau was led, and you have a single card beside seven trumps, which the game itself lifts. */
const { state: { view: asked } } = pictures['tip-kontra-card'];

export const SIDE = {
  again: again('turn'),
  'again-dealt': again('dealt'),
  'again-lifted': again('lifted'),
  'again-tip': again('tip-shares'),
  'again-warn': again('warn-costs'),
  'again-kontra': again('named', ALL_THE_TIME),
  'again-last': again('last'),
  'again-thrown': again('thrown', { paid: -60 }),
  'again-thrown-warn': again('warn-thrown', { paid: -60 }),
  'again-bill': again('bill'),
  'again-bill-lost': again('bill-lost', { paid: 20, points: 72 }),
  'again-bill-thrown': again('bill-lost', { paid: 0, points: null, isThrown: true }),
  'again-bill-tout': again('bill-tout', { paid: 140, points: null }),
  'again-bill-open': again('bill-lost', { held: { part: 2 } }),
  'again-tricks': again('tricks'),
  'longest-again-bill': again('longest-bill', { paid: -2520, points: 119 }),

  watch: watch('tip-shares'),
  'watch-auto': watch('tip-shares', { isAuto: true }),
  'watch-asked': watch('tip-asked'),
  'watch-others': watch('tip-turn'),
  'watch-full': watch('full', { held: { tip: noTip('turn') } }),
  'watch-lifted': watch('tip-lifted'),
  'watch-lifted-other': watch('tip-lifted', { held: { lifted: OTHER } }),
  'watch-single': watch('tip-single'),
  'watch-counted': watch('tip-counted'),
  'watch-last': watch('last'),
  'watch-say': watch('tip-say'),
  'watch-name': watch('tip-name'),
  'watch-name-tout': watch('tip-name-tout'),
  'watch-kontra': watch('tip-kontra', ALL_THE_TIME),
  'watch-kontra-card': watch('tip-kontra-card'),
  'watch-kontra-single': watch('tip-kontra-card', { now: { view: { ...asked, hand: [...asked.hand.slice(0, 6), 16, 26], gap: 7, trick: { ...asked.trick, cards: [null, null, null, 31] } }, choices: [32, 57, 26] }, held: { lifted: 26 } }),
  'watch-passed': watch('tip-passed', { held: { why: null } }),
  'watch-late': watch('tip-late', { held: { why: null } }),
  'watch-loading': without(LOADING),
  'watch-failed': without(FAILED),
  'watch-more': watch('more'),
  'watch-bill': watch('bill'),
  'watch-tricks': watch('tricks'),
  'longest-watch': watch('longest-tip-named', { now: { window: null, totals: FAR }, held: { tip: noTip('turn') } }),
  'longest-watch-say': watch('longest-tip-say', { now: { totals: FAR } }),
};

/** What one can keep count of there comes from the built engine, as for one's own table (counts.js): each with that picture, and the way it is at the side table. */
const COUNTS = {
  'again-tally': ['tally', { then: { paid: -40, isThrown: false, points: 52 } }],
  'watch-tally': ['tally-tips', { watch: { isAuto: false, isReady: true, ki: READY }, held: { tip: pictures['tip-shares'].held.tip } }],
  'watch-tally-full': ['tally-full', { watch: { isAuto: true, isReady: true, ki: READY }, held: { tip: noTip('turn') } }],
  'watch-out': ['out', { watch: { isAuto: false, isReady: true, ki: READY }, held: { tip: pictures['tip-shares'].held.tip } }],
};
/** All of them by their names, and what the page would show there with this engine. */
export const SIDES = [...Object.keys(SIDE), ...Object.keys(COUNTS)];
export const sideOf = (name, built) => SIDE[name] ?? side(null, COUNTS[name][1], counts(COUNTS[name][0], built));
