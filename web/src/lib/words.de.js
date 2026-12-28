/** Every word of the page, on the screen and spoken: all other modules hold codes only, and another language is another file. The codes are those of
 * types.ts, and what hangs on the order of words is a function here. Games, words and prices that this table does not play have no words.
 *
 * @typedef {import('./types.ts').Game} Game
 * @typedef {import('./types.ts').Facts} Facts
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
/** How much of a file has come: "41 %". @param {number} part */
const loaded = part => `${Math.floor(part * 100)} %`;

// The cards. A card is suit x 8 + rank.
export const SUITS = ['Eichel', 'Gras', 'Herz', 'Schellen'];
const RANKS = ['Sieben', 'Acht', 'Neun', 'Unter', 'Ober', 'König', 'Zehn', 'Sau'];
/** "Herz-Ober", and where it is spoken "Herz-Ober, Trumpf". @param {number} card */
export const cardName = (card, trump = false) => `${SUITS[card >> 3]}-${RANKS[card & 7]}${trump ? ', Trumpf' : ''}`;
/** @param {number | null} suit */
const suitName = suit => SUITS[suit ?? -1];
/** @param {number | null} suit */
const sau = suit => `${suitName(suit)}-Sau`;

/** "Eichel, Gras und Herz" @param {string[]} words */
const all = words => words.join(', ').replace(/, ([^,]*)$/, ' und $1');

// The four at the table, by place: you, left, opposite, right.
export const NAMES = ['Du', 'Resi', 'Sepp', 'Toni'];
/** "Du und Toni", "Resi, Sepp und Toni" @param {number[]} places */
export const names = places => all(places.map(place => NAMES[place]));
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
/** After "spielt": "mit der Gras-Sau", "einen Wenz", "ein Herz-Solo". @param {Game} game */
const played = game => (game.kind === 'ruf' ? `mit der ${sau(game.suit)}` : `${game.kind === 'wenz' ? 'einen' : 'ein'} ${gameName(game)}`);

// The bar.
/** @param {number} deal @param {number} dealer */
export const dealing = (deal, dealer) => `Spiel ${number(deal)} · ${NAMES[dealer]} ${verb(dealer, 'deals')}`;
/** Who would play as things stand, and from a Wenz on what he has promised. @param {number} place @param {number} promised */
export const wants = (place, promised) => `${NAMES[place]} ${verb(place, 'plays')}${promised > 1 ? `, ${atLeast(promised)}` : ''}`;
/** @param {number} place */
const hasSie = place => `${NAMES[place]} ${verb(place, 'has')} einen Sie`;
/** @param {number} place @param {Game} game */
export const plays = (place, game) => (game.kind === 'sie' ? hasSie(place) : `${NAMES[place]} ${verb(place, 'plays')} ${played(game)}`);
/** @param {string} stake as it is written, "×2" */
export const STAKE = stake => `Einsatz ${stake}`;
/** The menu, spoken; its dot says that a new version waits, and the word under it that some help is on. @param {boolean} waits */
export const MENU = (waits, help = false) => `Einstellungen${help ? ', Hilfe an' : ''}${waits ? ', neue Version' : ''}`;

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
/** Why there is no tip. @param {import('./types.ts').NoTip} none */
export const noTip = ({ missing, part }) => ({
  loading: `Lädt noch: ${loaded(part)}`, failed: 'Kein Tipp: nicht geladen', off: 'Kein Tipp: nicht geladen', late: 'Kein Tipp: dauert zu lange', weak: 'Kein Tipp: da irrt die KI zu oft',
})[missing];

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
  loading: (/** @type {number} */ part) => `Lädt: ${loaded(part)}, bis dahin einfach`,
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

// Under all that was said: the trumps of the game, what the cards count, and what is needed to win.
export const TRUMPS = 'Trumpf, von oben';
export const COUNTS = 'Sau\u00a011, Zehn\u00a010, König\u00a04, Ober\u00a03, Unter\u00a02.';
/** @param {Game} game */
export const needs = game => (game.tout ? 'Wer spielt, braucht alle Stiche, den anderen reicht einer.' : 'Wer spielt, braucht 61, die anderen 60. Schneider ab 91 und 90.');

