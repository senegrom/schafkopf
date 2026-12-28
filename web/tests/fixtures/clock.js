/** The page's clock in the hands of a test: `pass` lets time go by and the timers go off that are due, in their order, and gives back how many did; `timers`
 * says how many are set. A promise's turn comes with `settled`. */
export function clockFor(t) {
  let now = 0, last = 0;
  const timers = new Map(), set = every => (act, ms = 0) => {
    timers.set(++last, { at: now + ms, act, every: every ? ms : 0 });
    return last;
  };
  t.mock.method(globalThis, 'setTimeout', set(false));
  t.mock.method(globalThis, 'setInterval', set(true));
  for (const clear of ['clearTimeout', 'clearInterval']) t.mock.method(globalThis, clear, id => { timers.delete(id); });
  t.mock.method(performance, 'now', () => now);
  t.mock.method(Date, 'now', () => now);
  return {
    get now() { return now; },
    get timers() { return timers.size; },
    pass(ms) {
      const end = now + ms;
      let gone = 0;
      for (;;) {
        const [id, timer] = [...timers].filter(([, { at }]) => at <= end).sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
        if (!timer) break;
        now = Math.max(now, timer.at);
        if (timer.every) timer.at += timer.every;
        else timers.delete(id);
        timer.act();
        gone += 1;
      }
      now = end;
      return gone;
    },
  };
}

/** Until every promise that can settle has. */
export const settled = () => new Promise(resolve => { setImmediate(resolve); });
