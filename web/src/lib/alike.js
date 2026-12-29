const AUGEN = [0, 0, 0, 2, 3, 4, 10, 11];

/** Whether it makes no difference to the game which of these two cards of yours goes: both are trumps or of one plain suit, they are worth the same, and no card
 * between them is still with somebody else or lies in this trick. All of that you know yourself, as every other card between them is in your hand or was played: a card that nobody has
 * seen to the end was with somebody else as well.
 * @param {Pick<import('./types.ts').Judged, 'view' | 'hands'> & { unseen?: number[] }} step @param {number} one @param {number} other */
export function areAlike({ view: { trumps, trick }, hands, unseen = [] }, one, other) {
  const kindOf = (/** @type {number} */ card) => (trumps.includes(card) ? -1 : card >> 3), kind = kindOf(one);
  if (kindOf(other) !== kind || AUGEN[one & 7] !== AUGEN[other & 7]) return false;
  // Cards are numbered from the Sieben to the Sau, and in a Wenz the Ober has its place among them.
  const height = (/** @type {number} */ card) => (kind < 0 ? -trumps.indexOf(card) : card), [low, high] = [one, other].map(height).sort((a, b) => a - b);
  return ![...hands.slice(1).flat(), ...unseen, ...trick?.cards ?? []].some(card => card !== null && kindOf(card) === kind && height(card) > low && height(card) < high);
}
