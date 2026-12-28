/** The reckoner as types.ts has it, made up: a question waits until the test has it answered. */
export class MadeUpReckoner {
  /** Every question that came, in its order. */
  asked = [];

  /** The questions that wait for an answer. */
  get left() { return this.asked.filter(({ isOver }) => !isOver); }

  /** `say` answers with what the cards come to, or with null, and `fail` with none at all. */
  reached(kept, step, signal) {
    return new Promise((resolve, reject) => {
      const answer = then => value => { question.isOver = true; then(value); }, fail = answer(why => reject(new Error(why)));
      const question = { kept, step, signal, isOver: false, say: answer(resolve), fail };
      this.asked.push(question);
      if (signal.aborted) fail('nobody needs it');
      else signal.addEventListener('abort', () => { if (!question.isOver) fail('nobody needs it any more'); });
    });
  }
}
