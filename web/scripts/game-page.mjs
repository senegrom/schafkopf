/** The game on a page, for the checks that play it: the evening as the page keeps it, read by the same engine here; what the game waits for; and where
 * on the screen each move is made. The engine has to be built (npm run wasm). */
import { readFileSync } from 'node:fs';
import { cardName } from '../src/lib/words.de.js';
import init, { Deal } from '../src/wasm/schafkopf.js';

await init({ module_or_path: readFileSync(new URL('../src/wasm/schafkopf_bg.wasm', import.meta.url)) });

// The engine's moves: 0 to 31 a card, and then these.
export const NO = 32, YES = 33, NAME = 34, KONTRA = 57;
export const isCard = move => move < NO;

export const record = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.table.v1')));
export const dealOf = ({ rules, seat, cards, moves }) => Deal.restore(rules, seat, cards, moves);

/** What you have said and played in this deal, each with what was asked. */
export function yours({ moves, ...evening }) {
  const deal = dealOf({ ...evening, moves: [] }), made = [];
  for (const move of moves) {
    if (deal.turn() === 0) made.push({ phase: deal.view().phase, move });
    deal.play(move);
  }
  return made;
}

/** What the game waits for: 'sheet', 'name', 'say' or 'card', and null while it goes on by itself. */
export const waitsFor = page => page.evaluate(() => {
  if (document.querySelector('dialog[open]')) return 'sheet';
  if (document.querySelector('.naming')) return 'name';
  if (document.querySelector('footer.wide button')) return 'say';
  return document.querySelector('.spot.outline') ? 'card' : null;
});

export const LEFT = 'footer .left button', RIGHT = 'footer .right button', TOUT = '.naming [role="switch"]';
export const cardButton = card => `.hand button[aria-label^="${cardName(card)}"]`;
/** The button of game n in the panel, by the engine's numbers. */
export function gameButton(n) {
  const plain = n >= 13 ? n - 10 : n;
  if (plain < 3) return `.naming .sauen button:nth-child(${plain + 1})`;
  return plain === 3 ? '.naming .wenz button:first-child' : `.naming .solo button:nth-child(${plain - 8})`;
}

/** The middle of what a selector finds, which is brought into sight where a sheet scrolls. */
export const middle = (page, selector) => page.$eval(selector, element => {
  if (element.closest('.content')) element.scrollIntoView({ block: 'nearest' });
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
});
