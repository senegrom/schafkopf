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
/** What the bill is counted in, and not the Augen of a trick. @param {number} points */
const ofTheBill = points => `${number(points)}\u00a0Punkte`;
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
/** As long as the files of the KI are on their way. @param {number} part */
export const kiLoads = part => `Lädt noch: ${loaded(part)}`;
/** Why there is no tip. Once all of the files have come the network still gets ready, and the tip that was asked for comes after that by itself.
 * @param {import('./types.ts').NoTip} none */
export const noTip = ({ missing, part }) => ({
  loading: part < 1 ? kiLoads(part) : 'Tipp kommt gleich', failed: 'Kein Tipp: nicht geladen', off: 'Kein Tipp: nicht geladen', late: 'Kein Tipp: dauert zu lange', passed: 'Kein Tipp: Die KI sagt hier Weiter',
  broken: 'Kein Tipp: da ging etwas schief',
})[missing];

/** As you lift a card, where you only want to be warned: what it costs beside that of the KI; or in the first trick, where nobody knows that, that the KI is clearly for another.
 * @param {number | 'far'} warning */
export const warnsOf = warning => (warning === 'far' ? 'Die KI rät ab' : `Kostet im Schnitt ${ofTheBill(warning)}`);
/** The same as it is heard, with the card that it is about. @param {number | 'far'} warning @param {number} card */
export const warnsSpoken = (warning, card) => `${cardName(card)}: ${warnsOf(warning)}.`;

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
/** Under that, where it cannot be otherwise: between the two you are warned. */
export const TWICE_TO_WARN = 'Nötig für „nur warnen“';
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
export const TIPS_WHEN = { aus: 'aus', warnen: 'nur warnen', wunsch: 'auf Wunsch', immer: 'immer' };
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
/** Of a suit that somebody has no more. @param {Facts['who']} who @param {number} suit @param {string[]} four */
const lack = (who, suit, four = NAMES) => `${names(who, four)} ${who.length < 2 ? 'hat' : 'haben'} ${NONE_OF[suit]}`;
/** @param {Facts['who']} who @param {string} what @param {string[]} four */
const can = (who, what, four) => `${names(who, four)} ${who.length < 2 ? 'kann' : 'können'} ${what}`;
/** Said of those alone who would take a trick from you. @param {Facts['who']} who @param {string[]} four */
const canBeAbove = (who, four) => can(who, 'noch drüber', four);
/** How the trick would stand with this card. Your own partner may always go over it, and takes nothing from you.
 * @param {Facts} facts @param {number} suit of the card @param {string[]} four */
