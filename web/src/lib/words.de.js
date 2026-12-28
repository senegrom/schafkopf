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
/** Where the KI was measured to move like this to its harm, as a tip and as the review say it. */
const ERRS = 'da irrt die KI zu oft';
/** Why there is no tip. @param {import('./types.ts').NoTip} none */
export const noTip = ({ missing, part }) => ({
  loading: `Lädt noch: ${loaded(part)}`, failed: 'Kein Tipp: nicht geladen', off: 'Kein Tipp: nicht geladen', late: 'Kein Tipp: dauert zu lange', weak: `Kein Tipp: ${ERRS}`,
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

// The bill, line by line: what each stands for, once it is tapped.
/** Schneider are those who have lost: whoever plays is out of it with 31 Augen, and the others with 30. After the sentence on the Laufende come the cards.
 * @param {import('./types.ts').Part} what @param {Pick<import('./types.ts').Bill, 'side' | 'won'>} bill @returns {string} */
export const partMeans = (what, { side, won }) => {
  const poor = won ? 'Die Gegenspieler haben keine 30 Augen' : `${side.length > 1 ? 'Die Spieler haben' : 'Der Spieler hat'} keine 31 Augen`;
  /** @type {Partial<Record<import('./types.ts').Part, string>>} */
  const parts = {
    game: 'Der Grundpreis.', schneider: `${poor}.`, schwarz: `${poor} und keinen Stich.`, laufende: 'Die höchsten Trümpfe ohne Lücke auf einer Seite:',
    tout: 'Verdoppelt.', sie: 'Ein Sie zählt vierfach.', kontra: 'Verdoppelt.', re: 'Zweimal verdoppelt.',
  };
  return parts[what] ?? '';
};
/** "Eichel-Ober, Gras-Ober und Herz-Ober", as they are heard. @param {number[]} cards */
export const cardNames = cards => all(cards.map(card => cardName(card)));

// The review of a deal that is over, and what opens it from the bill and from the table on which a deal was thrown in.
export const REVIEW = 'Rückblick';
/** Its title, which is only heard. @param {number} deal */
export const reviewOf = deal => `${REVIEW}, Spiel ${number(deal)}`;
/** Under what was played: "Spiel 12 · 5 von 8 wie die KI", and the number alone while there is nothing to count.
 * @param {number} deal @param {number} same @param {number} counted */
export const asTheKi = (deal, same = 0, counted = 0) => `Spiel ${number(deal)}${counted ? ` · ${same} von ${counted} wie die KI` : ''}`;
/** Over a column of the strip: "2." for a trick, and what a Kontra or a Re makes of the deal. For any other word a bubble is drawn there.
 * @param {Pick<import('./types.ts').Step, 'kind' | 'trick'>} step */
export const column = ({ kind, trick }) => (trick !== null ? `${trick + 1}.` : kind === 'kontra' ? times(2) : kind === 're' ? times(4) : '');
/** What stands below it, and nothing where the KI errs too often. @type {Partial<Record<import('./types.ts').Like, string>>} */
export const LIKES = { same: '✓', other: '·', far: '≠' };
/** The strip is one control, and says where it stands: "2. Stich, Gras-Zehn, die KI klar anders, zu gewinnen vorher und nachher, 3 von 8". `move` is in the
 * words of its card or button; `before` and `after`: with open cards your side would win from there on, null where that is not known; and it is the
 * `nth` of so many `steps`.
 * @param {Pick<import('./types.ts').Step, 'kind' | 'trick'> & { move: string, like: import('./types.ts').Like | null, before: boolean | null, after: boolean | null, nth: number, steps: number }} stands */
export const stepSpoken = ({ kind, trick, move, like, before, after, nth, steps }) => [
  ...(kind === 'card' ? [`${Number(trick) + 1}. Stich`, move] : [`${{ say: LINE.speak, name: LINE.name, kontra: LINE.kontra, re: LINE.re, tout: LINE.tout }[kind]} ${move}`]),
  like ? { same: 'wie die KI', other: 'die KI anders', far: 'die KI klar anders', weak: ERRS }[like] : '',
  before === null ? '' : !before ? 'nicht zu gewinnen' : after ? 'zu gewinnen vorher und nachher' : 'zu gewinnen vorher, nachher nicht mehr',
  `${nth} von ${steps}`,
].filter(Boolean).join(', ');
/** What both sides had just before: "Ihr 17, sie 0 Augen", and in a Tout the tricks. Whoever plays alone is named. @param {number[][]} sides yours first, by places
 * @param {number[]} counts */
export const bothHad = ([yours, theirs], [own, other], isTout = false) =>
  `${yours.length > 1 ? 'Ihr' : NAMES[yours[0]]} ${own}, ${theirs.length > 1 ? 'sie' : NAMES[theirs[0]]} ${other} ${isTout ? TRICKS_WORD : POINTS}`;
/** What became of the trick: "Stich für Sepp: 21". In a Tout no Augen are counted. @param {number} place @param {number | null} points */
export const tookIt = (place, points = null) => `${takes(place)}${points === null ? '' : `: ${points}`}`;
/** Whose cards lie in a row. @param {number} place */
export const cardsOf = place => (place === 0 ? YOUR_CARDS : `Karten von ${NAMES[place]}`);
/** The strip as a whole, which is only heard. */
export const DECISIONS = 'Deine Entscheidungen';
/** Heard after a card of the trick: it led, or came only after yours; and after your own: it is the one you played, or what you said. */
export const LAY = { led: 'ausgespielt', later: 'erst nach deiner', yours: 'gespielt', said: 'gesagt' };
/** A game beside the sign of its suit, where a few of them stand in one row: "Sau", "Solo-Tout", "Wenz". @param {Game} game */
export const besideSign = ({ kind, tout }) => `${kind === 'ruf' ? RANKS[7] : kind === 'wenz' ? WENZ : SOLO}${tout ? `-${TOUT}` : ''}`;
/** Over the KI's choice where that is none of its own numbers, and before the number as it is heard. */
export const KI_FLAG = 'KI';
/** "KI, 57 Prozent" @param {number | null} part */
export const kiSpoken = (part = null) => `${KI_FLAG}${part === null ? '' : `, ${percentSpoken(part)}`}`;

/** The same as `cardDoes` in short words, for behind the name of a card: "sucht die Sau", "gibt 10 Augen mit".
 * @param {Facts} facts @param {number | null} holder the place that has the trick before it, if there is one */
export const inShort = ({ about, who, count, over, does }, holder = null) => {
  const seeks = does.some(({ what }) => what === 'seeks'), other = does.find(({ what }) => what !== 'seeks' && !(what === 'fresh' && about === 'comes'));
  const isOne = who.length < 2, open = isOne ? `${names(who)} kann drüber` : 'noch nicht sicher';
  /** @type {Record<import('./types.ts').About, string>} */
  const stand = {
    comes: 'sucht die Sau', safe: 'kein Gegner kann drüber', higher: count === 1 ? '1 höherer draußen' : `${count} höhere draußen`, ruffed: `${names(who)} ${isOne ? 'kann' : 'können'} stechen`,
    under: `${cardName(over ?? 0)} noch draußen`, top: 'noch nicht sicher', takes: 'Stich sicher', open, misses: 'sticht nicht', ours: 'gehört euch', oursOpen: open, robs: who.length ? `euer Stich, ${open}` : 'schon euer Stich',
  };
  const short = other ? also(other, seeks, who, holder).slice(0, -1) : '';
  // Of these sentences one begins with a suit, which has its capital anywhere.
  return [seeks ? stand.comes : about ? stand[about] : '', other?.what === 'fresh' ? short : short.charAt(0).toLowerCase() + short.slice(1)].filter(Boolean);
};
/** What your card does and what the KI's does, each only what the other does not; and where that is nothing, what both do. There is no `other` where the KI
 * would have played the same, or says nothing.
 * @param {{ card: number, facts: Facts }} own @param {{ card: number, facts: Facts } | null} other @param {number | null} holder @returns {string[]} */
export const cardsDo = (own, other = null, holder = null) => {
  const [mine, its] = [own, other].map(one => (one ? inShort(one.facts, holder) : [])), isAlike = mine.length === its.length && mine.every(what => its.includes(what));
  if (isAlike) return mine.length ? [`Beide: ${mine.join(', ')}.`] : [];
  const says = (/** @type {number} */ card, /** @type {string[]} */ what) => (what.length ? [`${cardName(card)}: ${what.join(', ')}.`] : []);
  return [...says(own.card, mine.filter(what => !its.includes(what))), ...(other ? says(other.card, its.filter(what => !mine.includes(what))) : [])];
};
/** What the KI would have done, in the words of its card or button. Where the engine has decided it says so, and where the KI errs too often nothing else. Whoever
 * said yes against its advice hears which game it would have named then. `trumps` are those of your hand.
 * @param {import('./types.ts').Like} like @param {import('./types.ts').Advice['by']} by @param {string} move */
export const kiSays = (like, by, move, isCard = true, trumps = 0) => {
  if (like === 'weak') return `D${ERRS.slice(1)}.`;
  const what = isCard ? move : `„${move}“`;
  if (by === 'passed') return `Die KI hätte „Weiter“ gesagt, sonst ${what}.`;
  if (like === 'same') return 'Wie die KI.';
  if (by === 'counted') return `Ausgezählt: ${what}.`;
  if (like === 'far') return `Die KI war klar für ${what}.`;
  return `Die KI hätte ${what} ${isCard ? 'gespielt' : 'gesagt'}.${by === 'thin' ? ` ${thin(trumps)}` : ''}`;
};
/** What a card comes to with all hands open: beside the KI's, `other`, or if that is the same one, or the KI says nothing, beside the best of all. `isPlayed`: it
 * is the one that you played, and not another that you ask about. In a Tout no Augen are counted.
 * @param {import('./types.ts').Reached} own @param {import('./types.ts').Reached | null} other @param {import('./types.ts').Reached} best */
export const openCards = (own, other, best, { isTout = false, isPlayed = true } = {}) => {
  const beside = other ?? best, isWon = own.paid > 0, ended = isWon ? 'gewonnen' : 'verloren', isEqual = isTout || own.points === beside.points;
  const says = (/** @type {string} */ what) => `Mit offenen Karten ${what}.`, mine = some(own.points, POINTS), counts = `${own.points} statt ${some(beside.points, POINTS)}`;
  if (isWon !== beside.paid > 0) {
    const turned = isWon ? `${isPlayed ? 'hat' : 'hätte'} das das Spiel gerettet` : isPlayed ? 'war das das Spiel' : 'wäre das das Spiel gewesen';
    return says(isTout ? turned : `${turned}: ${counts}`);
  }
  if (other) return says(isTout ? `gleich: ${ended}` : isEqual ? `gleich: ${mine}, ${ended}` : `${counts}, ${ended} so oder so`);
  if (isTout) return says(ended);
  return says(isEqual ? `die beste: ${mine}, ${ended}` : `waren ${some(best.points, POINTS)} drin, so sind es ${own.points}: ${ended} so oder so`);
};
/** As long as the KI has not answered yet, and as nothing is counted out yet. */
export const KI_ASKED = `${KI_FLAG} …`;
export const OPENING = 'Mit offenen Karten …';
/** In place of what the KI says as long as it does not. That it is on its way says `noTip`. */
export const WITHOUT_KI = 'Ohne KI: nur die offenen Karten';
export const TRY_AGAIN = 'Nochmal versuchen';
/** On the button where the KI is not on the device, and nobody has wanted it yet. @param {number} megabytes */
export const loadKi = megabytes => `KI laden, ${megabytes}\u00a0MB`;
/** On either side of what stands there, heard for ‹ and ›. */
export const STEPS = { back: 'Vorige Entscheidung', on: 'Nächste Entscheidung' };
/** Its marks, for the list of all of them. */
const REVIEW_MARKS = [
  { mark: 'likes', name: `${LIKES.same} ${LIKES.other} ${LIKES.far}`, means: 'Wie die KI. Anders. Die KI war klar für etwas anderes; schlechter muss deine Karte darum nicht sein. Ohne Zeichen: Da irrt die KI zu oft.' },
  { mark: 'opened', name: 'Mit offenen Karten', means: 'So viele Augen wären es, wenn ab da alle vier alles sehen und bestens spielen.' },
  { mark: 'halves', name: 'Goldene und rote Linie', means: 'Mit offenen Karten von hier an gewonnen oder verloren.' },
  { mark: 'later', name: 'Dunkle Karte im Rückblick', means: 'Im Rückblick: Kam erst nach deiner.' },
];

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
  ...REVIEW_MARKS,
  { mark: 'prices', name: 'Preise', means: 'Rufspiel 20, Wenz und Solo 50. Schneider 10, Schwarz noch einmal 10, Laufende je 10, ab drei, im Wenz ab zwei. Tout, Kontra und Re verdoppeln. Kontra und Re, bis die zweite Karte liegt.' },
  { mark: 'keys', name: 'Tasten', means: '1 bis 8 und Pfeile heben, Enter spielt, Leertaste weiter, T Tipp, G Genauer.' },
];

// When something is in the way.
export const NOT_SAVED = 'Hier wird nichts gespeichert.';
export const OTHER_WINDOW = 'Das Spiel läuft in einem anderen Fenster.';
export const PLAY_HERE = 'Hier weiterspielen';
