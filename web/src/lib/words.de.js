/** Every word of the page, on the screen and spoken: all other modules hold codes only, and another language is another file. The codes are those of
 * types.ts, and what hangs on the order of words is a function here. Games, words and prices that this table does not play have no words.
 *
 * @typedef {import('./types.ts').Game} Game
 * @typedef {{ word: import('./types.ts').Word, class?: number, game?: Game | null }} Spoken */

/** What index.html and the manifest say (scripts/page-words.mjs puts it there), before the game runs and when it does not. */
export const PAGE = {
  name: 'Schafkopf',
  about: 'Bayerischer Schafkopf gegen drei Mitspieler.',
  loading: 'Lädt …',
  failed: 'Das Spiel ließ sich nicht laden.',
  reload: 'Neu laden',
  unable: 'Dieser Browser kann das Spiel nicht öffnen.',
  update: 'Neue Version laden',
  otherWindows: 'Erst die anderen Fenster schließen.',
};

/** "−1.340", with a minus as wide as the plus. @param {number} n */
export const number = n => `${n < 0 ? '−' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '.')}`;
/** Points won or lost: "+40", "−1.340", "0". @param {number} n */
export const signed = n => `${n > 0 ? '+' : ''}${number(n)}`;
/** What the deal is multiplied by: "×2". @param {number} n */
export const times = n => `×${number(n)}`;

// The cards. A card is suit x 8 + rank.
export const SUITS = ['Eichel', 'Gras', 'Herz', 'Schellen'];
const RANKS = ['Sieben', 'Acht', 'Neun', 'Unter', 'Ober', 'König', 'Zehn', 'Sau'];
/** "Herz-Ober", and where it is spoken "Herz-Ober, Trumpf". @param {number} card */
export const cardName = (card, trump = false) => `${SUITS[card >> 3]}-${RANKS[card & 7]}${trump ? ', Trumpf' : ''}`;
/** @param {number | null} suit */
const suitName = suit => SUITS[suit ?? -1];
/** @param {number | null} suit */
const sau = suit => `${suitName(suit)}-Sau`;

// The four at the table, by place: you, left, opposite, right.
export const NAMES = ['Du', 'Resi', 'Sepp', 'Toni'];
/** "Du und Toni", "Resi, Sepp und Toni" @param {number[]} places */
export const names = places => places.map(place => NAMES[place]).join(', ').replace(/, ([^,]*)$/, ' und $1');
const VERBS = { deals: ['gibst', 'gibt'], plays: ['spielst', 'spielt'], has: ['hast', 'hat'] };
/** @param {number} place @param {keyof typeof VERBS} what */
const verb = (place, what) => VERBS[what][place === 0 ? 0 : 1];
/** What somebody is in this deal, at his seat. @param {number} place @param {'deals' | 'plays' | 'partner' | 'kontra' | 're'} role */
export const tag = (place, role) => ({
  deals: verb(place, 'deals'), plays: verb(place, 'plays'), partner: place === 0 ? 'gerufen' : 'spielt mit', kontra: 'Kontra', re: 'Re',
})[role];

// The games.
export const RUFSPIEL = 'Rufspiel';
export const WENZ = 'Wenz';
export const SOLO = 'Solo';
export const TOUT = 'Tout';
/** The three that can be called: never that of Herz. */
export const SAUEN = [0, 1, 3].map(sau);
/** By class. @type {Record<number, string>} */
const CLASSES = { 1: RUFSPIEL, 4: WENZ, 5: SOLO, 8: `${WENZ}-${TOUT}`, 9: `${SOLO}-${TOUT}` };
/** @param {number} promised */
export const atLeast = promised => `mindestens ${CLASSES[promised]}`;
/** Nobody plays yet, but in this hand there is no Sau to call. */
export const NO_CALL = `${RUFSPIEL} geht nicht`;
/** "Herz-Solo", "Wenz-Tout", "Rufspiel" @param {Game} game @returns {string} */
export const gameName = ({ kind, suit, tout }) => {
  /** @type {Partial<Record<Game['kind'], string>>} */
  const kinds = { ruf: RUFSPIEL, wenz: WENZ, solo: `${suitName(suit)}-${SOLO}`, sie: 'Sie' };
  return `${kinds[kind]}${tout ? `-${TOUT}` : ''}`;
};
/** As whoever plays it names it: "Mit der Gras-Sau", "Herz-Solo". @param {Game} game */
export const called = game => (game.kind === 'ruf' ? `Mit der ${sau(game.suit)}` : gameName(game));

