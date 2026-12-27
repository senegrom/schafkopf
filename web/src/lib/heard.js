import { cardName } from './words.de.js';

/** What there is to be heard between two pictures of the table, in the order in which it can be seen: what somebody said, a card that has come
 * to lie there, the words across the table and those of the line. A question that is asked once more is heard once more. `before` is null for the first
 * picture, which is told whole. */
export function heard(before, now, trumps = []) {
  const was = place => before?.seats[place] ?? { words: '', card: null };
  const seats = [1, 2, 3, 0].flatMap(place => {
    const { name, words, card } = now.seats[place];
    return [words && words !== was(place).words ? `${name}: ${words}.` : '', card !== null && card !== was(place).card ? `${name}: ${cardName(card, trumps.includes(card))}.` : ''];
  });
  const news = [...seats, now.large !== before?.large ? now.large : ''].filter(Boolean), isAsked = now.wide && news.length > 0;
  return [...news, now.line !== before?.line || isAsked ? now.line : ''].filter(Boolean).join(' ');
}
