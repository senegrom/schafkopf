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
/** A number that stays with its word on one line. @param {number} count @param {string} word */
const some = (count, word) => `${count}\u00a0${word}`;
/** How much of a file has come: "41 %". @param {number} part */
const loaded = part => some(Math.floor(part * 100), '%');
/** How large it is: "55 MB". @param {number} bytes */
const megabytes = bytes => some(Math.round(bytes / 1e6), 'MB');

// The cards. A card is suit x 8 + rank.
export const SUITS = ['Eichel', 'Gras', 'Herz', 'Schellen'];
const RANKS = ['Sieben', 'Acht', 'Neun', 'Unter', 'Ober', 'König', 'Zehn', 'Sau'];
/** "Herz-Ober", and where it is spoken "Herz-Ober, Trumpf". @param {number} card */
export const cardName = (card, trump = false) => `${SUITS[card >> 3]}-${RANKS[card & 7]}${trump ? ', Trumpf' : ''}`;
/** @param {number | null} suit */
const suitName = suit => SUITS[suit ?? -1];
/** @param {number | null} suit */
const sau = suit => `${suitName(suit)}-Sau`;
/** What somebody has of a suit who has nothing of it. */
const NONE_OF = ['keine Eichel', 'kein Gras', 'kein Herz', 'keine Schellen'];

/** "Eichel, Gras und Herz" @param {string[]} words */
const all = words => words.join(', ').replace(/, ([^,]*)$/, ' und $1');

// The four at the table, by place: you, left, opposite, right. At a real one nobody tells the page what they are called. Whatever has a name in it takes the four as its last word, and
// without them they are those of this table.
export const NAMES = ['Du', 'Resi', 'Sepp', 'Toni'], NAMES_THERE = ['Du', 'Links', 'Drüben', 'Rechts'];
/** "Du und Toni", "Resi, Sepp und Toni" @param {number[]} places */
export const names = (places, four = NAMES) => all(places.map(place => four[place]));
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
export const dealing = (deal, dealer, four = NAMES) => `Spiel ${number(deal)} · ${four[dealer]} ${verb(dealer, 'deals')}`;
/** Who would play as things stand, and from a Wenz on what he has promised. @param {number} place @param {number} promised */
export const wants = (place, promised, four = NAMES) => `${four[place]} ${verb(place, 'plays')}${promised > 1 ? `, ${atLeast(promised)}` : ''}`;
/** @param {number} place @param {string[]} four */
const hasSie = (place, four) => `${four[place]} ${verb(place, 'has')} einen Sie`;
/** @param {number} place @param {Game} game */
export const plays = (place, game, four = NAMES) => (game.kind === 'sie' ? hasSie(place, four) : `${four[place]} ${verb(place, 'plays')} ${played(game)}`);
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
export const takes = (place, four = NAMES) => (place === 0 ? 'Dein Stich' : `Stich für ${four[place]}`);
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
/** Why there is no tip. Once all of the files have come the network still gets ready, and the tip that was asked for comes after that by itself.
 * @param {import('./types.ts').NoTip} none */
export const noTip = ({ missing, part }) => ({
  loading: part < 1 ? `Lädt noch: ${loaded(part)}` : 'Tipp kommt gleich', failed: 'Kein Tipp: nicht geladen', off: 'Kein Tipp: nicht geladen', late: 'Kein Tipp: dauert zu lange', passed: 'Kein Tipp: Die KI sagt hier Weiter',
  broken: 'Kein Tipp: da ging etwas schief',
})[missing];

// Large over the table.
export const THROWN = 'Zusammengeworfen';
/** @param {number} place */
export const SIE = (place, four = NAMES) => `${hasSie(place, four)}!`;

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
/** Under that choice, where the chosen ones do not play yet, or not now; `part` of what they need has come. Nobody has to know that it is a network. `givenUp`
 * is where only the same choice, made once more, brings the strong ones back. Else what these would cost, so long as they are not chosen. */
