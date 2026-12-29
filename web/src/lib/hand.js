/** Where the cards of a hand stand while one of them lies on the table: that one keeps its empty place for as long as you may play, so that no
 * card moves under the finger. `cards` are in the order of the hand, `gap` of them before the gap, `trumps` all trumps from the highest, and
 * `played` is your card on the table, or null.
 * @param {number[]} cards @param {number} gap @param {number[]} trumps @param {number | null} played */
export function places(cards, gap, trumps, played) {
  if (played === null) return { slots: cards, gap };
  const rank = (/** @type {number} */ card) => (trumps.includes(card) ? trumps.indexOf(card) : 32 + (card & ~7) + 7 - (card & 7));
  const at = cards.filter(card => rank(card) < rank(played)).length;
  return { slots: [...cards.slice(0, at), played, ...cards.slice(at)], gap: gap + (trumps.includes(played) ? 1 : 0) };
}