// Help. Whoever gives the tips is called KI: a word with "Netz" would tell everybody that he has no reception.
export const HELP = 'Hilfe';
/** On what opens it in the settings. @param {boolean} isOn */
export const HELP_IS = isOn => `${HELP}: ${isOn ? 'an' : 'aus'}`;
/** The offer, where "Tipp" would stand. */
export const HELP_OFFER = `${HELP}?`;
export const TIPS = 'Tipps';
export const TIPS_WHEN = { aus: 'aus', wunsch: 'auf Wunsch', immer: 'immer' };
export const SHARES = 'Prozente dazu';
/** Under that choice until the KI is there. That it is there is only heard. */
export const KI = {
  first: (/** @type {number} */ megabytes) => `Lädt einmal ${megabytes} MB`,
  loading: (/** @type {number} */ part) => `Lädt: ${loaded(part)}`,
  failed: () => 'Nicht geladen, darum keine Tipps',
  ready: () => 'KI geladen',
};

// The tip at the table: on its button before and after, and on the flag over a card or a button.
export const TIP = 'Tipp';
export const TIP_ASKED = `${TIP} …`;
export const MORE = 'Genauer';
/** Of a hundred, but never all, for nothing is quite certain. @param {number} part */
const hundredths = part => Math.min(99, Math.round(part * 100));
/** How much the KI is for a move: "57 %". @param {number} part */
export const percent = part => `${hundredths(part)} %`;
/** "57 Prozent" @param {number} part */
export const percentSpoken = part => `${hundredths(part)} Prozent`;
/** On a button, which has room for both: "Tipp 99 %". @param {number} part */
export const tipPercent = part => `${TIP} ${percent(part)}`;
/** After the name of a card: "Tipp, 57 Prozent", or "Tipp" alone. @param {number | null} part */
export const tipSpoken = (part = null) => `${TIP}${part === null ? '' : `, ${percentSpoken(part)}`}`;
/** "Tipp: Gras-Unter" @param {string} move in the words of its card or button */
export const tipFor = move => `${TIP}: ${move}`;
/** As the tip comes: "Tipp: Gras-Unter, 57 Prozent." @param {string} move @param {number | null} part */
export const tipHeard = (move, part = null) => `${tipFor(move)}${part === null ? '' : `, ${percentSpoken(part)}`}.`;

// What stands behind a tip.
/** How the trick would stand with this card. Your own partner may always go over it, and takes nothing from you.
 * @param {Facts} facts @param {number} suit of the card */
const stands = ({ about, who, count, there }, suit) => {
  const isOne = who.length < 2, above = `${names(who)} ${isOne ? 'kann' : 'können'} noch drüber`;
  return about && {
    comes: `Die ${sau(suit)} muss kommen.`,
    safe: 'Kein Gegner kann drüber.',
    higher: count === 1 ? '1 höherer ist noch draußen.' : `${count} höhere sind noch draußen.`,
    ruffed: `${names(who)} ${isOne ? 'hat' : 'haben'} ${['keine Eichel', 'kein Gras', 'kein Herz', 'keine Schellen'][suit]} mehr.`,
    top: `${['Höchste Eichel', 'Höchstes Gras', 'Höchstes Herz', 'Höchste Schellen'][suit]}, kann gestochen werden.`,
    takes: `Sticht sicher, ${there} ${POINTS}.`,
    open: `Sticht, ${above}, ${there} ${POINTS}.`,
    misses: 'Sticht nicht.',
    ours: 'Gehört euch, sicher.',
    oursOpen: `Gehört euch, ${above}.`,
    robs: 'Ist schon euer Stich.',
  }[about];
};
/** What else it does. @param {Facts['does'][number]} one @param {boolean} seeks */
const also = ({ what, suit, points }, seeks) => ({
  seeks: '', draws: 'Zieht Trumpf.', runs: 'Läuft davon.', smears: `Schmiert ${points} ${POINTS}.`, gives: seeks ? `Gibt ${points} ${POINTS} mit.` : `Gibt ihnen ${points} ${POINTS}.`,
  lowest: 'Die kleinste, die sicher reicht.', least: 'Gibt am wenigsten her.', frees: `Macht dich in ${suitName(suit)} frei.`,
  fresh: `${suitName(suit)} ${suit === 3 ? 'wurden' : 'wurde'} noch nicht angespielt.`,
})[what];
/** What a card does: one sentence for the trick, and at most one for the card. That the called Sau has to come says already that her suit was not led yet.
 * @param {Facts} facts @param {number} card @returns {string[]} */
