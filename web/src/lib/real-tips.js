/** Your tips at a real table. There can be more than one thing at a time that you have to decide, the card that is asked for and a Kontra beside it, so each has an adviser of its own
 * (adviser.js), who is given the engine's `Real` in place of the deal: what he says is what the strong opponents would do there. The card is asked for first. */
import { Adviser } from './adviser.js';

/** @typedef {import('./types.ts').Tip} Tip
 * @typedef {import('./types.ts').State} State
 * @typedef {Omit<ConstructorParameters<typeof Adviser>[0], 'when' | 'onChange'>} Parts */

/** What is asked, and at most two words beside it: a Re, and that your game shall be a Tout. */
const AT_ONCE = 3;
/** Where nothing is asked of you. @type {State} */
const NOTHING = { stage: 'play', view: /** @type {any} */ ({ phase: 'over' }), choices: [], bill: null, deal: 0, totals: [], window: null, stands: false, anew: false, at: -1 };

export class RealTips {
  /** One for each of your decisions, in their order (`RealState.mine`); null where there is none, and all of them while tips are off. @type {(Tip | null)[]} */
  tips = Array(AT_ONCE).fill(null);
  #advisers;

  /** `isOn` says whether there shall be tips here, and `onChange` is told of each.
   * @param {Parts & { isOn: () => boolean, onChange(tips: (Tip | null)[]): void }} parts */
  constructor({ isOn, onChange, ...parts }) {
    this.#advisers = this.tips.map((_, index) => {
      /** @type {{ at: number, table: import('./types.ts').RealTable | null }} */
      const asked = { at: -1, table: null };
      const adviser = new Adviser({ ...parts, when: () => (isOn() ? 'immer' : 'aus'), onChange: tip => {
        this.tips = this.tips.map((other, at) => (at === index ? tip : other));
        onChange(this.tips);
      } });
      // Nobody waits here, so there is no time for Kontra that a tip could stop, and no record that says there was one.
      const session = { peek: (/** @type {(seen: any) => any} */ read) => asked.table?.peek(asked.at, read) ?? null, hold() {}, tipped() {} };
      return { adviser, look(/** @type {State} */ state, /** @type {import('./types.ts').RealTable} */ table) {
        [asked.at, asked.table] = [state.at, table];
        adviser.look(state, session);
      } };
    });
  }

  /** With every picture, and when the choice or the network has changed.
   * @param {import('./types.ts').RealTable} table */
  look(table) {
    this.#advisers.forEach(({ look }, index) => look(table.state.mine[index]?.state ?? NOTHING, table));
  }

  /** Asks once more for what came too late.
   * @param {number} index */
  want(index) {
    this.#advisers[index].adviser.want();
  }

  /** Nobody is at this table any more. */
  drop() {
    for (const { adviser } of this.#advisers) adviser.drop();
  }
}
