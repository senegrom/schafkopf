/** Who the KI thinks has which card, asked for once somebody wants to know it. It is asked by nothing but what you know, as for a tip, and so only while it is your turn; and what
 * it says is fitted to what is certain (reading.js). */
import { likely } from './reading.js';

/** @typedef {import('./types.ts').Guess} Guess
 * @typedef {import('./types.ts').Tally} Tally
 * `network` is the large one, `status` how it stands with it, and `onChange` is told of each change; null once nobody wants to know it any more.
 * @typedef {{ network: Pick<import('./types.ts').NetworkClient, 'answer'>, status: () => import('./types.ts').NetworkStatus, onChange: (guess: Guess | null) => void }} Parts */

export class Guesser {
  #parts;
  /** What is wanted, for one position. `asked` is null where it is not your turn. @type {{ at: number, asked: import('./types.ts').Question | null, tally: Tally, players: import('./types.ts').Settings['opponent'] } | null} */
  #wanted = null;
  /** @type {AbortController | null} */
  #abort = null;
  /** @type {Guess | null} */
  #guess = null;

  /** @param {Parts} parts */
  constructor(parts) {
    this.#parts = parts;
  }

  /** Somebody wants to know it, of this position, against these `players`.
   * @param {{ at: number, asked: import('./types.ts').Question | null, tally: Tally, players: import('./types.ts').Settings['opponent'] }} wanted */
  want(wanted) {
    this.drop();
    this.#wanted = wanted;
    this.look();
  }

  /** To be called when it stands otherwise with the network, which may only have to be loaded from the device. */
  look() {
    const wanted = this.#wanted, { state } = this.#parts.status();
    if (!wanted || this.#abort || this.#guess?.parts) return;
    if (!wanted.asked) return this.#tell('none', 'turn');
    if (state !== 'ready') return this.#tell('none', state);
    const { signal } = this.#abort = new AbortController(), { tally, players } = wanted;
    this.#tell('asked');
    this.#parts.network.answer(wanted.asked, { rank: 1, signal }).then(({ hands }) => {
      if (signal.aborted) return;
      this.#abort = null;
      if (hands) this.#tell('there', null, likely(hands, tally, players)); else this.#tell('none', 'broken');
    }, error => {
      if (signal.aborted) return;
      this.#abort = null;
      this.#wanted = null;
      this.#tell('none', error?.missing && error.missing !== 'dropped' ? error.missing : 'broken');
    });
  }

  /** Nobody wants to know it any more. */
  drop() {
    this.#abort?.abort();
    this.#abort = this.#wanted = null;
    if (!this.#guess) return;
    this.#guess = null;
    this.#parts.onChange(null);
  }

  /** @param {Guess['state']} state @param {Guess['missing']} missing @param {Guess['parts']} parts */
  #tell(state, missing = null, parts = null) {
    if (state === this.#guess?.state && missing === this.#guess.missing) return;
    this.#guess = { at: this.#wanted?.at ?? this.#guess?.at ?? -1, state, missing, parts };
    this.#parts.onChange(this.#guess);
  }
}
