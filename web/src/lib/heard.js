import { cardName, numberOf, playsThere, realLine } from './words.de.js';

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
  const lineOf = picture => picture?.warns || picture?.line;
  return [...news, lineOf(now) !== lineOf(before) || isAsked ? lineOf(now) : ''].filter(Boolean).join(' ');
}

/** The same of a review: the deal, if it is another one, and the step that is looked at now, with all that is known of it; and of a step that stays only what has come
 * to be known, also of a sentence to which something came. The strip says by itself where it stands while the keys are on it.
 * @param {import('./types.ts').Past | null} before @param {import('./types.ts').Past} now */
export function heardBack(before, now, isOnStrip = false) {
  const said = (/** @type {import('./types.ts').Past | null} */ past, /** @type {'words' | 'spoken'} */ as = 'spoken') => (past?.says ?? []).filter(({ known }) => known).flatMap(({ about, words, more }) => [`${about} ${words}`.trim(), ...more ? [more[as]] : []]);
  const stepOf = (/** @type {import('./types.ts').Past | null} */ past) => past?.columns[past.at]?.step, isOther = before?.title !== now.title, isNew = isOther || stepOf(before) !== stepOf(now);
  const news = isNew ? said(now, 'words') : said(now).filter(words => !said(before).includes(words));
  return [before && isOther ? `${now.title}.` : '', isNew && now.spoken && !isOnStrip ? `${now.spoken}.` : '', ...news].filter(Boolean).join(' ');
}

/** What there is to be heard after a tap on the sheet for real cards, for whoever does not see it: the number that is another one now, and what the line over the
 * totals says. Once the sheet is empty again nobody has to hear that of each number. It is null where the hidden line stays as it is; but with the line over the
 * totals it is emptied too, or the same words, said once more, would be no news. */
export function heardReal(before, now) {
  const { points, runs } = now.told, was = before.told, line = realLine(now), isEmptied = before.begun && !now.begun;
  return [
    !isEmptied && points !== null && points !== was.points ? `${numberOf('points', points)}.` : '',
    !isEmptied && runs !== was.runs ? `${numberOf('runs', runs)}.` : '',
    line !== realLine(before) ? line : '',
  ].filter(Boolean).join(' ') || (line ? null : '');
}

/** What there is to be heard at a real table after a tap: what has come to lie there, also by itself, one card after another; what is played, once that is known; and then what is asked,
 * which is heard again if it was asked in the same words before. */
export function heardThere(before, now) {
  const cardsOf = ({ tricks }) => tricks.flatMap(({ cards, led }) => [0, 1, 2, 3].map(step => (led + step) % 4).filter(place => cards[place]).map(place => ({ place, card: cards[place].card })));
  const was = cardsOf(before.state), all = cardsOf(now.state), isOn = was.every(({ place, card }, at) => all[at]?.place === place && all[at].card === card);
  const { view } = now.state, last = before.state.view, isNamed = view?.game && !(last?.game && last.declarer === view.declarer);
  const news = [isNamed ? `${playsThere(view.declarer, view.game)}.` : '', ...isOn ? all.slice(was.length).map(({ place, card }) => `${now.picture.seats.find(seat => seat.place === place).name}: ${cardName(card, view.trumps.includes(card))}.`) : []].filter(Boolean);
  return [...news, now.picture.line !== before.picture.line || news.length || all.length !== was.length ? now.picture.line : ''].filter(Boolean).join(' ');
}
