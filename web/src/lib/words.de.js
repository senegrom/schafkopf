/** Every word of the page, on the screen and spoken: all other modules hold codes only, and another language is another file. The codes are those of
 * types.ts, and what hangs on the order of words is a function here. Games, words and prices that this table does not play have no words. */

/** What index.html and the manifest say (scripts/page-words.mjs puts it there), before the game runs and when it does not. */
export const PAGE = {
  name: 'Schafkopf',
  about: 'Bayerischer Schafkopf gegen drei Mitspieler.',
  loading: 'Lädt …',
  failed: 'Das Spiel ließ sich nicht laden.',
  reload: 'Neu laden',
  unable: 'Dieser Browser kann das Spiel nicht öffnen.',
  otherWindows: 'Erst die anderen Fenster schließen.',
};

/** "−1.340" */
export const number = n => `${n < 0 ? '−' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '.')}`;
/** Points won or lost: "+40", "−1.340", "0". */
export const signed = n => `${n > 0 ? '+' : ''}${number(n)}`;
/** What the deal is multiplied by, "×2", and how that is read aloud. */
export const times = n => `×${number(n)}`;
export const STAKE = stake => `zählt ${stake.slice(1)}-fach`;

// The cards. A card is suit x 8 + rank.
export const SUITS = ['Eichel', 'Gras', 'Herz', 'Schellen'];
const RANKS = ['Sieben', 'Acht', 'Neun', 'Unter', 'Ober', 'König', 'Zehn', 'Sau'];
/** "Herz-Ober", and where it is read aloud "Herz-Ober, Trumpf". */
export const cardName = (card, trump = false) => `${SUITS[card >> 3]}-${RANKS[card & 7]}${trump ? ', Trumpf' : ''}`;
export const YOUR_CARDS = 'Deine Karten';

// The four at the table, by place: you, left, opposite, right.
export const NAMES = ['Du', 'Resi', 'Sepp', 'Toni'];
const VERBS = { deals: ['gibst', 'gibt'], plays: ['spielst', 'spielt'], has: ['hast', 'hat'] };
const verb = (place, what) => VERBS[what][place === 0 ? 0 : 1];
/** "Resi: Ich spiele", as a screen reader hears what somebody says or plays. */
export const heard = (place, words) => `${NAMES[place]}: ${words}`;
/** "2 Stiche" */
export const TRICKS = won => `${won} ${won === 1 ? 'Stich' : 'Stiche'}`;
/** What somebody is in this deal, at his seat. */
export const tag = (place, role) => ({
  deals: verb(place, 'deals'), plays: verb(place, 'plays'), partner: place === 0 ? 'gerufen' : 'spielt mit', kontra: 'Kontra', re: 'Re',
})[role];

// The games.
export const RUFSPIEL = 'Rufspiel', WENZ = 'Wenz', SOLO = 'Solo', TOUT = 'Tout';
/** The three that can be called: never that of Herz. */
export const SAUEN = ['Eichel-Sau', 'Gras-Sau', 'Schellen-Sau'];
const sau = suit => `${SUITS[suit]}-Sau`;
/** By class. */
const CLASSES = { 1: RUFSPIEL, 4: WENZ, 5: SOLO, 8: 'Wenz-Tout', 9: 'Solo-Tout' };
export const atLeast = promised => `mindestens ${CLASSES[promised]}`;
/** "Herz-Solo", "Wenz-Tout", "Rufspiel" */
export const kind = ({ kind, suit, tout }) => ({ ruf: RUFSPIEL, wenz: WENZ, solo: `${SUITS[suit]}-Solo`, sie: 'Sie' })[kind] + (tout ? '-Tout' : '');
/** As whoever plays it names it: "Mit der Gras-Sau", "Herz-Solo". */
export const game = named => (named.kind === 'ruf' ? `Mit der ${sau(named.suit)}` : kind(named));

