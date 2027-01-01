/** What is drawn of the side table: the picture of any table (screen.js), with what is said there of a deal once more, or of the KI that plays for you. */
import { OFFERS, show } from './screen.js';
import { hasPassed, isYours } from './watcher.js';
import { backThen, DONE, EXERCISE, noMove, ONCE_MORE, WATCHING } from './words.de.js';

/** @typedef {import('./types.ts').SideState} SideState
 * @typedef {import('./types.ts').Picture} Picture
 * @typedef {import('./types.ts').Settings} Settings
 * @typedef {import('./types.ts').Button} Button */

/** What your side had in the end of a deal that you look back at, in Augen: null in a Tout and in a Sie, where none are counted, and where the deal was thrown in.
 * @param {Pick<import('./types.ts').Reviewed, 'over' | 'bill'>} reviewed */
export const pointsOf = ({ over: { game }, bill }) => (bill?.points && bill.side && game && !game.tout && game.kind !== 'sie' ? bill.points[bill.side.includes(0) ? 0 : 1] : null);

/** Why the KI is still to come, or will not by itself. */
const LOST = ['failed', 'off', 'late', 'broken'];

/** @param {string} id @param {string} words @returns {Button} */
const button = (id, words) => ({ id, words, small: '', faint: false });

/** What is set at the side table. Whoever watches sees every tip with its shares, whatever he has chosen for his own table, and so is never warned.
 * @param {Pick<SideState, 'watch'>} side @param {Omit<Settings, 'rules'>} settings @returns {Omit<Settings, 'rules'>} */
export const settingsOf = ({ watch }, settings) => ({ ...settings, offered: OFFERS, offeredIn: null, ...(watch && { tips: 'immer', shares: true }) });

/** @param {SideState} side @param {Omit<Settings, 'rules'>} settings @returns {Picture} */
export function pictureOf(side, settings) {
  const { now, held, then, watch } = side, picture = show(now, held, settingsOf(side, settings));
  if (watch) return { ...picture, ask: null, line: lineOf(now, held, watch, picture.line), tip: watch.isAuto ? '' : picture.tip };
  // Nobody has anything here, and what this deal brings is not added to anything.
  const seats = picture.seats.map(seat => ({ ...seat, total: '' }));
  if (now.stage !== 'thrown' || !then) return { ...picture, seats };
  // There is no bill for it, so the ways on from there are at the table. And it has no Augen beside which those of then would say something.
  return { ...picture, seats, line: `${EXERCISE}. ${backThen({ ...then, points: null })}`, left: button('again', ONCE_MORE), right: button('done', DONE), wide: false };
}

/** Why there is no move of the KI, as long as that is so; a question; and that the KI plays, where the line would tell you to.
 * @param {SideState['now']} now @param {SideState['held']} held @param {NonNullable<SideState['watch']>} watch @param {string} line */
function lineOf({ stage, view, choices }, held, { isReady, ki }, line) {
  if (held.why || held.last || held.tally && held.news) return line;
  const missing = missingOf({ choices, held, isReady, ki });
  if (missing) return noMove({ missing, part: ki.part });
  const cards = choices.filter(move => move < 32), isYours = stage === 'play' && view.phase === 'play' && cards.length > 0, isLifted = held.lifted !== null && cards.length > 1;
  return !line || isYours && !isLifted ? WATCHING : line;
}

/** @param {{ choices: number[], held: SideState['held'], isReady: boolean, ki: import('./types.ts').NetworkStatus }} stands @returns {import('./types.ts').NoTip['missing'] | null} */
function missingOf({ choices, held: { tip }, isReady, ki }) {
  if (!isReady) return ki.state === 'ready' ? null : ki.state;
  if (!choices.length || tip?.state !== 'none') return null;
  return tip.missing === 'single' || tip.missing === 'turn' || tip.missing === 'dropped' ? null : tip.missing;
}

/** What can be pressed while the KI plays: something `isLost` that only another try may bring. Over the last trick nothing goes on; nor where the KI would have passed, or while you hold
 * a move of your own, which going on by itself puts down.
 * @param {SideState} side @returns {import('./types.ts').Controls | null} */
export function controlsOf({ now, held, watch }) {
  if (!watch) return null;
  const { isAuto, isReady, ki } = watch, missing = missingOf({ choices: now.choices, held, isReady, ki });
  const canGo = isReady && !held.last && !hasPassed(now, held.tip);
  return { isAuto, canRun: isReady && isAuto || canGo, canStep: canGo && !isYours(now, held), hasMore: held.tip?.at === now.at && held.tip.state === 'there' && !held.last, isLost: missing !== null && LOST.includes(missing) };
}

/** Whether it goes on without a touch, so that the phone may not go dark over it: not where it waits for you, at the bill, under a sheet or over the last trick, nor where the KI is not there.
 * @param {SideState} side */
export const goesOn = side => { const { isAuto, canStep, isLost } = controlsOf(side) ?? {}; return isAuto === true && canStep === true && !isLost && side.held.sheet === null; };

/** The button for a tip, or for what stands behind it, that a key can press there. @param {SideState} side @param {Omit<Settings, 'rules'>} settings */
export const askedBy = (side, settings) => (side.watch ? controlsOf(side)?.hasMore ? 'more' : null : pictureOf(side, settings).ask?.id);