// The bar.
/** @param {number} deal @param {number} dealer */
export const dealing = (deal, dealer) => `Spiel ${number(deal)} · ${NAMES[dealer]} ${verb(dealer, 'deals')}`;
/** Who would play as things stand, and from a Wenz on what he has promised. @param {number} place @param {number} promised */
export const wants = (place, promised) => `${NAMES[place]} ${verb(place, 'plays')}${promised > 1 ? `, ${atLeast(promised)}` : ''}`;
/** @param {number} place */
const hasSie = place => `${NAMES[place]} ${verb(place, 'has')} einen Sie`;
/** @param {number} place @param {Game} game */
export const plays = (place, game) => {
  if (game.kind === 'sie') return hasSie(place);
  const what = game.kind === 'ruf' ? `mit der ${sau(game.suit)}` : `${game.kind === 'wenz' ? 'einen' : 'ein'} ${gameName(game)}`;
  return `${NAMES[place]} ${verb(place, 'plays')} ${what}`;
};
/** @param {string} stake as it is written, "×2" */
export const STAKE = stake => `Einsatz ${stake}`;
/** The menu, spoken; its dot says that a new version waits. @param {boolean} waits */
export const MENU = waits => (waits ? 'Einstellungen, neue Version' : 'Einstellungen');

// What is said aloud: in the bubbles, on the buttons and in the list of all that was said.
/** @type {Record<number, string>} */
const ONE = { 4: 'einen Wenz', 5: 'ein Solo', 8: 'einen Wenz-Tout', 9: 'ein Solo-Tout' };
/** @param {Spoken} spoken @returns {string} */
export const said = ({ word, class: level = 0, game }) => {
  if (word === 'game' && game) return called(game);
  /** @type {Partial<Record<import('./types.ts').Word, string>>} */
  const words = {
    weiter: 'Weiter', spiele: 'Ich spiele', auch: 'Ich spiele auch', selbst: 'Ich spiele selbst', haette: `Ich hätte ${ONE[level]}`,
    tout: TOUT, kontra: 'Kontra', re: 'Re',
  };
  return words[word] ?? '';
};
export const NO = 'Nein';
/** On the button that names your game, before you have picked one. */
export const YOUR_GAME = 'Ich spiele …';

// The line over the hand. Kontra and Re are asked for once more when the first card lies.
export const LINE = {
  speak: 'Spielst du?', higher: 'Hast du ein höheres Spiel?', name: 'Was spielst du?', lead: 'Du kommst raus', follow: 'Du bist dran',
  kontra: 'Kontra?', stillKontra: 'Doch Kontra?', re: 'Re?', stillRe: 'Doch Re?', tout: 'Doch Tout?',
  anew: 'Neu gegeben, der Stand bleibt',
};
/** @param {number} card */
export const again = card => `Nochmal tippen: ${cardName(card)}`;
/** On your turn, where a single card may go. @param {'lead' | 'follow'} turn @param {number} card */
export const only = (turn, card) => `${LINE[turn]}: nur ${cardName(card)}`;
/** @param {number} place */
export const takes = place => (place === 0 ? 'Dein Stich' : `Stich für ${NAMES[place]}`);
/** Why a card or a game is closed; `tout` is for a Tout without a game that can be one.
 * @param {{ reason: import('./types.ts').Why['reason'] | 'tout', suit: number | null }} closed @param {number} promised */
