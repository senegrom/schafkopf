/** A page's clock where a phone may suspend it, its player in another app
 * (`away`): the clock goes on meanwhile, and as the page is back each timer
 * overdue goes off once, the beats it missed let go, as browsers have it.
 * `pass` is time awake, and each timer then goes off `late` ms after it was
 * due. With it the page's own awake.js, on that clock. */
import { loadModule } from './load-module.js';

export function suspendable({ late = 0 } = {}) {
  let now = 0, last = 0;
  const timers = new Map();
  const ring = () => { for (const timer of timers.values()) if (timer.at + late <= now) { timer.at = now + timer.every; timer.fn(); } };
  const { deadline } = loadModule('awake.js', { Date: { now: () => now }, clearInterval: id => { timers.delete(id); },
    setInterval: (fn, every) => { timers.set(++last, { at: now + every, every, fn }); return last; } }, ['deadline']);
  return { deadline,
    pass(ms) { for (const end = now + ms; now < end;) { now += Math.min(40, end - now); ring(); } },
    away(ms) { now += ms; ring(); } };
}
