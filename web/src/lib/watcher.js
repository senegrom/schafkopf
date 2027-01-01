/** Moves in your place while you watch: with each press the one that the KI would make there, as your tip says it (adviser.js), or one after another by itself. Where the
 * KI has no answer nobody else gives one for it, and the table waits. */
import { moveOf } from './screen.js';

/** @typedef {import('./types.ts').State} State
 * @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').Held} Held
 * @typedef {{ choose(move: number): void, pace: () => import('./types.ts').Settings['pace'] }} Parts */

const NO = 32;
/** So long, in milliseconds, a move of the KI is seen before it is made by itself. */
const SEEN = { flott: 700, normal: 1400, ruhig: 3000 };

export class Watcher {
  /** It goes on by itself. */
  isAuto = false;

  #parts;
  /** The move that waits, and the position for which it is meant. @type {{ at: State['at'], move: number } | null} */
  #ready = null;
  /** The timer, and the position whose move it makes. @type {{ at: State['at'], timer: ReturnType<typeof setTimeout> } | null} */
  #going = null;

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
  }

  /** With every picture, every change of the tip, and as a sheet comes or goes. While something `isHeld` nothing goes on by itself, and after it the move is seen anew.
   * @param {State} state @param {Tip | null} tip @param {boolean} isHeld */
  look(state, tip, isHeld) {
    const move = moveFor(state, tip);
    this.#ready = move === null ? null : { at: state.at, move };
    const goes = this.isAuto && !isHeld && this.#ready !== null && isSeen(state);
    if (this.#going && (!goes || this.#going.at !== state.at)) this.stop();
    if (goes) this.#going ??= { at: state.at, timer: setTimeout(() => this.next(), SEEN[this.#parts.pace()]) };
  }

  /** Makes the move that waits. @returns {boolean} whether there was one */
  next() {
    const ready = this.#ready;
    this.stop();
    if (!ready) return false;
    this.#ready = null;
    this.#parts.choose(ready.move);
    return true;
  }

  /** What was about to go by itself does not. */
  stop() {
    clearTimeout(this.#going?.timer);
    this.#going = null;
  }
}

/** What the KI would do in this position, or the only thing that anybody could; null as long as it has not said it.
 * @param {State} state @param {Tip | null} tip */
function moveFor({ at, choices }, tip) {
  if (tip?.at !== at || !choices.length) return null;
  if (tip.state === 'there') return tip.advice?.move ?? null;
  return tip.missing === 'single' ? choices[0] : null;
}

/** The KI would have passed before, and so has no game to name: only you can go on. @param {State} state @param {Tip | null} tip */
export const hasPassed = ({ at, choices }, tip) => choices.length > 0 && tip?.at === at && tip.missing === 'passed';

/** Whether you are about to make another move than the KI: with a card that you have lifted, or a game that you have picked. Then the next move is not its own. The only card that
 * may go is lifted by the game itself, also where Kontra is asked for beside it.
 * @param {State} state @param {Held} held */
export function isYours(state, held) {
  // A card can also be lifted while something is to be said, where it is no answer.
  const { choices } = state, isLifted = choices.some(move => move === held.lifted) && choices.filter(move => move < NO).length > 1, own = isLifted ? held.lifted : moveOf('name', state, held);
  return own !== null && own !== moveFor(state, held.tip);
}

/** Whether the picture is that of the decision itself: a full trick has to be seen first, and a game that is named before the first card.
 * @param {State} state */
const isSeen = ({ stage, choices }) => stage !== 'full' && !(stage === 'named' && choices.some(move => move < NO));
