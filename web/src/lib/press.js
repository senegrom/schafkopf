/** What a press means: on the hand that of a finger, a mouse or a key, and on every button whether it was meant for it. The page says where the
 * finger is and which card is under it, and draws what comes of it. */

/** A finger that moves less than this holds still. */
const STILL = 12;
/** A card pushed up as far as this, and let go, is played. */
const STROKE = 40;
/** The card under a finger that has slid off the cards. */
const NONE = -1;
/** New buttons take no press for so long that comes as close upon another. A double tap may be a little slower than followsPress counts. */
const SETTLING = 400;
/** Whoever taps on the table to get on does so every half a second or so. */
const TAPPING = 800;

/** `again`: letting go of the card plays it, since it was lifted before the finger came or needs no second touch.
 * @typedef {import('./types.ts').Press & { again?: boolean }} Touch
 * `card` is the one under the finger, if any; with the key Enter the one that has focus.
 * @typedef {{ type: 'down' | 'move' | 'up' | 'cancel' | 'key', card?: number, x: number, y: number, mouse: boolean, key?: string }} Pressed
 * `open` holds the cards that may be played, none while it is not your turn; `turn` changes with every turn. `warns`: you are to be warned between the two touches, so there have to be two, of a mouse too.
 * @typedef {{ cards: number[], open: number[], twice: boolean, turn: number, warns?: boolean }} Hand */

const isClosed = (/** @type {Hand} */ hand, /** @type {number} */ card) => hand.open.length > 0 && !hand.open.includes(card);

/** A finger lifts the card it touches, and sliding sideways moves the lift. What is lifted goes at the second touch, or pushed up and let go in one
 * stroke. A mouse plays with one click, and so does a finger if `twice` is off; but not where you are to be warned. A touch from before the turn plays nothing.
 * @param {Touch} now
 * @param {Pressed} event
 * @param {Hand} hand
 * @returns {{ now: Touch, play?: number, closed?: number }} `closed`: a card that may not go, for the line to say why */
export function press(now, event, hand) {
  switch (event.type) {
    case 'key': return pressKey(now, event, hand);
    case 'down': return { now: begin(now, event, hand) };
    case 'move': return { now: slides(now, event) ? touch(now, event, hand, false) : now };
    case 'up': return letGo(now, event, hand);
    default: return { now: { ...now, down: null } };
  }
}

/** A finger comes down. Beside the cards it is no touch of theirs.
 * @param {Touch} now @param {Pressed} event @param {Hand} hand */
function begin(now, event, hand) {
  if (event.card === undefined) return { ...now, down: null };
  return touch({ ...now, turn: hand.turn }, event, hand, !hand.warns && (event.mouse || !hand.twice) || event.card === now.lifted);
}

/** The finger comes to a card. One that may not go is not lifted, and cannot be pushed up.
 * @param {Touch} now @param {Pressed} event @param {Hand} hand @param {boolean} again */
function touch(now, { card = NONE, x, y }, hand, again) {
  return card === NONE || isClosed(hand, card) ? { ...now, down: card, x, y: -Infinity, again } : { ...now, lifted: card, down: card, x, y, again };
}

/** Whether the finger has come to another card. On its way up it stays with the one it pushes; but a thumb that slides sideways rises as it turns, so it
 * is the direction that tells, not the height.
 * @param {Touch} now @param {Pressed} event */
function slides(now, { card = NONE, x, y }) {
  const across = Math.abs(x - now.x);
  return now.down !== null && card !== now.down && across > STILL && now.y - y <= Math.max(STILL, across * 2 / 3);
}

/** @param {Touch} now @param {Pressed} event @param {Hand} hand
 * @returns {ReturnType<typeof press>} */
function letGo(now, event, hand) {
  const card = now.down, after = { ...now, down: null };
  if (card === null || card === NONE || now.turn !== hand.turn || !hand.open.length) return { now: after };
  if (isClosed(hand, card)) return { now: after, closed: card };
  const up = now.y - event.y, plays = up >= STROKE || (now.again && Math.abs(up) <= STILL);
  return plays ? { now: { ...after, lifted: null }, play: card } : { now: after };
}

/** 1 to 8 and the arrows lift a card, the same number or Enter plays it.
 * @param {Touch} now @param {Pressed} event @param {Hand} hand
 * @returns {ReturnType<typeof press>} */
function pressKey(now, { key = '', card }, hand) {
  if (key === 'ArrowLeft' || key === 'ArrowRight') return { now: { ...now, lifted: beside(now.lifted, key === 'ArrowLeft' ? -1 : 1, hand) } };
  const meant = key === 'Enter' ? card ?? now.lifted : hand.cards[Number(key) - 1];
  if (meant === undefined || meant === null) return { now };
  if (isClosed(hand, meant)) return { now, closed: meant };
  const plays = hand.open.length > 0 && (meant === now.lifted || (meant === card && !hand.twice && !hand.warns));
  return plays ? { now: { ...now, lifted: null }, play: meant } : { now: { ...now, lifted: meant } };
}