export const STRONG = {
  loading: (/** @type {number} */ part) => `Lädt: ${loaded(part)}, bis dahin einfach`,
  failed: () => 'Nicht geladen, es spielen die einfachen',
  givenUp: () => `Nicht geladen. „${OPPONENTS.gross}“ neu wählen.`,
  costs: (/** @type {number} */ bytes) => `${OPPONENTS.gross} braucht ${megabytes(bytes)}`,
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
/** Under that choice: what tips cost, as long as there are none; and then how it is with the KI until it is there. `givenUp` is where only the same choice,
 * made once more, brings it back. That it is there is only heard. */
export const KI = {
  costs: (/** @type {number} */ bytes) => `Tipps brauchen ${megabytes(bytes)}`,
  loading: (/** @type {number} */ part) => `Lädt: ${loaded(part)}`,
  failed: () => 'Nicht geladen, darum keine Tipps',
  givenUp: () => 'Nicht geladen. Tipps neu wählen.',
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
/** @param {Facts['who']} who @param {string} what @param {string[]} four */
const can = (who, what, four) => `${names(who, four)} ${who.length < 2 ? 'kann' : 'können'} ${what}`;
/** Said of those alone who would take a trick from you. @param {Facts['who']} who @param {string[]} four */
const canBeAbove = (who, four) => can(who, 'noch drüber', four);
/** How the trick would stand with this card. Your own partner may always go over it, and takes nothing from you.
 * @param {Facts} facts @param {number} suit of the card @param {string[]} four */
const stands = ({ about, who, count, over, there }, suit, four) => {
  const isOne = who.length < 2, above = canBeAbove(who, four);
  return about && {
    comes: `Die ${sau(suit)} muss kommen.`,
    safe: 'Kein Gegner kann drüber.',
    higher: count === 1 ? '1 höherer ist noch draußen.' : `${count} höhere sind noch draußen.`,
    ruffed: `${names(who, four)} ${isOne ? 'hat' : 'haben'} ${NONE_OF[suit]} mehr.`,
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
 * @param {Facts['does'][number]} one @param {boolean} seeks @param {Facts['who']} who @param {number | null} holder @param {string[]} four */
const also = ({ what, suit, points }, seeks, who, holder, four) => ({
  seeks: '', draws: 'Zieht Trumpf.', runs: 'Läuft davon.', smears: `Schmiert ${some(points, POINTS)}.`, gives: seeks ? `Gibt ${some(points, POINTS)} mit.` : `Gibt ${four[holder ?? 0]} ${some(points, POINTS)}.`,
  adds: who.length ? `${some(points, POINTS)} dazu, ${can(who, 'den Stich noch holen', four)}.` : `${some(points, POINTS)} für ${four[holder ?? 0]}.`,
  lowest: 'Die kleinste, die sicher reicht.', least: `Kostet am wenigsten ${POINTS}.`, frees: `Macht dich in ${suitName(suit)} frei.`,
  fresh: `${suitName(suit)} ${suit === 3 ? 'wurden' : 'wurde'} noch nicht angespielt.`,
})[what];
/** What a card does: one sentence for the trick, and at most one for the card. That the called Sau has to come says already that her suit was not led yet.
 * @param {Facts} facts @param {number} card @param {number | null} holder the place that has the trick before it, if there is one @returns {string[]} */
export const cardDoes = (facts, card, holder, four = NAMES) => {
  const seeks = facts.does.some(({ what }) => what === 'seeks'), other = facts.does.find(({ what }) => what !== 'seeks' && !(what === 'fresh' && facts.about === 'comes'));
  return [seeks ? `Sucht die ${sau(card >> 3)}, sie muss kommen.` : stands(facts, card >> 3, four) ?? '', other ? also(other, seeks, facts.who, holder, four) : ''].filter(Boolean);
};
/** The second choice of the KI, if it is nearly as much for it. @param {string} move */
export const nearly = move => `Fast genauso gern: ${move}.`;
/** Another card than the KI's own first choice: that is what counting has found. @param {string} card @param {string} own */
export const countedOut = (card, own) => `Die KI allein hätte ${own} gespielt. Durchgerechnet bringt ${card} mehr.`;
/** What a reason is for, where it is one for any trump or any plain card, and not for this very one. @type {Partial<Record<import('./types.ts').Rule, string>>} */
const FOR = { draws: ' Trumpf', helps: ' Trumpf', plain: ' Farbe' };
/** Why the KI does so, by a rule of thumb that it keeps to here (reasons.js). What such a sentence says of the deal is so, by all that you can know.
 * @param {import('./types.ts').Reason} reason */
export const because = ({ rule, who = 0, card = 0, count = 0, class: level = 0 }, four = NAMES) => `Warum${FOR[rule] ?? ''}: ${{
  draws: 'Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen.', helps: 'Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen.', stops: 'Die Gegner haben keinen Trumpf mehr, jetzt kommt Farbe.',
  seeks: `Wer nicht spielt, sucht die Sau.${who ? '' : ' Dann zeigt sich, wer mitspielt.'}`, plain: 'Wer nicht spielt, kommt nicht mit Trumpf raus.', sau: 'Im Wenz geht über eine Sau nur ein Unter.',
  leaves: `Den Stich hat ${four[who]}, und ihr gehört zusammen.`, smears: 'Der Stich ist euch sicher, also wird geschmiert.',
  little: `${who ? `Den Stich hat ${four[who]}` : 'Der Stich ist den Gegnern'} sicher, also keine Augen dazu.`,
  takes: `${some(count, POINTS)} liegen schon da, und nach dir kommt keiner mehr.`, home: `Nach dir kommt keiner mehr, da ist die ${cardName(card)} sicher daheim.`,
  weak: `Für ein Spiel fehlen dir ${count > 3 ? 'hohe ' : ''}Trümpfe.`, higher: level > 4 ? 'Für ein Solo fehlen dir Trümpfe.' : 'Für einen Wenz fehlen dir Unter, für ein Solo Trümpfe.', strong: `Das ist Trumpf genug für ein ${CLASSES[level]}.`,
  short: `Von ${suitName(card >> 3)} hast du nur ${some(count, count > 1 ? 'Karten' : 'Karte')}, da bist du schnell frei.`, fat: `Bei der gerufenen Sau ist ${(card & 7) === 5 ? 'dein' : 'deine'} ${cardName(card)} gut aufgehoben.`,
  kontra: `Deine hohen Trümpfe fehlen ${four[who]}.`, unsure: 'Für ein Kontra fehlen dir sichere Trumpfstiche.',
}[rule]}`;
/** Under the shares. */
export const SURE = 'Prozent heißt: So klar ist die KI dafür. Ob du gewinnst, sagt das nicht.';
/** Which game it would be, after "Tipp: Ich spiele". @param {Game} game */
export const likes = game => `Am liebsten ${played(game)}.`;
/** After "Tipp: Weiter", where you could name none but a higher game: `least` is the lowest class of these. @param {number} least */
export const onlyHigher = least => `Möglich wäre nur ${least > 5 ? 'ein Tout' : least > 4 ? 'ein Solo' : 'ein Wenz oder ein Solo'}.`;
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
  kontra: `Verdoppelt alles. ${tout ? 'Euch reicht weiter ein Stich.' : `Euch reichen weiter ${some(60, POINTS)}.`}`,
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
  { mark: 'ki', name: 'KI', means: 'Dieselbe, die als „stark“ gegen dich spielt.' },
  { mark: 'tip', name: 'Fähnchen Tipp', means: 'Das würde die KI tun. Sie weiß nur, was du auch weißt.' },
  { mark: 'clear', name: `Helles Fähnchen, ${percent(.57)}`, means: 'Auch das ist der Tipp, und so klar ist die KI dafür. Ob du gewinnst, sagt das nicht.' },
  { mark: 'share', name: `Dunkles Fähnchen, ${percent(.35)}`, means: 'Eine andere Karte, und so klar ist die KI für die. Schlechter muss sie nicht sein.' },
  { mark: 'sure', name: 'sicher', means: 'Kein Gegner kann mehr drüber, nach allem, was du wissen kannst.' },
  { mark: 'prices', name: 'Preise', means: 'Rufspiel 20, Wenz und Solo 50. Schneider 10, Schwarz noch einmal 10, Laufende je 10, ab drei, im Wenz ab zwei. Tout, Kontra und Re verdoppeln. Kontra und Re, bis die zweite Karte liegt.' },
  { mark: 'keys', name: 'Tasten', means: '1 bis 8 und Pfeile heben, Enter spielt, Leertaste weiter, T Tipp, G Genauer.' },
];

// With real cards: what a game at another table costs, and how the evening stands there. The four sit as whoever holds the phone sees them.
export const PRICE = 'Abrechnung';
/** What this and a whole game with real cards stand under. */
export const REAL_TABLE = 'Am echten Tisch';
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
/** The same in a deal that has ended early: so many as the cards have shown, if there may be more. @param {import('./types.ts').Ledger} real */
export const runsSoFar = ({ early, told: { kind }, priced: { laufende } }) => {
  const [least, most] = early?.told.kind === kind ? early.runs : [0, 0], words = runsFrom(laufende?.[0]);
  return least === most ? words : least ? `${RUNS}, mind. ${least}` : `${words}?`;
};
/** What lies in the tricks of such a deal, for whoever counts the rest: over it that these are no more than that, and then both sides. Nothing as long as one cannot say who plays
 * together, nor in a Tout, where nobody counts them. @param {import('./types.ts').Ledger} real @returns {string[]} */
export const augenSoFar = ({ early, told: { declarer, partner, kind, tout } }) => {
  const all = early?.taken.reduce((sum, taken) => sum + taken, 0);
  if (!early || !all || tout || declarer === null || !kind || kind === 'sie' || kind === 'ruf' && partner === null) return [];
  const theirs = early.taken[declarer] + (partner === null ? 0 : early.taken[partner]);
  return [`${POINTS} bisher`, `Spieler ${theirs}, Gegner ${all - theirs}`];
};
/** One of the two numbers, as it is heard: "71 Augen". @param {keyof typeof COUNTED} part @param {number} count */
export const numberOf = (part, count) => some(count, COUNTED[part]);
/** The buttons on either side of it, which are only heard. @param {keyof typeof COUNTED} part @param {boolean} up */
export const stepOf = (part, up) => `${up ? 'Mehr' : 'Weniger'} ${COUNTED[part]}`;
/** What everybody has without the game that stands above it: it is not written down yet. */
export const BEFORE = 'Bisher';
export const WRITE = 'Aufschreiben';
export const WRITTEN = 'Aufgeschrieben';
const TAKEN_BACK = 'Zurückgenommen';
/** The same game was told by hand just before, and at the real table as well. */
const TWICE_QUESTION = 'Steht schon da. Nochmal?';
export const CLOSE = 'Schließen';
/** What "Zurück" does first, as long as anything is told that is not written down. */
export const CLEAR = 'Eingabe leeren';
/** What it takes back after that: who played, and what he got for it. @param {import('./types.ts').Ledger['last']} last */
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
/** @param {NonNullable<import('./types.ts').Ledger['news']>} news @param {import('./types.ts').Told} told @param {number[]} totals */
const newsOf = (news, { tout }, totals) => {
  // Of an evening with more games than are kept something stays in the totals.
  if (!('part' in news)) return { written: WRITTEN, back: TAKEN_BACK, cleared: 'Eingabe geleert', nothing: totals.some(total => total !== 0) ? 'Weiter zurück geht es nicht' : 'Noch nichts aufgeschrieben' }[news.what];
  if (news.what === 'lacks') return Object.entries(ASKED).find(([part]) => part === news.part)?.[1] ?? '';
  return news.part === 'schwarz' && tout ? 'Im Tout zählt Schwarz nicht' : CANNOT[news.part] ?? '';
};
/** The line over the totals: whether they shall all go; why something cannot be, or what is missing; what the game comes to; and else that nothing is kept.
 * @param {Pick<import('./types.ts').Ledger, 'told' | 'priced' | 'news' | 'totals' | 'asks' | 'saved'>} real */
export const realLine = ({ told, priced: { price }, news, totals, asks, saved }) => {
  if (asks) return asks === 'twice' ? TWICE_QUESTION : RESTART_QUESTION;
  if (news) return newsOf(news, told, totals);
  return price ? outcome(price) : saved ? '' : NOT_SAVED;
};

// A whole game with real cards, told by whoever holds the phone.
export const WHOLE = 'Ganzes Spiel';
/** Under that word, on the button that leads there for the first time: what its tips cost. @param {number} bytes */
export const LOADS_ONCE = bytes => `lädt einmal ${Math.round(bytes / 1e6)} MB`;
/** The way back to the other table, which is only heard. */
export const LEAVE = `Zurück zu ${names([1, 2, 3])}`;
/** What is played, in the bar, where there is less room than at the other table: "Links: Gras-Sau". @param {number} place @param {Game} game */
export const playsThere = (place, game) => (game.kind === 'sie' ? plays(place, game, NAMES_THERE) : `${NAMES_THERE[place]}: ${game.kind === 'ruf' ? sau(game.suit) : gameName(game)}`);
/** What is asked there, one thing after another. */
export const ASKED_THERE = {
  dealer: 'Wer gibt?',
  hand: (/** @type {number} */ left) => `Deine Karten, noch ${left}`,
  plays: ASKED.declarer,
  game: (/** @type {number} */ place) => (place === 0 ? LINE.name : `Was spielt ${NAMES_THERE[place]}?`),
  card: (/** @type {number} */ place) => `${NAMES_THERE[place]}: was liegt?`,
  who: { sie: 'Wer hat einen Sie?', higher: 'Wer spielt höher?', kontra: 'Wer sagt Kontra?', re: 'Wer sagt Re?', tout: 'Wer sagt Tout?' },
  /** In place of a card that was wrong. @param {number} card @param {boolean} isOwn */
  instead: (card, isOwn) => `Was ${isOwn ? 'hast du' : 'lag'} statt ${cardName(card)}?`,
};
/** On a place, heard: that he deals, and that his card was another one. @param {number} place */
export const dealsThere = place => `${NAMES_THERE[place]} ${verb(place, 'deals')}`;
/** @param {string} name @param {number} card @param {boolean} trump */
export const wrongThere = (name, card, trump) => `${name}: ${cardName(card, trump)}, ändern`;
/** What can be told beside that, on buttons. */
export const ASIDES = { sie: 'Sie', higher: 'Höheres Spiel', kontra: said({ word: 'kontra' }), re: said({ word: 're' }), tout: TOUT };
export const NOBODY = 'Keiner';
export const CHANGE = 'Karte ändern';
/** Somebody lays his cards down, or all see how it ends, and nobody plays on. Under it, where there is room. */
export const EARLY = 'Schon aus', NOT_PLAYED_OUT = 'Rest nicht ausgespielt';
export const WRONG = 'Welche stimmt nicht?';
/** Who plays, and which game, on the two buttons that put it right. @param {number} place */
export const playerThere = place => `Es spielt: ${SEATS[place]}`;
/** @param {Game} game */
export const gameThere = game => `Spiel: ${game.kind === 'ruf' ? sau(game.suit) : gameName(game)}`;
/** Who has said Kontra or Re, on the button that puts it right: "Kontra: Drüben", "Kontra: Keiner". @param {'kontra' | 're'} word @param {number | null} place */
export const saidThere = (word, place) => `${ASIDES[word]}: ${place === null ? NOBODY : SEATS[place]}`;
export const YOUR_HAND = 'Dein Blatt';
/** Under "Aufschreiben", which goes on at once, and under the way on without it. */
export const AND_ON = 'und nächstes Spiel';
export const NOT_WRITTEN = 'ohne Aufschreiben';
/** The deal that is being told goes, and the next one comes. */
export const LEFT_OUT = 'dieses weglassen';
export const TIPS_THERE = { immer: 'an', aus: TIPS_WHEN.aus };
/** Why somebody cannot have played this, or named it, in which he has promised that much; and in which trick, if that is an earlier one.
 * @param {Extract<import('./types.ts').RealNews, { what: 'refused' }>} news @param {Pick<import('./types.ts').View, 'game' | 'promised'> | null} view */
const refusedThere = ({ refused: { place, reason, suit }, trick, isNaming = false }, view) => {
  const who = NAMES_THERE[place ?? 0], isYou = place === 0, has = verb(place ?? 0, 'has'), isName = isNaming || view !== null && !view.game, closed = (/** @type {import('./types.ts').Why['reason']} */ reason) => why({ reason, suit }, view?.promised ?? 0);
  return `${trick === null ? '' : `${trick}. Stich: `}${{
    turn: 'Dann wäre ein anderer dran', yours: 'Die hast du selbst', theirs: 'Die ist nicht in deinem Blatt', fallen: 'Die ist schon gefallen', never: 'So kann es nicht gewesen sein',
    shown: `${who} ${isYou ? 'hattest' : 'hatte'} ${suit === null ? 'keinen Trumpf' : NONE_OF[suit]}`, kept: `${who} ${has} die ${sau(suit)} nicht`,
    trump: `${who} ${isYou ? 'musst' : 'muss'} Trumpf zugeben`, suit: `${who} ${isYou ? 'musst' : 'muss'} ${suitName(suit)} zugeben`, own: isName ? (isYou ? closed('own') : `${who} hat sie selbst`) : `${who} ${has} die ${sau(suit)} gerufen`,
    missing: isYou ? closed('missing') : `${who} fehlt ${suitName(suit)}`, sought: closed('sought'), stays: closed('stays'), only: closed('only'), less: closed('less'),
  }[reason]}`;
};
/** What the line says there for a moment. @param {NonNullable<import('./types.ts').RealNews>} news @param {import('./types.ts').View | null} view */
export const newsThere = (news, view) => {
  switch (news.what) {
    case 'refused': return refusedThere(news, view);
    case 'deals': return dealsThere(news.place);
    case 'swapped': return `Mit ${cardName(news.cards[1])} getauscht`;
    default: return { changed: 'Geändert', only: 'Dann stimmt eine frühere nicht', thrown: THROWN, back: TAKEN_BACK, eight: 'Du hast schon acht' }[news.what];
  }
};

// When something is in the way.
export const NOT_SAVED = 'Hier wird nichts gespeichert.';
export const OTHER_WINDOW = 'Das Spiel läuft in einem anderen Fenster.';
export const PLAY_HERE = 'Hier weiterspielen';
