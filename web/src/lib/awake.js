/** Time counted only while the page is awake. A phone suspends the page while
 * the player is in another app, and a timer overdue by then goes off as they
 * come back: it says nothing of a worker or a file. So the clock is looked at
 * every second, and a second that ends this late was spent away. Timers always
 * come a little late, and in a busy page more. */
const AWAY_MS = 5000;

/** Runs `over` once `ms`, whole seconds, have passed with the page awake. They
 * are counted one by one, so that a page away in the middle is seen as well:
 * the whole time then starts again. clearInterval stops it.
 * @param {number} ms @param {() => void} over */
export function deadline(ms, over) {
  let left = ms, due = Date.now() + 1000;
  const timer = setInterval(() => {
    left = Date.now() - due > AWAY_MS ? ms : left - 1000;
    due = Date.now() + 1000;
    if (left > 0) return;
    clearInterval(timer);
    over();
  }, 1000);
  return timer;
}
