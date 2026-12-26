import { cardName } from './words.de.js';

/** What there is to be heard between two pictures of the table, in the order in which it can be seen: what somebody said, a card that has come
 * to lie there, the words across the table and those of the line. `before` is null for the first picture, which is told whole. */
export function heard(before, now, trumps = []) {
  const was = place => before?.seats[place] ?? { words: '', card: null };
  const seats = [1, 2, 3, 0].flatMap(place => {
    const { name, words, card } = now.seats[place];
    return [words && words !== was(place).words ? `${name}: ${words}.` : '', card !== null && card !== was(place).card ? `${name}: ${cardName(card, trumps.includes(card))}.` : ''];
  });
  const large = now.large !== before?.large ? now.large : '', line = now.line !== before?.line ? now.line : '';
  return [...seats, large, line].filter(Boolean).join(' ');
}
