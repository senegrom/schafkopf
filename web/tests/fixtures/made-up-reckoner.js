/** The reckoner as types.ts has it, made up: a question waits until the test has it answered, or has its answer at once from what the test says to it. */

const no = missing => Object.assign(new Error(`no answer: ${missing}`), { missing });

/** Counting that leaves every card as the network has it. */
export const leaves = ({ order: [card, second = null] }) => ({ card, second });
/** And for which it makes no difference which of them goes. */
const levels = ({ order: [, ...others] }) => others.map(card => ({ card, less: 0, error: 0 }));

export class MadeUpReckoner {
  /** Every question that came, in its order, and how often it was woken. */
  asked = []; woken = 0;

  /** @param says what it answers at once to a question about a card, and @param weighs how much less the others would have brought; what the cards of a deal that is over come to always waits */
  constructor(says = null, weighs = says && levels) { Object.assign(this, { says, weighs }); }

  /** The questions that wait for an answer. */
  get left() { return this.asked.filter(({ isOver }) => !isOver); }

  wake() { this.woken += 1; }
  best(position, order, hands, { rank, signal }) { return this.#ask({ position, order, hands, rank, signal }); }
  apart(position, order, hands, { rank, signal }) { return this.#ask({ position, order, hands, rank, signal, isApart: true }); }
  reached(kept, step, signal) { return this.#ask({ kept, step, rank: 2, signal }); }

  /** `say` answers, and `fail` with the reason why there is no answer. */
  #ask(what) {
    if (what.signal.aborted) return Promise.reject(no('dropped'));
    return new Promise((resolve, reject) => {
      const answer = then => value => { question.isOver = question.isAnswered = true; then(value); };
      const question = { ...what, isOver: false, isAnswered: false, say: answer(resolve), fail: answer(missing => reject(no(missing))) };
      what.signal.addEventListener('abort', () => { question.isOver = true; reject(no('dropped')); });
      this.asked.push(question);
      const says = what.isApart ? this.weighs : what.order && this.says;
      if (says) question.say(says(question));
    });
  }
}