export const cardDoes = (facts, card) => {
  const seeks = facts.does.some(({ what }) => what === 'seeks'), other = facts.does.find(({ what }) => what !== 'seeks' && !(what === 'fresh' && facts.about === 'comes'));
  return [seeks ? `Sucht die ${sau(card >> 3)}, sie muss kommen.` : stands(facts, card >> 3) ?? '', other ? also(other, seeks) : ''].filter(Boolean);
};
/** The customs, by their kinds (customs.js). */
const DRAWS = 'Wer spielt, zieht Trumpf', PLAIN = 'Nichtspieler spielen Farbe', SEEKS = 'Nichtspieler suchen die Sau', LEAVES = 'Dem Mitspieler lässt man den Stich';
const PASSES = 'Mit so einem Blatt sagt man Weiter', PLAYS = 'Mit so einem Blatt spielt man';
/** @type {Record<string, string>} */
const CUSTOMS = {
  'the player draws': DRAWS, 'draws in a Wenz': DRAWS, 'draws in a Solo': DRAWS, 'the partner draws': 'Wer mitspielt, zieht auch Trumpf', 'stops drawing': 'Haben die anderen keinen Trumpf mehr, spielt man Farbe',
  seeks: SEEKS, 'seeks with the Zehn alone': SEEKS, 'seeks low': 'Man sucht mit einer kleinen Karte', 'leads a plain suit': PLAIN, 'leads a plain suit against one alone': PLAIN,
  'leads a Sau against a Wenz': 'Gegen einen Wenz spielt man eine Sau an', 'runs away': 'Mit vier Karten der gerufenen Farbe läuft man davon', 'runs away low': 'Man läuft mit einer kleinen Karte davon',
  'leaves the trick': LEAVES, 'leaves a plain trick': LEAVES, smears: 'Dem Mitspieler schmiert man eine Sau oder Zehn', 'gives little': 'Den anderen gibt man keine Augen', 'takes as the last': 'Als Letzter nimmt man viele Augen mit',
  'takes with the right card': 'Als Letzter nimmt man Sau oder Zehn, sonst die kleinste', 'trumps with an Unter': 'Man sticht mit einem Unter', passes: PASSES, 'passes after a player': PASSES, plays: PLAYS, 'plays with four': PLAYS,
  calls: 'Man ruft die Farbe, von der man am wenigsten hat', 'calls by the higher card': 'Bei gleich vielen ruft man die Farbe mit der höheren Karte', 'says Kontra': 'Mit so einem Blatt sagt man Kontra', 'says no to Kontra': 'Mit so einem Blatt sagt man Nein',
};
/** What most would do, where the tip breaks this custom. @param {string} custom */
export const usually = custom => `Üblich ist: ${CUSTOMS[custom]}.`;
/** The second choice of the KI, if it is nearly as much for it. @param {string} move */
export const nearly = move => `Fast genauso gern: ${move}.`;
/** Where the engine has decided: a hand on which nobody calls a Sau; or a card that is better than the KI's own, which is `move`, as counting tells. */
export const THIN = 'Für ein Rufspiel zu wenig Trumpf.';
/** @param {string} move */
export const countedOut = move => `Ausgezählt über mögliche Verteilungen: besser als ${move}.`;
/** That needs no counting if you play last, leave the trick to whoever has it, and one of the two cards is a Sau or a Zehn. @param {string} move */
export const givenAway = move => `Als Letzter verschenkt man keine Augen: besser als ${move}.`;
/** Under the shares. */
export const SURE = 'So sicher ist sich die KI, keine Gewinnchance.';
/** Which game it would be, after "Tipp: Ich spiele", and of a Rufspiel perhaps not with which Sau. @param {Game} game */
export const likes = (game, hidesSau = false) => `Am liebsten ${hidesSau ? 'ein Rufspiel' : played(game)}.`;
/** "Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, 1 Sau, in Eichel frei.", and for a Wenz "Dein Blatt: 3 Unter, 2 Sauen, in Gras frei."
 * @param {import('./types.ts').Strength} hand @param {Game} game */
