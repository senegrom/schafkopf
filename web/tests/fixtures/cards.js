/** Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7; "-" where none lies. */
const SUITS = 'EGHS', RANKS = ['7', '8', '9', 'U', 'O', 'K', '10', 'A'];
export const card = name => (name === '-' ? null : SUITS.indexOf(name[0]) * 8 + RANKS.indexOf(name.slice(1)));
export const cards = names => names.split(' ').filter(Boolean).map(card);
