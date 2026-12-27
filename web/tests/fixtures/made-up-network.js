/** The network's client as types.ts has it, made up: it stands as the test says, and a question waits until the test has it answered. */

const no = missing => Object.assign(new Error(`no answer: ${missing}`), { missing });

/** What the network would say of each move for it to be so much for these: closed moves are minus infinity, and the open ones that are not named next to
 * nothing. */
export const rated = (mask, parts) => Float32Array.from(mask, (isOpen, move) => (isOpen ? Math.log(parts[move] ?? 1e-6) : -Infinity));

export class MadeUpNetwork {
  status;
  /** Every question that came, in its order. */
  asked = [];
  /** Is told of every change, as the page is. */
  onStatus = () => {};

  constructor(state = 'ready') { this.status = { state, part: Number(state === 'ready') }; }

  /** The questions that nobody has answered yet. */
  get left() { return this.asked.filter(({ isOver }) => !isOver); }

  /** How it stands from now on. Where it is not ready, nobody gets an answer any more. */
  stand(state, part = Number(state === 'ready')) {
    this.status = { state, part };
    if (state !== 'ready') for (const question of this.left) question.fail(state);
    this.onStatus(this.status);
  }

  /** `say` answers with so much for each of these moves, and `fail` with the reason why there is no answer. */
  ratings(asked, { rank, signal }) {
    const { state } = this.status;
    if (state !== 'ready' || signal.aborted) return Promise.reject(no(signal.aborted ? 'dropped' : state));
    // The question goes to a worker with all it holds, and leaves nothing here.
    const { mask } = structuredClone(asked, { transfer: [asked.planes.buffer, asked.mask.buffer] });
    return new Promise((resolve, reject) => {
      const end = then => value => { question.isOver = true; then(value); };
      const question = { rank, signal, open: [...mask.keys()].filter(move => mask[move]), isOver: false,
        say: end(parts => resolve(rated(mask, parts))), fail: end(missing => reject(missing instanceof Error ? missing : no(missing))) };
      signal.addEventListener('abort', () => { if (!question.isOver) question.fail('dropped'); });
      this.asked.push(question);
    });
  }
}