export const yourHand = ({ trumps, ober, unter, saus, free }, game) => {
  const isWenz = game.kind === 'wenz', high = [ober ? `${ober} Ober` : '', unter ? `${unter} Unter` : ''].filter(Boolean);
  return `Dein Blatt: ${[
    `${trumps || 'kein'} ${isWenz ? 'Unter' : trumps > 1 ? 'Trümpfe' : 'Trumpf'}`, !isWenz && high.length ? `davon ${all(high)}` : '',
    saus ? `${saus} ${saus === 1 ? 'Sau' : 'Sauen'}` : '', free.length ? `in ${all(free.map(suitName))} frei` : '',
  ].filter(Boolean).join(', ')}.`;
};
/** What these three words do. Against a Tout one trick is enough; and whoever has the called Sau, of `suit`, shows it with a Re, unless all know it.
 * @param {'kontra' | 're' | 'tout'} word @param {{ tout?: boolean, suit?: number | null }} more */
export const doubles = (word, { tout = false, suit = null } = {}) => ({
  kontra: `Verdoppelt alles. ${tout ? 'Euch reicht weiter ein Stich.' : 'Euch reichen weiter 60 Augen.'}`,
  re: `Verdoppelt noch einmal.${suit === null ? '' : ` Damit wissen alle, dass du die ${sau(suit)} hast.`}`,
  tout: 'Verdoppelt noch einmal. Dafür brauchst du alle Stiche.',
})[word];

// The marks of the table, explained: by `mark` the page draws a sample of each, whose `name` is read out. The keys are for a screen with a mouse alone.
export const GUIDE = 'Zeichen erklärt';
export const MARKS = [
  { mark: 'trump', name: 'Goldener Rand', means: 'Trumpf.' },
  { mark: 'takes', name: 'Weißer Ring', means: 'Macht gerade den Stich.' },
  { mark: 'lifted', name: 'Blauer Ring', means: 'Gehoben. Nochmal antippen spielt sie.' },
  { mark: 'veiled', name: 'Dunkle Karte', means: 'Darf jetzt nicht. Antippen sagt, warum.' },
  { mark: 'led', name: '1.', means: 'Damit fing der Stich an.' },
  { mark: 'next', name: 'Goldener Rahmen um einen Namen', means: 'Der ist dran.' },
  { mark: 'help', name: 'Hilfe unter dem Menü', means: 'Tipps sind an.' },
  { mark: 'ki', name: 'KI', means: 'Dieselbe, die als „stark“ oder „mittel“ gegen dich spielt. Wo sie zu oft irrt, gibt sie keinen Tipp.' },
  { mark: 'tip', name: 'Fähnchen Tipp', means: 'Das würde die KI tun. Sie weiß nur, was du auch weißt.' },
  { mark: 'share', name: percent(.57), means: 'So sicher ist sie sich, keine Gewinnchance. Andere Karten müssen nicht schlechter sein.' },
  { mark: 'sure', name: 'sicher', means: 'Kein Gegner kann mehr drüber, nach allem, was du wissen kannst.' },
  { mark: 'prices', name: 'Preise', means: 'Rufspiel 20, Wenz und Solo 50. Schneider 10, Schwarz noch einmal 10, Laufende je 10, ab drei, im Wenz ab zwei. Tout, Kontra und Re verdoppeln. Kontra und Re, bis die zweite Karte liegt.' },
  { mark: 'keys', name: 'Tasten', means: '1 bis 8 und Pfeile heben, Enter spielt, Leertaste weiter, T Tipp, G Genauer.' },
];

// When something is in the way.
export const NOT_SAVED = 'Hier wird nichts gespeichert.';
export const OTHER_WINDOW = 'Das Spiel läuft in einem anderen Fenster.';
export const PLAY_HERE = 'Hier weiterspielen';