// The bar.
export const dealing = (deal, dealer) => `Spiel ${number(deal)} · ${NAMES[dealer]} ${verb(dealer, 'deals')}`;
/** Who would play as things stand, and from a Wenz on what he has promised. */
export const wants = (place, promised) => `${NAMES[place]} ${verb(place, 'plays')}${promised > 1 ? `, ${atLeast(promised)}` : ''}`;
export const plays = (place, named) => {
  if (named.kind === 'sie') return `${NAMES[place]} ${verb(place, 'has')} einen Sie`;
  return `${NAMES[place]} ${verb(place, 'plays')} ${named.kind === 'ruf' ? `mit der ${sau(named.suit)}` : kind(named)}`;
};

// What is said aloud: in the bubbles, on the buttons and in the list of all that was said.
const WORDS = { weiter: 'Weiter', spiele: 'Ich spiele', auch: 'Ich spiele auch', selbst: 'Ich spiele selbst', tout: TOUT, kontra: 'Kontra', re: 'Re' };
const ONE = { 4: 'einen Wenz', 5: 'ein Solo', 8: 'einen Wenz-Tout', 9: 'ein Solo-Tout' };
export const said = entry => {
  if (entry.word === 'game') return game(entry.game);
  return entry.word === 'haette' ? `Ich hätte ${ONE[entry.class]}` : WORDS[entry.word];
};
export const NO = 'Nein';

// The line over the hand.
export const LINE = {
  speak: 'Spielst du?', name: 'Was spielst du?', lead: 'Du kommst raus', follow: 'Du bist dran', tout: 'Doch Tout?', anew: 'Neu gegeben, der Stand bleibt',
};
export const again = card => `Nochmal tippen: ${cardName(card)}`;
export const takes = place => (place === 0 ? 'Dein Stich' : `Stich für ${NAMES[place]}`);
/** Why a card or a game is closed, by `Why` of types.ts; `tout` is for a Tout without a game that can be one. */
export const why = ({ reason, suit }, promised) => ({
  trump: 'Trumpf zugeben!',
  suit: `${SUITS[suit]} zugeben!`,
  sought: `Die ${sau(suit)} ist gesucht!`,
  stays: `Die ${sau(suit)} bleibt noch`,
  only: `Von ${SUITS[suit]} nur die Sau`,
  own: 'Die hast du selbst',
  missing: `Dir fehlt ${SUITS[suit]}`,
  less: `Mindestens ${CLASSES[promised]}`,
  tout: 'Tout nur bei Wenz und Solo',
})[reason];

// Large over the table, and the buttons at the side of the foot.
export const THROWN = 'Zusammengeworfen';
export const LAST = 'Letzter Stich';
export const BACK = 'Zurück';

// The bill.
export const BILL = { won: 'Gewonnen', lost: 'Verloren', points: 'Augen', tricks: 'Stiche', sum: 'Macht', all: 'Alle Stiche', next: 'Nächstes Spiel' };
/** "Du und Toni", "Resi, Sepp und Toni" */
export const together = places => places.map(place => NAMES[place]).join(', ').replace(/, (\w+)$/, ' und $1');
/** One line of the price. Whoever is Schwarz is Schneider too, and a Re answers a Kontra, so these stand in one line. */
export const part = (what, count, named) => ({
  game: named.kind === 'sie' ? SOLO : kind({ ...named, tout: false }), schneider: 'Schneider', schwarz: 'Schneider und Schwarz', laufende: `${count} Laufende`,
  tout: TOUT, sie: 'Sie', kontra: 'Kontra', re: 'Kontra und Re',
})[what];

// The other sheets.
export const SAID = 'Angesagt';
export const SETTINGS = {
  title: 'Einstellungen', pace: 'Tempo', paces: { ruhig: 'ruhig', normal: 'normal', flott: 'flott' }, twice: 'Karte zweimal antippen',
  restart: 'Neu anfangen', sure: 'Alle Punkte auf null?', cancel: 'Abbrechen', update: 'Neue Version laden', licence: 'Lizenz', done: 'Fertig',
};
/** The menu in the bar, spoken; its dot says that a new version waits. */
export const MENU = waits => (waits ? 'Einstellungen, eine neue Version wartet' : 'Einstellungen');

// When something is in the way.
export const TROUBLE = { otherWindow: 'Das Spiel läuft in einem anderen Fenster.', here: 'Hier weiterspielen', unsaved: 'Hier wird nichts gespeichert.' };
