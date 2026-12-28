/** A worker that is made up, for the tests of whoever asks the network. */

/** The highest open move, and one that is closed. */
export const last = open => open.lastIndexOf(1), closed = open => open.indexOf(0);

/** It says `loads` once it is told what to load, by `name`. Like the real one it answers one question after another: each takes `ms`, and `rate` chooses of its open moves
 * the one that is rated highest, for which it has the planes too, or is an Error, or null for silence. As the large network it says of the other hands the number of the
 * question, again and again. `asked` counts what has reached it, and `questions` holds it. */
export class MadeUpWorker {
  questions = []; hasEnded = false; free = 0; name = null;
  constructor({ ms = 40, rate = last, loads = [{ ready: true }] } = {}) { Object.assign(this, { ms, rate, loads }); }
  get asked() { return this.questions.length; }
  postMessage(message, transfer = []) {
    const { id, files, name, planes, mask } = structuredClone(message, { transfer });
    if (files) { this.name = name; queueMicrotask(() => { for (const said of this.loads) this.say(said); }); return; }
    this.questions.push({ id, planes, mask });
    const open = [...mask], move = this.rate(open, planes);
    this.free = Math.max(Date.now(), this.free) + this.ms;
    if (move === null) return;
    const answer = move instanceof Error ? { id, error: move.message } : { id, ratings: Float32Array.from(open, (can, other) => (other === move ? 1 : can && open[move] ? 0 : -Infinity)), hands: this.name === 'large' ? new Float32Array(96).fill(id) : null };
    setTimeout(() => this.say(answer), this.free - Date.now());
  }
  say(data) { if (!this.hasEnded) this.onmessage({ data }); }
  terminate() { this.hasEnded = true; }
}
