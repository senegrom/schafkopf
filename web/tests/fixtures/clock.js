/** The page's clock in the hands of a test: `pass` lets time go by and the timers go off that are due, in their order, and `timers` says how many are
 * set. A promise's turn comes with `settled`. */
export function clockFor(t) {
  let now = 0, last = 0;
  const timers = new Map();
  t.mock.method(globalThis, 'setTimeout', (act, ms) => {
    timers.set(++last, { at: now + ms, act });
    return last;
  });
  t.mock.method(globalThis, 'clearTimeout', id => { timers.delete(id); });
  t.mock.method(performance, 'now', () => now);
  return {
    get now() { return now; },
    get timers() { return timers.size; },
    pass(ms) {
      const end = now + ms;
      for (;;) {
        const [id, timer] = [...timers].filter(([, { at }]) => at <= end).sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
        if (!timer) break;
        now = Math.max(now, timer.at);
        timers.delete(id);
        timer.act();
      }
      now = end;
    },
  };
}

/** Until every promise that can settle has. */
export const settled = () => new Promise(resolve => { setImmediate(resolve); });
