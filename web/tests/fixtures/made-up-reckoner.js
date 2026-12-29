/** The reckoner as types.ts has it, made up: a question waits until the test has it answered, or has its answer at once from what the test says to it. */

const no = missing => Object.assign(new Error(`no answer: ${missing}`), { missing });

/** Counting that leaves every card as the network has it. */
export const leaves = ({ order: [card, second = null] }) => ({ card, second });

export class MadeUpReckoner {
  /** Every question that came, in its order, and how often it was woken. */
  asked = []; woken = 0;

  /** @param says what it answers at once to a question about a card; one about a deal that is over always waits */
  constructor(says = null) { this.says = says; }

  /** The questions that wait for an answer. */
  get left() { return this.asked.filter(({ isOver }) => !isOver); }

  wake() { this.woken += 1; }
  best(position, order, hands, { rank, signal }) { return this.#ask({ position, order, hands, rank, signal }); }
  reached(kept, step, signal) { return this.#ask({ kept, step, rank: 2, signal }); }

  /** `say` answers, and `fail` with the reason why there is no answer. */
  #ask(what) {
    if (what.signal.aborted) return Promise.reject(no('dropped'));
    return new Promise((resolve, reject) => {
      const answer = then => value => { question.isOver = question.isAnswered = true; then(value); };
      const question = { ...what, isOver: false, isAnswered: false, say: answer(resolve), fail: answer(missing => reject(no(missing))) };
      what.signal.addEventListener('abort', () => { question.isOver = true; reject(no('dropped')); });
      this.asked.push(question);
      if (this.says && what.order) question.say(this.says(question));
    });
  }
}
