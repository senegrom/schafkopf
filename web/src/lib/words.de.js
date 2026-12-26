// Every word of the page, on the screen and spoken: all other modules hold codes only, and another language is another file.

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

export const SUITS = ['Eichel', 'Gras', 'Herz', 'Schellen'];
const RANKS = ['Sieben', 'Acht', 'Neun', 'Unter', 'Ober', 'König', 'Zehn', 'Sau'];
export const NAMES = ['Du', 'Resi', 'Sepp', 'Toni'];

/** A number with a minus as wide as the plus, and a full stop after the thousands. */
export const number = n => `${n < 0 ? '−' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, '.')}`;
export const signed = n => (n > 0 ? `+${number(n)}` : number(n));
export const cardName = (card, trump = false) => `${SUITS[card >> 3]}-${RANKS[card & 7]}${trump ? ', Trumpf' : ''}`;
export const TRICKS = won => (won === 1 ? '1 Stich' : `${won} Stiche`);
export const STAKE = stake => `Einsatz ${stake}`;
export const MENU = waits => (waits ? 'Einstellungen, neue Version' : 'Einstellungen');
export const YOUR_CARDS = 'Deine Karten';
export const SOLO = 'Solo';
export const WENZ = 'Wenz';
export const TOUT = 'Tout';
export const RUFSPIEL = 'Rufspiel';
export const SAUEN = ['Eichel-Sau', 'Gras-Sau', 'Schellen-Sau'];
export const SAID = 'Angesagt';
export const DONE = 'Fertig';
export const WON = 'Gewonnen';
export const LOST = 'Verloren';
export const POINTS = 'Augen';
export const TRICKS_WORD = 'Stiche';
export const SUM = 'Macht';
export const ALL_TRICKS = 'Alle Stiche';
export const NEXT_DEAL = 'Nächstes Spiel';
export const BACK = 'Zurück';
export const SETTINGS = 'Einstellungen';
export const PACE = 'Tempo';
export const PACES = { ruhig: 'ruhig', normal: 'normal', flott: 'flott' };
export const TWICE = 'Karte zweimal antippen';
export const RESTART = 'Neu anfangen';
export const RESTART_QUESTION = 'Alle Punkte auf null?';
export const CANCEL = 'Abbrechen';
export const LICENCE = 'Lizenz';
export const LOAD_UPDATE = 'Neue Version laden';
export const NOT_SAVED = 'Hier wird nichts gespeichert.';

const SOLO_OF = game => `${SUITS[game.suit]}-Solo`;
export const gameName = game => ({ ruf: () => 'Rufspiel', wenz: () => 'Wenz', solo: () => SOLO_OF(game), sie: () => 'Sie' })[game.kind]() + (game.tout ? '-Tout' : '');
export const called = game => (game.kind === 'ruf' ? `Mit der ${SUITS[game.suit]}-Sau` : gameName(game));
const PROMISED = { 4: 'einen Wenz', 5: 'ein Solo', 8: 'einen Wenz-Tout', 9: 'ein Solo-Tout' };
/** What somebody said, in their own words. */
export const said = ({ word, class: level, game }) => ({
  weiter: 'Weiter', spiele: 'Ich spiele', auch: 'Ich spiele auch', selbst: 'Ich spiele selbst', haette: `Ich hätte ${PROMISED[level]}`,
  game: game ? called(game) : '', tout: 'Tout', kontra: 'Kontra', re: 'Re',
})[word];
export const names = places => places.map(place => NAMES[place]).join(', ').replace(/, ([^,]*)$/, ' und $1');
export const part = (entry, game) => ({
  game: gameName({ ...game, tout: false }), schneider: 'Schneider', schwarz: 'Schneider und Schwarz', laufende: `${entry.count} Laufende`, tout: 'Tout', sie: 'Sie', kontra: 'Kontra', re: 'Kontra und Re',
})[entry.what];
export const amount = entry => (entry.times > 1 ? `×${entry.times}` : number(entry.value));
