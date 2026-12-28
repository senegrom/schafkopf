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
  broken: 'Kein Tipp: da ging etwas schief',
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
/** What everybody has now, with all that stands above it. */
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
/** Under that choice until the KI is there; `givenUp` is where only another choice in the settings brings it back. That it is there is only heard. */
export const KI = {
  first: (/** @type {number} */ megabytes) => `Lädt einmal ${megabytes} MB`,
  loading: (/** @type {number} */ part) => `Lädt: ${loaded(part)}`,
  failed: () => 'Nicht geladen, darum keine Tipps',
  givenUp: () => 'Nicht geladen. Gegner neu wählen.',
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
/** A number that stays with its word on one line. @param {number} count @param {string} word */
const some = (count, word) => `${count}\u00a0${word}`;
/** @param {Facts['who']} who */
const canBeAbove = who => `${names(who)} ${who.length < 2 ? 'kann' : 'können'} noch drüber`;
/** How the trick would stand with this card. Your own partner may always go over it, and takes nothing from you.
 * @param {Facts} facts @param {number} suit of the card */
const stands = ({ about, who, count, over, there }, suit) => {
  const isOne = who.length < 2, above = canBeAbove(who);
  return about && {
    comes: `Die ${sau(suit)} muss kommen.`,
    safe: 'Kein Gegner kann drüber.',
    higher: count === 1 ? '1 höherer ist noch draußen.' : `${count} höhere sind noch draußen.`,
    ruffed: `${names(who)} ${isOne ? 'hat' : 'haben'} ${['keine Eichel', 'kein Gras', 'kein Herz', 'keine Schellen'][suit]} mehr.`,
    under: `Die ${cardName(over ?? 0)} ist noch draußen.`,
    top: `${['Höchste Eichel', 'Höchstes Gras', 'Höchstes Herz', 'Höchste Schellen'][suit]}, kann gestochen werden.`,
    takes: `Sticht sicher, ${some(there, POINTS)}.`,
    open: `Sticht, ${above}, ${some(there, POINTS)}.`,
    misses: 'Sticht nicht.',
    ours: 'Gehört euch, sicher.',
    oursOpen: `Gehört euch, ${above}.`,
    robs: who.length ? `Euer Stich, aber ${above}.` : 'Ist schon euer Stich.',
  }[about];
};
/** What else it does. `holder` is the place that has the trick, if there is one yet.
 * @param {Facts['does'][number]} one @param {boolean} seeks @param {Facts['who']} who @param {number | null} holder */
const also = ({ what, suit, points }, seeks, who, holder) => ({
  seeks: '', draws: 'Zieht Trumpf.', runs: 'Läuft davon.', smears: `Schmiert ${some(points, POINTS)}.`, gives: seeks ? `Gibt ${some(points, POINTS)} mit.` : `Gibt ${NAMES[holder ?? 0]} ${some(points, POINTS)}.`,
  adds: who.length ? `${some(points, POINTS)} dazu, ${canBeAbove(who)}.` : `${some(points, POINTS)} für ${NAMES[holder ?? 0]}.`,
  lowest: 'Die kleinste, die sicher reicht.', least: `Kostet am wenigsten ${POINTS}.`, frees: `Macht dich in ${suitName(suit)} frei.`,
  fresh: `${suitName(suit)} ${suit === 3 ? 'wurden' : 'wurde'} noch nicht angespielt.`,
})[what];
/** What a card does: one sentence for the trick, and at most one for the card. That the called Sau has to come says already that her suit was not led yet.
 * @param {Facts} facts @param {number} card @param {number | null} holder the place that has the trick before it, if there is one @returns {string[]} */
export const cardDoes = (facts, card, holder) => {
  const seeks = facts.does.some(({ what }) => what === 'seeks'), other = facts.does.find(({ what }) => what !== 'seeks' && !(what === 'fresh' && facts.about === 'comes'));
  return [seeks ? `Sucht die ${sau(card >> 3)}, sie muss kommen.` : stands(facts, card >> 3) ?? '', other ? also(other, seeks, facts.who, holder) : ''].filter(Boolean);
};
/** The customs, by their kinds (customs.js). */
const DRAWS = 'Wer spielt, zieht Trumpf', PLAIN = 'Nichtspieler spielen Farbe', SEEKS = 'Nichtspieler suchen die Sau', LEAVES = 'Dem Mitspieler lässt man den Stich';
const PASSES = 'Mit so einem Blatt sagt man Weiter', PLAYS = 'Mit so einem Blatt spielt man';
/** @type {Record<string, string>} */
const CUSTOMS = {
  'the player draws': DRAWS, 'draws in a Wenz': DRAWS, 'draws in a Solo': DRAWS, 'the partner draws': 'Wer mitspielt, zieht auch Trumpf', 'stops drawing': 'Haben die anderen keinen Trumpf mehr, spielt man Farbe',
  seeks: SEEKS, 'seeks with the Zehn alone': SEEKS, 'seeks low': 'Man sucht mit einer kleinen Karte', 'leads a plain suit': PLAIN, 'leads a plain suit against one alone': PLAIN,
  'leads a Sau against a Wenz': 'Gegen einen Wenz spielt man eine Sau an', 'leads no bare Zehn': 'Eine einzelne Zehn spielt man nicht unter ihre Sau',
  'runs away': 'Mit vier Karten der gerufenen Farbe läuft man davon', 'runs away low': 'Man läuft mit einer kleinen Karte davon',
  'leaves the trick': LEAVES, 'leaves a plain trick': LEAVES, smears: 'Dem Mitspieler schmiert man eine Sau oder Zehn', 'gives little': 'Dem Gegner gibt man keine Augen', 'takes as the last': 'Als Letzter nimmt man viele Augen mit',
  'takes with the right card': 'Als Letzter sticht man mit vielen Augen, sonst klein', 'trumps with an Unter': 'Man sticht mit einem Unter', passes: PASSES, 'passes after a player': PASSES, plays: PLAYS, 'plays with four': PLAYS,
  calls: 'Man ruft die Farbe, von der man am wenigsten hat', 'calls by the higher card': 'Bei gleich vielen ruft man die Farbe mit der höheren Karte', 'says Kontra': 'Mit so einem Blatt sagt man Kontra', 'says no to Kontra': 'Mit so einem Blatt sagt man Nein',
};
/** What most would do, where the tip breaks this custom; nothing if it is only measured, and nobody teaches it. @param {string} custom */
export const usually = custom => (CUSTOMS[custom] ? `Üblich ist: ${CUSTOMS[custom]}.` : '');
/** The second choice of the KI, if it is nearly as much for it. @param {string} move */
export const nearly = move => `Fast genauso gern: ${move}.`;
/** Where the engine has decided: with so many trumps nobody calls a Sau, and with four not without an Ober; and whoever has said yes against the KI's advice
 * has a game to name all the same. @param {number} trumps */
export const thin = trumps => (trumps > 3 ? 'Ohne Ober zu schwach für ein Rufspiel.' : 'Für ein Rufspiel zu wenig Trumpf.');
export const PASSED = 'Die KI hätte Weiter gesagt. So verlierst du wohl am wenigsten.';
/** A card in place of the KI's own, as counting tells. @param {string} card @param {string} own */
export const countedOut = (card, own) => `Die KI allein hätte ${own} gespielt. Durchgerechnet ist ${card} besser.`;
/** That needs no counting if you play last, leave the trick to whoever has it, and one of the two cards is a Sau or a Zehn: she is none for the other side,
 * and one for your own. @param {string} own */
export const givenAway = own => `Als Letzter verschenkt man keine Augen: besser als ${own}.`;
/** @param {string} own */
export const smeared = own => `Als Letzter schmiert man: besser als ${own}.`;
/** Nor where the KI would throw away the higher of two trumps that are worth as much. @param {number} own */
export const wasted = own => `${[3, 4, 5].includes(own & 7) ? 'Der' : 'Die'} ${cardName(own)} wäre dafür zu schade.`;
/** Under the shares. */
export const SURE = 'Prozent heißt: So klar ist die KI dafür. Ob du gewinnst, sagt das nicht.';
/** Which game it would be, after "Tipp: Ich spiele", and of a Rufspiel perhaps not with which Sau. @param {Game} game */
export const likes = (game, hidesSau = false) => `Am liebsten ${hidesSau ? 'ein Rufspiel' : played(game)}.`;
/** After "Tipp: Weiter", where only a higher game is open: `least` is the lowest class of these. @param {number} least */
export const notEnough = least => `Für ${least > 5 ? 'einen Tout' : least > 4 ? 'ein Solo' : 'einen Wenz oder ein Solo'} reicht es nicht.`;
/** "Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, dazu 1 Sau, in Eichel frei.", and for a Wenz "Dein Blatt: 3 Unter, dazu 2 Sauen, in Gras frei."
 * @param {import('./types.ts').Strength} hand @param {Game} game */
export const yourHand = ({ trumps, ober, unter, saus, free }, game) => {
  const isWenz = game.kind === 'wenz', high = [ober ? some(ober, 'Ober') : '', unter ? some(unter, 'Unter') : ''].filter(Boolean), isAll = ober + unter === trumps;
  const among = isWenz || !high.length ? '' : trumps === 1 ? `ein ${ober ? 'Ober' : 'Unter'}` : isAll && high.length === 1 ? `alles ${ober ? 'Ober' : 'Unter'}` : `${isAll ? '' : 'davon '}${all(high)}`;
  return `Dein Blatt: ${[
    trumps ? some(trumps, isWenz ? 'Unter' : trumps > 1 ? 'Trümpfe' : 'Trumpf') : `kein ${isWenz ? 'Unter' : 'Trumpf'}`, among,
    saus ? `dazu ${some(saus, saus === 1 ? 'Sau' : 'Sauen')}` : '', free.length ? `in ${all(free.map(suitName))} frei` : '',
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
  { mark: 'won', name: 'Kartenrücken mit einer Zahl', means: 'So viele Stiche hat er schon.' },
  { mark: 'time', name: 'Goldene Linie', means: 'Deine Zeit für Kontra oder Re. Danach gilt es als Nein.' },
  { mark: 'help', name: 'Hilfe unter dem Menü', means: 'Tipps sind an.' },
  { mark: 'ki', name: 'KI', means: 'Dieselbe, die als „stark“ oder „mittel“ gegen dich spielt. Wo sie zu oft irrt, gibt sie keinen Tipp.' },
  { mark: 'tip', name: 'Fähnchen Tipp', means: 'Das würde die KI tun. Sie weiß nur, was du auch weißt.' },
  { mark: 'clear', name: `Helles Fähnchen, ${percent(.57)}`, means: 'Auch das ist der Tipp, und so klar ist die KI dafür. Ob du gewinnst, sagt das nicht.' },
  { mark: 'share', name: `Dunkles Fähnchen, ${percent(.35)}`, means: 'Eine andere Karte, und so klar ist die KI für die. Schlechter muss sie nicht sein.' },
  { mark: 'sure', name: 'sicher', means: 'Kein Gegner kann mehr drüber, nach allem, was du wissen kannst.' },
  { mark: 'prices', name: 'Preise', means: 'Rufspiel 20, Wenz und Solo 50. Schneider 10, Schwarz noch einmal 10, Laufende je 10, ab drei, im Wenz ab zwei. Tout, Kontra und Re verdoppeln. Kontra und Re, bis die zweite Karte liegt.' },
  { mark: 'keys', name: 'Tasten', means: '1 bis 8 und Pfeile heben, Enter spielt, Leertaste weiter, T Tipp, G Genauer.' },
];

// With real cards: what a game at another table costs, and how the evening stands there. The four sit as whoever holds the phone sees them.
export const PRICE = 'Abrechnung';
/** Under that word, on the button that opens it. */
export const REAL_TABLE = 'am echten Tisch';
export const SEATS = ['Ich', 'Links', 'Drüben', 'Rechts'];
export const KINDS = { ruf: RUFSPIEL, wenz: WENZ, solo: SOLO, sie: 'Sie' };
/** What is asked for, by the part of the game that the answer tells. Over the two numbers something else stands, and they are asked for only once they are missing. */
export const ASKED = { declarer: 'Wer spielt?', kind: 'Welches Spiel?', partner: 'Mit wem?', points: 'Wie viele Augen?', all: 'Alle Stiche?' };
export const YES = 'Ja';
/** What else counts, and is either so or not. */
export const SWITCHES = { tout: TOUT, schwarz: 'Schwarz', kontra: said({ word: 'kontra' }), re: said({ word: 're' }) };
/** @param {boolean} isAlone */
export const pointsOf = isAlone => `${POINTS} ${isAlone ? 'des Spielers' : 'der Spieler'}`;
const RUNS = 'Laufende', COUNTED = { points: POINTS, runs: RUNS };
/** From how many on they count is said as soon as that is known. @param {number | undefined} from */
export const runsFrom = from => (from ? `${RUNS} ab ${from}` : RUNS);
/** One of the two numbers, as it is heard: "71 Augen". @param {keyof typeof COUNTED} part @param {number} count */
export const numberOf = (part, count) => some(count, COUNTED[part]);
/** The buttons on either side of it, which are only heard. @param {keyof typeof COUNTED} part @param {boolean} up */
export const stepOf = (part, up) => `${up ? 'Mehr' : 'Weniger'} ${COUNTED[part]}`;
/** What everybody has without the game that stands above it: it is not written down yet. */
export const BEFORE = 'Bisher';
export const WRITE = 'Aufschreiben';
export const CLOSE = 'Schließen';
/** What "Zurück" does first, as long as anything is told that is not written down. */
export const CLEAR = 'Eingabe leeren';
/** What it takes back after that: who played, and what he got for it. @param {import('./types.ts').Real['last']} last */
export const lastWritten = last => (last?.told ? `${SEATS[last.told.declarer ?? 0]} ${signed(last.paid[last.told.declarer ?? 0])}` : '');
/** How the game ended for whoever played it, and what one pays another: "Gewonnen, macht 100", "Schneider verloren, macht 30". @param {import('./types.ts').Price} price */
export const outcome = ({ won, parts, value }) => {
  const has = (/** @type {string} */ what) => parts.some(part => part.what === what), how = has('schwarz') ? 'Schwarz' : has('schneider') ? 'Schneider' : '', ended = won ? WON : LOST;
  return `${how ? `${how} ${ended.toLowerCase()}` : ended}, ${SUM.toLowerCase()} ${number(value)}`;
};
/** How that adds up: "(20 + 30) × 2", and nothing where there is only the price of the game. @param {import('./types.ts').Price} price */
export const sumOf = ({ parts }) => {
  const adds = parts.filter(part => part.times === 1).map(({ value }) => number(value)), sum = adds.join(' + '), factor = parts.reduce((all, part) => all * part.times, 1);
  if (factor === 1) return adds.length > 1 ? sum : '';
  return `${adds.length > 1 ? `(${sum})` : sum} × ${factor}`;
};
/** Why something cannot be. @type {Partial<Record<keyof import('./types.ts').Told, string>>} */
const CANNOT = {
  tout: why({ reason: 'tout', suit: null }, 0), points: 'Es gibt nur 120 Augen', runs: 'Mehr Laufende gibt es nicht', schwarz: 'Schwarz nur bei 0 oder 120 Augen', re: 'Re gibt es nur nach Kontra',
};
/** @param {NonNullable<import('./types.ts').Real['news']>} news @param {import('./types.ts').Told} told @param {number[]} totals */
const newsOf = (news, { tout }, totals) => {
  // Of an evening with more games than are kept something stays in the totals.
  if (!('part' in news)) return { written: 'Aufgeschrieben', back: 'Zurückgenommen', cleared: 'Eingabe geleert', nothing: totals.some(total => total !== 0) ? 'Weiter zurück geht es nicht' : 'Noch nichts aufgeschrieben' }[news.what];
  if (news.what === 'lacks') return Object.entries(ASKED).find(([part]) => part === news.part)?.[1] ?? '';
  return news.part === 'schwarz' && tout ? 'Im Tout zählt Schwarz nicht' : CANNOT[news.part] ?? '';
};
/** The line over the totals: whether they shall all go; why something cannot be, or what is missing; what the game comes to; and else that nothing is kept.
 * @param {Pick<import('./types.ts').Real, 'told' | 'priced' | 'news' | 'totals' | 'asks' | 'saved'>} real */
export const realLine = ({ told, priced: { price }, news, totals, asks, saved }) => {
  if (asks) return RESTART_QUESTION;
  if (news) return newsOf(news, told, totals);
  return price ? outcome(price) : saved ? '' : NOT_SAVED;
};

// When something is in the way.
export const NOT_SAVED = 'Hier wird nichts gespeichert.';
export const OTHER_WINDOW = 'Das Spiel läuft in einem anderen Fenster.';
export const PLAY_HERE = 'Hier weiterspielen';