export const why = ({ reason, suit }, promised) => ({
  trump: 'Trumpf zugeben!',
  suit: `${suitName(suit)} zugeben!`,
  sought: `Die ${sau(suit)} ist gesucht!`,
  stays: 'Die Sau darf noch nicht weg',
  only: `Von ${suitName(suit)} nur die Sau`,
  own: 'Die hast du selbst',
  missing: `Dir fehlt ${suitName(suit)}`,
  less: `Mindestens ${CLASSES[promised]}`,
  tout: 'Tout nur bei Wenz und Solo',
})[reason];

// Large over the table.
export const THROWN = 'Zusammengeworfen';
/** @param {number} place */
export const SIE = place => `${hasSie(place)}!`;

// Your cards and tricks.
export const YOUR_CARDS = 'Deine Karten';
/** @param {number} won */
export const TRICKS = won => `${won} ${won === 1 ? 'Stich' : 'Stiche'}`;
export const LAST_TRICK = 'Letzter Stich';
export const BACK = 'Zurück';

// The bill and all tricks.
export const WON = 'Gewonnen';
export const LOST = 'Verloren';
export const POINTS = 'Augen';
export const TRICKS_WORD = 'Stiche';
export const SUM = 'Macht';
/** What everybody has now, with this deal. */
export const STANDING = 'Stand';
export const ALL_TRICKS = 'Alle Stiche';
export const NEXT_DEAL = 'Nächstes Spiel';
/** A line of the price. A Sie costs as much as a Solo, four times.
 * @param {{ what: import('./types.ts').Part, count: number }} line @param {Game} game @returns {string} */
export const part = ({ what, count }, game) => {
  /** @type {Partial<Record<import('./types.ts').Part, string>>} */
  const parts = {
    game: game.kind === 'sie' ? SOLO : gameName({ ...game, tout: false }), schneider: 'Schneider', schwarz: 'Schneider und Schwarz',
    laufende: `${count} Laufende`, tout: TOUT, sie: 'Sie', kontra: 'Kontra', re: 'Kontra und Re',
  };
  return parts[what] ?? '';
};
/** @param {{ value: number, times: number }} line */
export const amount = line => (line.times > 1 ? times(line.times) : number(line.value));

// The other sheets.
export const SAID = 'Angesagt';
export const DONE = 'Fertig';
export const SETTINGS = 'Einstellungen';
export const PACE = 'Tempo';
export const PACES = { ruhig: 'ruhig', normal: 'normal', flott: 'flott' };
export const TWICE = 'Karte zweimal antippen';
export const OPPONENT = 'Gegner';
/** The large network, the small one, and the engine's own player. */
export const OPPONENTS = { gross: 'stark', klein: 'mittel', einfach: 'einfach' };
/** Under that choice, where the chosen ones do not play yet, or not now; `part` of what they need has come. Nobody has to know that it is a network. Else
 * what the strong ones would cost, so long as they are not chosen. */
export const STRONG = {
  loading: (/** @type {number} */ part) => `Lädt: ${Math.floor(part * 100)} %, bis dahin einfach`,
  failed: () => 'Nicht geladen, es spielen die einfachen',
  costs: (/** @type {number} */ bytes) => `${OPPONENTS.gross} braucht ${Math.round(bytes / 1e6)} MB`,
};
/** Over the sets of cards, whose own names stand in cards/sets.js. */
export const CARDS = 'Karten';
export const RESTART = 'Neu anfangen';
export const RESTART_QUESTION = 'Alle Punkte auf null?';
export const CANCEL = 'Abbrechen';
export const LICENCE = 'Lizenz';
export const LOAD_UPDATE = PAGE.update;

// When something is in the way.
export const NOT_SAVED = 'Hier wird nichts gespeichert.';
export const OTHER_WINDOW = 'Das Spiel läuft in einem anderen Fenster.';
export const PLAY_HERE = 'Hier weiterspielen';
