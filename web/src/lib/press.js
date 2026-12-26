/** Whether a click is the second or a later one of a multiple click. */
export function repeatedClick(event) {
  return (event?.detail ?? 0) > 1 || seconds.has(event);
}

/** Whether a press comes upon `last`, the press before it, as the second of a double tap does: within a third of a second and a finger's width. */
export function followsPress(last, event) {
  return Boolean(last) && event.detail > 0 && event.timeStamp - last.timeStamp <= 350
    && Math.hypot(event.clientX - last.clientX, event.clientY - last.clientY) <= 24;
}
const seconds = new WeakSet();
let lastPress = null;
globalThis.window?.addEventListener?.('click', event => {
  if (!event.detail) return;
  if (followsPress(lastPress, event)) seconds.add(event);
  const { timeStamp, clientX, clientY } = event;
  lastPress = { timeStamp, clientX, clientY };
}, true);

export const onePress = act => event => { if (!repeatedClick(event)) act(event); };

export function digitOf(event) {
  if (/^[0-9]$/.test(event.key ?? '')) return event.key;
  return event.shiftKey ? null : /^Digit([0-9])$/.exec(event.code ?? '')?.[1] ?? null;
}

/** What a touch, a click or a key on the hand means. */
export function press(now, event, { cards, open, twice, turn }) {
  const card = event.card ?? null, plays = c => (open.includes(c) ? { play: c } : open.length ? { closed: c } : {});
  if (event.type === 'key') {
    const at = cards.indexOf(now.lifted);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const next = event.key === 'ArrowRight' ? at + 1 : at < 0 ? cards.length - 1 : at - 1;
      return { now: { ...now, lifted: cards[(next + cards.length) % cards.length] ?? null } };
    }
    const meant = event.key === 'Enter' ? card ?? now.lifted : cards[Number(event.key) - 1];
    if (meant === undefined || meant === null) return { now };
    return meant === now.lifted ? { now, ...plays(meant) } : { now: { ...now, lifted: meant } };
  }
  if (event.type === 'cancel') return { now: { ...now, down: null } };
  if (event.type === 'down') return card === null ? { now } : { now: { lifted: card, down: event.mouse || !twice || now.lifted === card ? card : -1, x: event.x, y: event.y, turn } };
  if (event.type === 'move') return { now: card === null || now.y - event.y > 12 ? now : { ...now, lifted: card, down: card === now.lifted ? now.down : -1 } };
  const stroke = now.y - event.y >= 40, meant = stroke ? now.lifted : card;
  const plain = now.down !== null && (stroke || now.down === meant) && now.turn === turn && meant !== null;
  return { now: { ...now, down: null }, ...(plain ? plays(meant) : {}) };
}