/** The next card on this side that may go.
 * @param {number | null} lifted @param {number} step @param {Hand} hand */
function beside(lifted, step, hand) {
  const cards = hand.cards.filter(card => !isClosed(hand, card)), at = cards.findIndex(card => card === lifted);
  return (at < 0 ? cards.at(step < 0 ? -1 : 0) : cards[at + step]) ?? lifted;
}

/** The card that stands lifted once the hand or the turn has changed: the only one that may go, and else the one lifted before, if it still may.
 * @param {number | null} lifted @param {{ cards: number[], open: number[] }} hand */
export function stillLifted(lifted, { cards, open }) {
  if (open.length === 1) return open[0];
  return lifted !== null && cards.includes(lifted) && (!open.length || open.includes(lifted)) ? lifted : null;
}

/** Whether a button's click came from the keyboard, Enter or Space on the focused button, rather than from a mouse, a finger or a pen: a click's detail
 * is its count, and the click a browser makes for a key counts none. */
export const pressedByKeyboard = (/** @type {MouseEvent} */ event) => event?.detail === 0;

/** Whether a click is the second or a later one of a multiple click. What a press brings may stand under the finger at once, and the rest of a double
 * tap would press that too. Safari on an iPhone counts every tap as one, so a press close upon another is its second whatever its count (followsPress).
 * @param {MouseEvent} event */
export const repeatedClick = event => (event?.detail ?? 0) > 1 || seconds.has(event);

/** Whether a press comes upon `last`, the press before it, as the second of a double tap does: within a third of a second and a finger's width.
 * @param {{ timeStamp: number, clientX: number, clientY: number } | null} last @param {MouseEvent} event */
export const followsPress = (last, event) => last !== null && event.detail > 0 && event.timeStamp - last.timeStamp <= 350
  && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) <= 24;

/** @type {WeakSet<MouseEvent>} */
const seconds = new WeakSet();
/** The last press that counted. One that was held back holds back no other, or somebody who taps on would never be heard.
 * @type {{ timeStamp: number, clientX: number, clientY: number } | null} */
let lastPress = null;
/** How long before a press the one before it came, whatever that did. @type {WeakMap<MouseEvent, number>} */
const gaps = new WeakMap();
let before = -Infinity;
globalThis.window?.addEventListener?.('click', event => {
  gaps.set(event, event.timeStamp - before);
  before = event.timeStamp;
  if (!event.detail) return;
  if (followsPress(lastPress, event)) {
    seconds.add(event);
    return;
  }
  const { timeStamp, clientX, clientY } = event;
  lastPress = { timeStamp, clientX, clientY };
}, true);

/** Whether a press on something that came at `since` may have been meant for what stood there before: it comes close upon both the change and the press
 * before it. Whoever has made up his mind may press at once, unless what was there is pressed by itself too (`always`).
 * @param {MouseEvent} event @param {number} since */
export const cameTooSoon = (event, since, always = false) => event.timeStamp - since < SETTLING && (always || (gaps.get(event) ?? Infinity) < SETTLING);

/** Whether a press on something that came at `since` where the bare table was may still have been meant for that: `tapped` is when somebody last pressed the
 * table to get on.
 * @param {MouseEvent} event @param {number} since @param {number} tapped */
export const isForTheTable = (event, since, tapped) => Math.max(event.timeStamp - since, event.timeStamp - tapped) < TAPPING;

/** `act` for each press but the second of a double one.
 * @template {MouseEvent} E
 * @param {(event: E) => void} act @returns {(event: E) => void} */
export const onePress = act => event => { if (!repeatedClick(event)) act(event); };

/** Whether a keydown is Enter held down on something that Enter presses. Enter presses at every repeat, and what takes the place of a pressed button
 * would be pressed in turn, so the page cancels these.
 * @param {KeyboardEvent} event */
export function heldPress(event) {
  if (!event?.repeat || event.key !== 'Enter') return false;
  const target = /** @type {Element | null} */ (event.target);
  return Boolean(target?.closest?.('button, summary, a[href], [role="button"]'));
}

/** The digit a keydown means, or null: the one it types, with Shift too, where French, Belgian, Czech and Slovak keyboards have their digits; and else,
 * without Shift, the one whose place in the row above the letters it has, where those keyboards type a sign. Never by a place on the number pad, whose
 * keys move the page while Num Lock is off.
 * @param {KeyboardEvent} event */
export function digitOf(event) {
  if (/^[0-9]$/.test(event.key ?? '')) return event.key;
  return event.shiftKey ? null : /^Digit([0-9])$/.exec(event.code ?? '')?.[1] ?? null;
}