const stands = ({ about, who, count, over, there }, suit, four) => {
  const above = canBeAbove(who, four);
  return about && {
    comes: `Die ${sau(over === null ? suit : over >> 3)} muss kommen.`,
    safe: 'Kein Gegner kann drüber.',
    higher: count === 1 ? '1 höherer ist noch draußen.' : `${count} höhere sind noch draußen.`,
    ruffed: `${lack(who, suit, four)} mehr.`,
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
 * @param {Facts['does'][number]} one @param {boolean} comes that the called Sau has to come @param {Facts['who']} who @param {number | null} holder @param {string[]} four */
const also = ({ what, suit, points }, comes, who, holder, four) => ({
  seeks: '', draws: 'Zieht Trumpf.', runs: 'Läuft davon.', smears: `Schmiert ${some(points, POINTS)}.`, gives: comes ? `Gibt ${some(points, POINTS)} mit.` : `Gibt ${four[holder ?? 0]} ${some(points, POINTS)}.`,
  adds: who.length ? `${some(points, POINTS)} dazu, ${can(who, 'den Stich noch holen', four)}.` : `${some(points, POINTS)} für ${four[holder ?? 0]}.`,
  lowest: 'Die kleinste, die sicher reicht.', least: `Kostet am wenigsten ${POINTS}.`, frees: `Macht dich in ${suitName(suit)} frei.`,
  fresh: `${suitName(suit)} ${suit === 3 ? 'wurden' : 'wurde'} noch nicht angespielt.`,
})[what];
/** What a card does: one sentence for the trick, and at most one for the card. That the called Sau has to come says already that her suit was not led yet.
 * @param {Facts} facts @param {number} card @param {number | null} holder the place that has the trick before it, if there is one @returns {string[]} */
export const cardDoes = (facts, card, holder, four = NAMES) => {
  const seeks = facts.does.some(({ what }) => what === 'seeks'), other = facts.does.find(({ what }) => what !== 'seeks' && !(what === 'fresh' && facts.about === 'comes'));
  return [seeks ? `Sucht die ${sau(card >> 3)}, sie muss kommen.` : stands(facts, card >> 3, four) ?? '', other ? also(other, facts.about === 'comes', facts.who, holder, four) : ''].filter(Boolean);
};
/** The second choice of the KI, if it is nearly as much for it. @param {string} move */
export const nearly = move => `Fast genauso gern: ${move}.`;
/** Another card than the KI's own first choice: that is what counting has found. @param {string} card @param {string} own */
export const countedOut = (card, own) => `Die KI allein hätte ${own} gespielt. Durchgerechnet liegt ${card} vorn.`;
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
/** At the right end of each row, what its card brings less than the tip: "−7", or "≈" where that is hardly any difference. @param {number} points */
export const lessThanTip = points => (points ? costMark(points) : '≈');
/** The same after the name of the card. @param {number} points */
export const lessSpoken = points => `im Schnitt ${points ? `${ofTheBill(points)} weniger` : 'kaum ein Unterschied'}`;
/** In their place as long as it is being counted; and under them what they are, or that they cannot be had. That they have come is only heard. */
export const LESS_ASKED = '…';
export const LESS = 'Rechts: so viele Punkte weniger als der Tipp, im Schnitt.';
export const LESS_LOST = 'Was die anderen kosten, ließ sich nicht ausrechnen.';
export const LESS_IS_THERE = 'Die Punkte sind ausgerechnet.';
/** Which game it would be, after "Tipp: Ich spiele". @param {Game} game */
export const likes = game => `Am liebsten ${played(game)}.`;
/** After "Tipp: Weiter", where you could name none but a higher game: `least` is the lowest class of these. @param {number} least */
export const onlyHigher = least => `Möglich wäre nur ${least > 5 ? 'ein Tout' : least > 4 ? 'ein Solo' : 'ein Wenz oder ein Solo'}.`;
/** "Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, dazu 1 Sau, in Eichel frei.", and for a Wenz "Dein Blatt: 3 Unter, dazu 2 Sauen, in Gras frei." Where `isNamed` is
 * false nobody sees yet which game that is: "Dein Blatt für einen Wenz: 3 Unter, …".
 * @param {import('./types.ts').Strength} hand @param {Game} game */
export const yourHand = ({ trumps, ober, unter, saus, free }, game, isNamed = true) => {
  const isWenz = game.kind === 'wenz', high = [ober ? some(ober, 'Ober') : '', unter ? some(unter, 'Unter') : ''].filter(Boolean), isAll = ober + unter === trumps;
  const among = isWenz || !high.length ? '' : trumps === 1 ? `ein ${ober ? 'Ober' : 'Unter'}` : isAll && high.length === 1 ? `alles ${ober ? 'Ober' : 'Unter'}` : `${isAll ? '' : 'davon '}${all(high)}`;
  return `Dein Blatt${isNamed ? '' : ` für ${played(game)}`}: ${[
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

// What you can keep count of: the two fields at the table, what is known of the others, and the sheet behind that. All of it is certain, but for what the KI guesses.
export const TALLY = 'Mitzählen';
/** Under that word, where it is chosen. */
export const TALLY_OF = 'Trumpf, Farben, Augen';
export const OUT = 'Noch draußen';
const TRUMP = 'Trumpf';
export const SUITS_OUT = 'Farben';
/** Over the trumps that the others still have: "Trumpf 4". @param {number} count */
export const trumpsOut = count => `${TRUMP} ${count}`;
/** The trumps, or a plain suit. @param {number | null} suit */
export const sortName = suit => (suit === null ? TRUMP : suitName(suit));
/** Who plays together, in one word: "Ihr", "sie", or whoever plays alone. @param {number[]} places @param {string[]} four */
const sideName = (places, four) => (places.length === 1 ? four[places[0]] : places.includes(0) ? 'Ihr' : 'sie');
/** The Augen of a side and what it still lacks, as one counts them: "Ihr 17, fehlen 43", with a tick once it has won.
 * @param {import('./types.ts').Side} side */
export const sideHas = ({ places, points, lacks, won }, four = NAMES) => `${sideName(places, four)} ${points}${won ? ' ✓' : lacks ? `, fehlen ${lacks}` : ''}`;
/** Both in few words, where there is little room: "Ihr 17 : 21". @param {import('./types.ts').Side[]} sides */
export const bothHave = ([ours, theirs], four = NAMES) => `${sideName(ours.places, four)} ${ours.points} : ${theirs.points}`;
/** As long as one cannot know who plays together: "Du 11, Resi 28". @param {number[]} taken @param {number[]} places */
export const eachHas = (taken, places, four = NAMES) => places.map(place => `${four[place]} ${taken[place]}`).join(', ');
/** Whose the called Sau can be, under "Gras-Sau:". @param {number[]} places */
export const sauWith = (places, four = NAMES) => (places.length > 2 ? 'noch offen' : places.length > 1 ? places.map(place => four[place]).join(' oder ') : `hat ${four[places[0]]}`);
/** @param {number} suit */
export const sauOf = suit => `${sau(suit)}:`;
/** What is heard of that as a side: "Ihr 17 Augen, es fehlen 43". @param {import('./types.ts').Side} side @param {string[]} four */
const sideSpoken = ({ places, points, lacks, won }, four) => `${sideName(places, four)} ${some(points, POINTS)}${won ? ', gewonnen' : lacks ? `, es fehlen ${lacks}` : ''}`;
/** The Augen as they are heard, nothing in a Tout. @param {Pick<import('./types.ts').Tally, 'taken' | 'sides'>} tally */
export const augenSpoken = ({ taken, sides }, four = NAMES) => (sides ? `${sides.map(side => sideSpoken(side, four)).join(', ')}.` : taken ? `${eachHas(taken, [0, 1, 2, 3], four)} ${POINTS}.` : '');
/** The two fields, which lead to the sheet: what is out, by its number and by name. @param {number | null} suit @param {number[]} cards */
export const outSpoken = (suit, cards) => `${suit === null ? some(cards.length, cards.length === 1 ? TRUMP : 'Trümpfe') : `${suitName(suit)} ${cards.length}`}${cards.length ? `: ${cards.map(card => cardName(card)).join(', ')}` : ''}.`;
/** What somebody has none of, after his name: "hat keinen Trumpf mehr". @param {(number | null)[]} suits @param {Facts['who']} who */
const lacksAll = (suits, who, four = NAMES) => `${names(who, four)} ${who.length < 2 ? 'hat' : 'haben'} ${all(suits.map(suit => (suit === null ? 'keinen Trumpf' : NONE_OF[suit])))} mehr`;
/** At a seat, heard. @param {number} place @param {(number | null)[]} suits */
export const freeSpoken = (place, suits, four = NAMES) => lacksAll(suits, [/** @type {import('./types.ts').Place} */ (place)], four);
/** What has just become certain: "Toni hat keinen Trumpf mehr", "Kein Gras mehr draußen", "Toni hat die Gras-Sau". @param {import('./types.ts').News} news */
export const newsOut = (news, four = NAMES) => {
  if (news.what === 'sau') return `${four[news.place]} hat die ${sau(news.suit)}`;
  if (news.what === 'free') return lacksAll([news.suit], news.places, four);
  const none = news.suit === null ? 'kein Trumpf' : NONE_OF[news.suit];
  return `${none.charAt(0).toUpperCase()}${none.slice(1)} mehr draußen`;
};
/** Under who can have what. */
export const SURELY = 'Sicher, nach allem, was du weißt.';
/** Whether somebody has any of them. */
export const HAS = { free: 'frei', has: 'hat', may: 'vielleicht' };
/** What a lifted card does, in the line and after its name, and nothing where there is nothing to be said: "Herz-Ober: Stich sicher". All of it is so by what you can know.
 * @param {number} card @param {Facts} facts */
export const liftedDoes = (card, { about, who, count, over, does }, four = NAMES) => {
  const one = who.length === 1 ? four[who[0]] : '', above = one ? `${one} kann drüber` : 'noch nicht sicher', seeks = does.some(({ what }) => what === 'seeks');
  // Behind the name of another suit, or of its Sau, it has to be said which one comes.
  const comes = over === null || over >> 3 === card >> 3 ? 'die Sau muss kommen' : `die ${sau(over >> 3)} kommt`;
  const stand = about && {
    comes: seeks ? 'sucht die Sau' : comes, safe: 'Stich sicher', higher: count === 1 ? '1 höherer draußen' : `${count} höhere draußen`,
    ruffed: one ? `${one} kann stechen` : 'kann gestochen werden', under: `${RANKS[(over ?? 0) & 7]} noch draußen`, top: one ? `${one} kann stechen` : 'noch nicht sicher', takes: 'Stich sicher', open: above, misses: 'sticht nicht',
    ours: 'gehört euch', oursOpen: above, robs: who.length ? above : 'schon euer Stich',
  }[about];
  return stand ? `${cardName(card)}: ${stand}` : again(card);
};
/** What the KI thinks of the cards that are out, in place of what is certain; and under it, that it is a guess. */
export const GUESS = 'Die KI schätzt';
export const GUESS_MEANS = 'So oft liegt die Karte dort. Sicher ist es nicht.', GUESS_MEANS_THERE = 'Grob geschätzt: Gegen Menschen ist das nicht erprobt.';
export const GUESS_NOTHING = 'Dazu weiß die KI auch nichts.';
/** How likely a card is with somebody: never all and never nothing, but where he cannot have it. @param {number} part */
export const guessed = part => (part === 0 ? '–' : `${Math.max(1, Math.min(99, Math.round(part * 100)))} %`);
/** @param {number} part */
export const guessedSpoken = part => (part === 0 ? 'hat sie nicht' : `${Math.max(1, Math.min(99, Math.round(part * 100)))} Prozent`);
/** Why it says nothing. `part` of its files has come. @param {import('./types.ts').NoGuess} none */
export const noGuess = ({ missing, part }) => ({
  turn: 'Die KI schätzt, wenn du dran bist.', loading: part < 1 ? `${kiLoads(part)}.` : 'Die KI kommt gleich.', failed: 'Die KI ist nicht geladen.', off: 'Die KI ist nicht geladen.', late: 'Das dauert der KI zu lange.',
  broken: 'Da ging etwas schief.',
})[missing];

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
/** Under what was played: "Spiel 12 · gewonnen mit 71 · 5 von 8 wie die KI", without an end if the deal was thrown in, and without the KI while there is nothing to count. In a list its number stands elsewhere.
 * @param {number | null} deal @param {string} ended @param {number} same @param {number} counted */
export const asTheKi = (deal, ended = '', same = 0, counted = 0) => [deal === null ? '' : `Spiel ${number(deal)}`, ended, counted ? `${same} von ${counted} wie die KI` : ''].filter(Boolean).join(' · ');
/** The same with what your cards have cost in all: "Spiel 12 · gewonnen mit 71 · 12 Punkte verschenkt". @param {number} deal @param {string} ended @param {number} points */
export const gaveAway = (deal, ended, points) => `${asTheKi(deal, ended)} · ${points ? ofTheBill(points) : 'nichts'} verschenkt`;
/** How the deal ended for your side: "verloren mit 57". In a Tout no Augen are counted. @param {boolean} isWon @param {number | null} points */
export const endedWith = (isWon, points = null) => `${isWon ? 'gewonnen' : 'verloren'}${points === null ? '' : ` mit ${points}`}`;
/** Over a column of the strip: "2." for a trick, and what a Kontra or a Re makes of the deal, with "1." before it if that was asked once more as the first card lay. For any
 * other word a bubble is drawn there.
 * @param {Pick<import('./types.ts').Step, 'kind' | 'trick'> & { repeats?: boolean }} step */
export const column = ({ kind, trick, repeats = false }) => (trick !== null ? `${trick + 1}.` : ['kontra', 're'].includes(kind) ? `${repeats ? '1.' : ''}${times(kind === 're' ? 4 : 2)}` : '');
/** What stands below it, and nothing where the KI has nothing to say. @type {Partial<Record<import('./types.ts').Like, string>>} */
export const LIKES = { same: '✓', other: '·', far: '≠' };
/** In place of the last of these, what your card has cost: "−7". @param {number} points */
export const costMark = points => number(-points);
/** The strip is one control, and says where it stands: "2. Stich, Gras-Zehn, die KI klar anders, zu gewinnen vorher und nachher, 3 von 8", or with a word to which
 * `question` "Kontra? Nein, wie die KI, 1 von 8". `move` is in the words of its card or button; `before` and `after`: with open cards your side would win from there on,
 * null where that is not known; `cost`: so many points your card has cost, where that is known, "im Schnitt 7 Punkte weniger"; and it is the `nth` of so many `steps`.
 * @param {{ question: string, trick: number | null, move: string, like: import('./types.ts').Like | null, cost?: number | null, before: boolean | null, after: boolean | null, nth: number, steps: number }} stands */
export const stepSpoken = ({ question, trick, move, like, cost = null, before, after, nth, steps }) => [
  ...(trick !== null ? [`${trick + 1}. Stich`, move] : [`${question} ${move}`]),
  like ? { same: 'wie die KI', other: 'die KI anders', far: cost ? `im Schnitt ${ofTheBill(cost)} weniger` : 'die KI klar anders', passed: 'die KI hätte gepasst', tout: 'die KI ohne Tout' }[like] : '',
  before === null ? '' : !before ? 'nicht zu gewinnen' : after ? 'zu gewinnen vorher und nachher' : 'zu gewinnen vorher, nachher nicht mehr',
  `${nth} von ${steps}`,
].filter(Boolean).join(', ');
/** What both sides had just before: "Ihr 17, sie 0 Augen", and in a Tout the tricks. Whoever plays alone is named. @param {number[][]} sides yours first, by places
 * @param {number[]} counts */
export const bothHad = ([yours, theirs], [own, other], isTout = false, four = NAMES) =>
  `${yours.length > 1 ? 'Ihr' : four[yours[0]]} ${own}, ${theirs.length > 1 ? 'sie' : four[theirs[0]]} ${isTout ? TRICKS(other) : `${other} ${POINTS}`}`;
/** What became of the trick: "Stich für Sepp: 21". In a Tout no Augen are counted. @param {number} place @param {number | null} points */
export const tookIt = (place, points = null, four = NAMES) => `${takes(place, four)}${points === null ? '' : `: ${points}`}`;
/** Whose cards lie in a row. @param {number} place */
export const cardsOf = (place, four = NAMES) => (place === 0 ? YOUR_CARDS : `Karten von ${four[place]}`);
/** At the end of such a row, heard for the backs of those that nobody has seen. @param {number} count */
export const closedCards = count => `${count} ${count > 1 ? 'Karten' : 'Karte'} verdeckt`;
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

/** The same as `cardDoes` in short words, for behind the name of a card: "sucht die Sau", "gibt 10 Augen mit". All hands lie open above it. So of somebody who could have
 * done something, for all that you knew, it says only what is so: that he is still to come, or has none of a suit; and of the highest card of a suit only that it is that. That
 * the card empties a suit of yours is told beside anything else that it does. In a Tout nobody counts Augen.
 * @param {Facts} facts @param {number} card @param {number | null} holder the place that has the trick before it, if there is one */
export const inShort = ({ about, who, count, over, does }, card, holder = null, isTout = false, four = NAMES) => {
  const seeks = does.some(({ what }) => what === 'seeks'), later = `${names(who, four)} ${who.length < 2 ? 'kommt' : 'kommen'} noch`, suit = card >> 3;
  const others = does.filter(({ what }) => what !== 'seeks' && !(what === 'fresh' && about === 'comes') && !(isTout && ['smears', 'gives', 'adds', 'least'].includes(what)));
  /** @type {Record<import('./types.ts').About, string>} */
  const stand = {
    comes: 'die Sau muss kommen', safe: 'kein Gegner kann drüber', higher: count === 1 ? '1 höherer draußen' : `${count} höhere draußen`, ruffed: lack(who, suit, four),
    under: `${cardName(over ?? 0)} noch draußen`, top: ['höchste Eichel', 'höchstes Gras', 'höchstes Herz', 'höchste Schellen'][suit], takes: 'Stich sicher', open: `sticht, ${later}`, misses: 'sticht nicht',
    ours: 'gehört euch', oursOpen: `gehört euch, ${later}`, robs: who.length ? `euer Stich, ${later}` : 'schon euer Stich',
  };
  const says = (/** @type {Facts['does'][number]} */ one) => {
    if (one.what === 'fresh') return 'neue Farbe';
    const words = one.what === 'adds' && who.length ? `${some(one.points, POINTS)} dazu, ${later}` : also(one, about === 'comes', who, holder, four).slice(0, -1);
    return words.charAt(0).toLowerCase() + words.slice(1);
  };
  return [seeks ? 'sucht die Sau' : about ? stand[about] : '', ...others.filter(({ what }, nth) => !nth || what === 'frees').map(says)].filter(Boolean);
};
/** What your card does and what the KI's does, each only what the other does not; and where that is nothing, what both do: "Gras-Acht: sticht nicht. Gras-Neun auch." There
 * is no `other` where the KI would have played the same, or says nothing.
 * @param {{ card: number, facts: Facts }} own @param {{ card: number, facts: Facts } | null} other @param {number | null} holder @returns {string[]} */
export const cardsDo = (own, other = null, holder = null, isTout = false, four = NAMES) => {
  const [mine, its] = [own, other].map(one => (one ? inShort(one.facts, one.card, holder, isTout, four) : []));
  const says = (/** @type {number} */ card, /** @type {string[]} */ what) => (what.length ? [`${cardName(card)}: ${what.join(', ')}.`] : []);
  if (other && mine.join() === its.join()) return says(own.card, mine).map(words => `${words} ${cardName(other.card)} auch.`);
  return [...says(own.card, mine.filter(what => !its.includes(what))), ...(other ? says(other.card, its.filter(what => !mine.includes(what))) : [])];
};
/** What the KI would have done, in the words of its card or button, and whether it was sure of that or has counted it out; or that its card is another one than yours, and makes
 * no difference (`isAlike`). Where it is no measure for what you have done it says only what it would have done itself.
 * @param {import('./types.ts').Like} like @param {import('./types.ts').Advice['by']} by @param {string} move */
export const kiSays = (like, by, move, isCard = true, isAlike = false) => {
  const what = isCard ? move : `„${move}“`;
  switch (like) {
    case 'passed': return 'Die KI hätte „Weiter“ gesagt und nennt darum kein Spiel.';
    case 'tout': return `Die KI hätte ${what} gesagt, an einen Tout denkt sie nicht.`;
    case 'same': return isAlike ? `Wie die KI: ${what} wäre hier dasselbe.` : 'Wie die KI.';
    case 'far': if (by === 'ki') return `Die KI war klar für ${what}.`;
  }
  return by === 'counted' ? `Die KI hat durchgerechnet: ${what}.` : `Die KI hätte ${what} ${isCard ? 'gespielt' : 'gesagt'}.`;
};
/** From so many of a thousand deals on a card is told to be better in them, and worse; and from so many on in nearly all. */
const SOME = 50, NEARLY_ALL = 950;
/** So many of ten, but never none. @param {number} thousandths @param {number} most */
const inTen = (thousandths, most = 9) => Math.min(most, Math.max(1, Math.round(thousandths / 100)));
/** In how many of the deals the KI's card is better than the one that is spoken of, which is `worse` in so many of a thousand and `better` in so many: ": besser in 3 von 10 Verteilungen, sonst gleich". @param {number} worse @param {number} better */
const inHowMany = (worse, better) => {
  if (worse >= NEARLY_ALL) return 'besser in fast allen Verteilungen';
  const isFew = worse < SOME, tenths = inTen(worse), less = `schlechter in\u00a0${inTen(better, isFew ? 9 : 10 - tenths)}`;
  return `besser in ${isFew ? 'wenigen' : `${tenths}\u00a0von\u00a010`} Verteilungen, ${better < SOME ? 'sonst gleich' : isFew ? `${less}\u00a0von\u00a010` : less}`;
};
/** Behind what the KI would have done, what its card brings beside the one that is spoken of, over all the deals that were possible for you; 0 where it makes hardly any difference. And where these points come from, if that is known. @param {number} points
 * @param {[worse: number, better: number]} [often] */
export const onAverage = (points, often) => `Im Schnitt ${points ? `${ofTheBill(points)} mehr${often ? `: ${inHowMany(...often)}` : ''}` : 'kaum ein Unterschied'}.`;
/** The longest that this can be, but for numbers that there hardly are: so much room is kept as long as it is being counted. */
export const AVERAGE_ROOM = onAverage(120, [SOME - 1, SOME]);
/** What somebody would have to have, or none of: "Toni die Eichel-Sau hat", "Resi keine Schellen mehr hat". @param {import('./types.ts').Only} only @param {string[]} four */
const hasIt = ({ place, card, suit }, four) => `${four[place]} ${card !== null ? `${[3, 4, 5].includes(card & 7) ? 'den' : 'die'} ${cardName(card)}` : `${suit === null ? 'keinen Trumpf' : NONE_OF[suit]} mehr`} hat`;
/** And when your card would have been the better one after all, behind in how many deals the other one is. @param {import('./types.ts').Only} only */
export const onlyIf = (only, four = NAMES) => `Deine nur, wenn ${hasIt(only, four)}.`;
/** The same as it is heard by itself, when it has come. @param {import('./types.ts').Only} only */
export const onlyIfSpoken = (only, four = NAMES) => `Deine Karte ist nur besser, wenn ${hasIt(only, four)}.`;
/** The longest of these. */
export const onlyIfRoom = (four = NAMES) => onlyIf({ place: 2, card: 24, suit: null }, four);
/** What a card would have come to with all hands open: beside the KI's, `other`, or if that is the same one, or the KI says nothing, beside the best of all, which has its name
 * there. That one is named too where both of them would have lost, and it would not. The deal may have ended otherwise, as nobody saw all of that: so it says what would have
 * been, and where two cards end on the same side of the game but at another price, what makes that. `isPlayed`: it is the card that you played, and not another that you ask
 * about; `isAll`: whatever goes comes to the same. In a Tout no Augen are counted.
 * @param {import('./types.ts').Reached} own @param {import('./types.ts').Reached | null} other @param {import('./types.ts').Reached} best */
export const openCards = (own, other, best, { isTout = false, isPlayed = true, isAll = false } = {}) => {
  const beside = other ?? best, isWon = own.paid > 0, ended = isWon ? 'gewonnen' : 'verloren', isLevel = isTout || own.points === beside.points, isEqual = isLevel && own.paid === beside.paid, its = cardName(best.card);
  const says = (/** @type {string} */ what) => `Mit offenen Karten ${what}.`, all = some(own.points, POINTS), counts = `${own.points} statt ${some(beside.points, POINTS)}`, which = `${isPlayed ? 'deine' : 'diese'} Karte`;
  if (isAll) return says(`wären alle gleich: ${isTout ? '' : `${all}, `}${ended}`);
  if (isWon !== beside.paid > 0) {
    const turned = `hätte ${which} das Spiel ${isWon ? 'gerettet' : 'gekostet'}`;
    if (other) return says(isTout ? turned : `${turned}: ${counts}`);
    return says(isTout ? `${turned}, mit ${its} wäre es gewonnen` : `${turned}: ${its} brächte ${best.points} statt ${all}`);
  }
  if (other && !isWon && best.paid > 0) {
    const both = isLevel ? all : `${own.points} und ${some(other.points, POINTS)}`;
    return `${says(`wäre es mit beiden verloren${isTout ? '' : `: ${both}`}`)} Gewonnen hätte ${its}${isTout ? '' : `: ${best.points}`}.`;
  }
  /** Of two that end on the same side only Schneider or Schwarz makes another price, and it is the dearer one that has it. @param {import('./types.ts').Reached} one @param {import('./types.ts').Reached} than */
  const ends = (one, than) => {
    if (one.paid === than.paid) return `${ended} so oder so`;
    const isDearer = Math.abs(one.paid) > Math.abs(than.paid), dearer = isDearer ? one : than, isSchwarz = isWon ? dearer.all : dearer.none;
    return `${ended}, ${isDearer ? `und ${isSchwarz ? 'Schwarz' : 'mit Schneider'}` : `aber ${isSchwarz ? 'nicht Schwarz' : 'ohne Schneider'}`}`;
  };
  if (other) return says(isEqual ? `wären beide gleich: ${isTout ? '' : `${all}, `}${ended}` : `wären es ${isLevel ? `auch ${all}` : counts}: ${ends(own, other)}`);
  if (isTout) return says(`wäre es ${ended}`);
  return says(isEqual ? `brächte ${which} das Meiste: ${all}, ${ended}` : `brächte ${its} ${isLevel ? 'auch' : `${best.points} statt`} ${all}: ${ends(best, own)}`);
};
/** Of a Tout that you have named, from your first card on. @param {boolean} isWon */
export const openTout = isWon => `Mit offenen Karten wäre er ${isWon ? 'gewonnen' : 'verloren'}.`;
/** As long as the KI has not answered yet, and as nothing is counted out yet. */
export const KI_ASKED = `${KI_FLAG} …`;
export const OPENING = 'Mit offenen Karten …', AVERAGE = 'Im Schnitt …';
/** In place of what the KI says as long as it does not. That it is on its way says `kiLoads`. */
export const WITHOUT_KI = 'Ohne KI.';
export const TRY_AGAIN = 'Nochmal versuchen';
/** On the button where the KI is not on the device, and nobody has wanted it yet: what it costs. As long as it comes on that word, the same button calls it off (`CANCEL`).
 * @param {number} bytes */
export const loadKi = bytes => `KI laden, ${megabytes(bytes)}`;
/** On either side of what stands there, heard for ‹ and ›. */
export const STEPS = { back: 'Vorige Entscheidung', on: 'Nächste Entscheidung' };

// The list of the deals that are over, and who has the KI go through them.
export const EARLIER = 'Frühere Spiele';
export const NO_DEAL = 'Noch kein Spiel zu Ende.';
/** Over its two columns of numbers: what a deal has brought you, and what you have given away in it. */
export const BROUGHT = 'gebracht', GIVEN = 'verschenkt';
/** Which of them it shows. */
export const ALL_DEALS = 'alle';
/** In the second column, where nobody has looked yet, and where the KI is just looking. */
export const UNCOUNTED = '–', DEAL_ASKED = '…';
/** In place of such deals, if there are none; and if nobody can say that yet, as the KI has not looked at all of them, or at none. */
export const NOTHING_GIVEN = 'Bisher nichts verschenkt.', NOT_ALL_COUNTED = 'Noch nicht alles nachgerechnet.', NONE_COUNTED = 'Noch nichts nachgerechnet.';
/** Under who has played, where you had no choice at all; and in its place, where an older version has kept what cannot be read any more. */
export const NOTHING_ASKED = 'nichts zu entscheiden', NOT_READ = 'nicht mehr lesbar';
/** Nobody has played, where that may have to go on to a second line. */
export const THROWN_APART = 'Zusammen\u00adgeworfen';
/** "Resi, Gras-Sau" @param {number} place @param {Game} game */
export const playedBy = (place, game, four = NAMES) => `${four[place]}, ${game.kind === 'ruf' ? sau(game.suit) : gameName(game)}`;
/** An average in whole points, and where it is less than half of one that it is so little. @param {number} points */
const inWhole = points => (points && points < .5 ? 'weniger als 1' : points ? number(Math.round(points)) : 'nichts');
/** "Letzte 20 Spiele: im Schnitt 6 Punkte verschenkt, davor 9." @param {number} count @param {number} points @param {number | null} before */
export const averages = (count, points, before = null) => `Letzte ${some(count, 'Spiele')}: im Schnitt ${inWhole(points)}${points ? `\u00a0${points < 1.5 ? 'Punkt' : 'Punkte'}` : ''} verschenkt${before === null ? '' : `, davor ${inWhole(before)}`}.`;
/** In its place, as long as there are too few. @param {number} least @param {boolean} hasTips */
export const whenAverage = (least, hasTips = false) => `Deinen Schnitt gibt es ab ${least} nachgerechneten Spielen${hasTips ? ' ohne Tipps' : ''}.`;
/** The same where the KI has looked at enough of them, but not all of these tell what you have given away. @param {number} count @param {boolean} hasTips */
export const stillMissing = (count, hasTips = false) => `Für deinen Schnitt ${count === 1 ? 'fehlt noch 1\u00a0Spiel' : `fehlen noch ${some(count, 'Spiele')}`}${hasTips ? ' ohne Tipps' : ''}.`;
export const TIPS_DO_NOT_COUNT = 'Spiele mit Tipps zählen hier nicht.';
/** How many of the deals you have played yourself: "14 von 60 selbst gespielt, 9 gewonnen." @param {number} played @param {number} all @param {number} won */
export const yoursOf = (played, all, won) => `${played} von ${all} selbst gespielt${played ? `, ${won} gewonnen` : ''}.`;
/** The button that has the KI look at all of them that it has not seen yet. */
export const RECOUNT = 'Alle nachrechnen';
/** The line as long as it does. @param {number} nth @param {number} of */
export const goingThrough = (nth, of) => `Spiel ${nth} von ${of} …`;
const NOT_LOADED = 'Die KI ist nicht geladen';
/** Why it does not; and that it is done, which is only heard. */
export const KI_GONE = `${NOT_LOADED}.`, ALL_DONE = 'Alles nachgerechnet.';
/** A row as it is heard: "Spiel 12, Resi, Gras-Sau, plus 40, 12 Punkte verschenkt". @param {{ deal: number, played: string, tipped: boolean, paid: number, cost: number | null, says: string, isLeft: boolean }} row */
export const earlierSpoken = ({ deal, played, tipped, paid, cost, says, isLeft }) => [
  `Spiel ${number(deal)}`, played, tipped ? 'mit Tipp' : '', paid ? `${paid > 0 ? 'plus' : 'minus'} ${number(Math.abs(paid))}` : number(0), cost === null ? says : `${cost ? ofTheBill(cost) : 'nichts'} verschenkt`, isLeft ? 'noch nicht nachgerechnet' : '',
].filter(Boolean).join(', ');

// The side table: a deal once more from one of your decisions on, and deals in which the KI plays for you.
export const FROM_HERE = 'Ab hier nochmal';
/** Under the cross, and before the bill. */
export const EXERCISE = 'Übung';
/** "Übung: gewonnen" @param {boolean} isWon */
export const exercised = isWon => `${EXERCISE}: ${isWon ? 'gewonnen' : 'verloren'}`;
/** What it was when it counted: "Damals −40 mit 52 Augen", for the Augen tell two cards apart that bring the same money. @param {import('./types.ts').Then} then */
export const backThen = ({ paid, isThrown, points }) => `Damals ${isThrown ? 'zusammengeworfen' : signed(paid)}${points === null ? '' : ` mit ${points} ${POINTS}`}`;
export const ONCE_MORE = 'Nochmal';
export const WATCH = 'Zuschauen';
export const WATCHING = 'Die KI spielt für dich';
/** The cross, which is only heard. */
export const END = { exercise: `${EXERCISE} beenden`, watch: `${WATCH} beenden` };
export const BY_ITSELF = 'Von selbst';
export const HALT = 'Halt';
export const NEXT_MOVE = 'Nächster Zug';
/** Why the KI makes no move, in the line. @param {import('./types.ts').NoTip} none */
export const noMove = ({ missing, part }) => ({
  loading: kiLoads(part), failed: NOT_LOADED, off: NOT_LOADED, late: 'Die KI braucht zu lange', passed: 'Die KI hätte gepasst. Dein Spiel?', broken: 'Da ging etwas schief',
})[missing];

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
  { mark: 'help', name: 'Hilfe unter dem Menü', means: 'Mitzählen oder Tipps sind an.' },
  { mark: 'trumps', name: 'Trumpf 4', means: 'So viele Trümpfe haben die anderen noch, darunter welche. Ein Punkt: Die Karte ist weg oder bei dir.' },
  { mark: 'suits', name: 'Farben', means: 'So viele Karten von jeder Farbe haben die anderen noch, und ob Sau, Zehn und König dabei sind.' },
  { mark: 'lacks', name: 'fehlen 43', means: 'So viele Augen fehlen noch zum Gewinnen. Hat eine Seite gewonnen, dann fehlen sie der anderen aus dem Schneider.' },
  { mark: 'free', name: 'Durchgestrichenes Zeichen', means: 'Hat davon nichts mehr. Die goldene Karte steht für Trumpf.' },
  { mark: 'ki', name: 'KI', means: 'Dieselbe, die als „stark“ gegen dich spielt.' },
  { mark: 'tip', name: 'Fähnchen Tipp', means: 'Das würde die KI tun. Sie weiß nur, was du auch weißt.' },
  { mark: 'clear', name: `Helles Fähnchen, ${percent(.57)}`, means: 'Auch das ist der Tipp, und so klar ist die KI dafür. Ob du gewinnst, sagt das nicht.' },
  { mark: 'share', name: `Dunkles Fähnchen, ${percent(.35)}`, means: 'Eine andere Karte, und so klar ist die KI für die. Schlechter muss sie nicht sein.' },
  { mark: 'less', name: `${costMark(7)} ≈`, means: 'Hinter „Genauer“: So viele Punkte bringt die Karte im Schnitt weniger als der Tipp. ≈: kaum ein Unterschied. Im ersten Stich weiß das niemand.' },
  { mark: 'sure', name: 'sicher', means: 'Kein Gegner kann mehr drüber, nach allem, was du wissen kannst.' },
  { mark: 'prices', name: 'Preise', means: 'Rufspiel 20, Wenz und Solo 50. Schneider 10, Schwarz noch einmal 10, Laufende je 10, ab drei, im Wenz ab zwei. Tout, Kontra und Re verdoppeln. Kontra und Re, bis die zweite Karte liegt.' },
  { mark: 'keys', name: 'Tasten', means: '1 bis 8 und Pfeile heben, Enter spielt, Leertaste weiter, T Tipp, G Genauer, D Noch draußen.' },
];
/** Those of the review, which mean something else there, from the top to the bottom of the screen. */
export const REVIEW_MARKS = [
  { mark: 'words', name: 'Sprechblase, ×2 und ×4', means: 'Was du gesagt hast: ×2 bei Kontra, ×4 bei Re. 1.×2: noch einmal gefragt, als die erste Karte lag.' },
  { mark: 'likes', name: `${LIKES.same} ${LIKES.other} ${LIKES.far}`, means: 'Wie die KI. Anders. Beim Ansagen und im ersten Stich: Die KI war klar für etwas anderes; schlechter muss deins darum nicht sein. Ohne Zeichen: Dazu sagt die KI nichts.' },
  { mark: 'cost', name: costMark(7), means: 'So viele Punkte auf der Abrechnung, nicht Augen, bringt deine Karte im Schnitt weniger als die der KI, über viele mögliche Verteilungen gerechnet. Ab dem zweiten Stich, davor weiß es niemand.' },
  { mark: 'halves', name: 'Goldene und rote Linie', means: 'Mit offenen Karten von hier an gewonnen oder verloren.' },
  { mark: 'opened', name: 'Mit offenen Karten', means: 'So viele Augen wären es, wenn ab da alle vier alles sehen und bestens spielen.' },
  { mark: 'led', name: '1.', means: 'Damit fing der Stich an.' },
  { mark: 'took', name: 'Weißer Ring', means: 'Hat den Stich gemacht.' },
  { mark: 'later', name: 'Dunkle Karte', means: 'Kam erst nach deiner. Bei dir: Durfte nicht.' },
  { mark: 'asked', name: 'Blauer Ring', means: 'Um diese Karte geht es unten. Eine andere antippen fragt nach ihr. Gehoben bleibt die gespielte.' },
  { mark: 'clear', name: `Helles Fähnchen, ${percent(.57)}`, means: 'Das hätte die KI gemacht, und so klar war sie dafür.' },
  { mark: 'share', name: `Dunkles Fähnchen, ${percent(.35)}`, means: 'So klar war sie für etwas anderes.' },
  { mark: 'ki', name: 'KI', means: 'Dieselbe, die als „stark“ gegen dich spielt. Sie wusste nur, was du auch wusstest.' },
];
/** And with one more for the deals of the real table, of which not all have been played to the last card. */
export const REVIEW_MARKS_THERE = REVIEW_MARKS.flatMap(one => (one.mark === 'later' ? [one, { mark: 'back', name: 'Kartenrücken', means: 'Diese Karte wurde nicht mehr gespielt.' }] : [one]));
/** On the small button that opens this list, whose name is read out. */
export const ASK = '?';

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
/** Under "Rückblick", as long as there is nothing to look back at. */
export const NONE_OVER = 'noch kein Spiel zu Ende';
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
