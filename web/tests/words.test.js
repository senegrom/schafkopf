import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { CUSTOMS } from '../scripts/help-positions.mjs';
import { SETS } from '../src/cards/sets.js';
import { NAMED_ANYHOW } from '../src/lib/customs.js';
import { RULES } from '../src/lib/settings.js';
import * as words from '../src/lib/words.de.js';
import { card } from './fixtures/cards.js';

const src = new URL('../src/', import.meta.url);
const types = readFileSync(new URL('lib/types.ts', src), 'utf8');
/** The codes that a type or a field of types.ts may be, without those of what this table does not play. */
const NOT_PLAYED = ['klopfe', 'klopfen', 'farbwenz', 'geier'];
function codes(name) {
  const [, union] = new RegExp(`(?:type ${name} =|\\b${name}\\??:) ((?:'\\w+'(?: \\| )?)+)`).exec(types) ?? assert.fail(`types.ts has no ${name}`);
  return union.match(/\w+/g).filter(code => !NOT_PLAYED.includes(code));
}

const PLACES = [0, 1, 2, 3], SUITS = [0, 1, 2, 3], CLASSES = [1, 4, 5, 8, 9];
const GAMES = [...[0, 1, 3].map(suit => ({ kind: 'ruf', suit, tout: false })), ...[false, true].flatMap(tout => [{ kind: 'wenz', suit: null, tout }, ...SUITS.map(suit => ({ kind: 'solo', suit, tout }))]),
  { kind: 'sie', suit: null, tout: false }];
/** What the engine may say of a card, and of a hand. */
const facts = (about, more) => ({ about, who: [], count: 0, over: null, ours: null, there: 0, does: [], ...more }), does = (what, more) => ({ what, suit: null, points: 0, ...more });
const strength = more => ({ trumps: 0, ober: 0, unter: 0, saus: 0, free: [], ...more });
/** Why there may be no tip: that nobody waits for it any more is no reason to be told, but that the KI errs too often there is, and that the page has a fault. */
const MISSING = [...codes('Missing').filter(code => code !== 'dropped'), 'weak', 'broken'];
/** What cards come to with open hands. The better one wins in a Rufspiel, and both that and the other are paid 20. */
const reached = (points, isWon = points > 59) => ({ card: 14, points, all: points === 120, none: false, paid: isWon ? 20 : -20 });
const OPEN = [[69, 66], [66, 66], [45, 50], [58, 66], [66, 58]].map(both => both.map(points => reached(points)));
const [LIKES, KINDS, BYS] = ['Like', 'StepKind', 'by'].map(codes);
/** Without the blanks that keep a number at its word. */
const loose = said => said.replaceAll('\u00a0', ' ');
/** Everything the functions can say. */
const SAID = [
  ...codes('Part').flatMap(what => [true, false].flatMap(won => [[1, 2], [0]].map(side => words.partMeans(what, { side, won })))), words.cardNames([4, 12, 20]),
  words.reviewOf(12), words.asTheKi(12), words.asTheKi(12, 5, 8), ...['kontra', 're'].map(kind => words.column({ kind, trick: null })), words.column({ kind: 'card', trick: 1 }),
  ...KINDS.flatMap(kind => [...LIKES, null].flatMap(like => [[null, null], [true, true], [true, false], [false, false]].map(([before, after]) => words.stepSpoken({ kind, trick: kind === 'card' ? 1 : null, move: 'Weiter', like, before, after, nth: 3, steps: 8 })))),
  ...[false, true].map(isTout => words.bothHad([[0], [1, 2, 3]], [17, 21], isTout)), ...PLACES.flatMap(place => [words.tookIt(place), words.tookIt(place, 21), words.cardsOf(place)]), words.kiSpoken(), words.kiSpoken(.57), ...GAMES.slice(0, -1).map(words.besideSign),
  ...[...codes('About'), null].flatMap(about => [[1], [1, 3]].flatMap(who => codes('Does').flatMap(what => words.cardsDo({ card: 14, facts: facts(about, { who, count: who.length, over: 23, does: [does(what, { suit: 1, points: 10 })] }) }, null, 2)))),
  ...LIKES.flatMap(like => BYS.flatMap(by => [true, false].flatMap(isCard => [3, 4].map(trumps => words.kiSays(like, by, 'Weiter', isCard, trumps))))),
  ...OPEN.flatMap(([own, other]) => [false, true].flatMap(isTout => [true, false].flatMap(isPlayed => [other, null].map(beside => words.openCards(own, beside, other, { isTout, isPlayed }))))), words.loadKi(8),
  ...SUITS.flatMap(suit => [...codes('About'), null].flatMap(about => [[], [1], [1, 3]].flatMap(who => codes('Does').flatMap(what =>
    words.cardDoes(facts(about, { who, count: who.length, over: suit * 8 + 7, there: 10, does: [does(what, { suit, points: 10 })] }), suit * 8 + 6, 2))))),
  ...CUSTOMS.map(words.usually),
  words.likes(GAMES[0], true), ...GAMES.slice(0, -1).flatMap(game => [words.likes(game), words.needs(game), words.yourHand(strength(), game), words.yourHand(strength({ trumps: 6, ober: 2, unter: 2, saus: 2, free: SUITS }), game)]),
  ...CLASSES.slice(1).map(words.notEnough), words.thin(3), words.thin(4),
  ...['kontra', 're', 'tout'].flatMap(word => [words.doubles(word), words.doubles(word, { tout: true, suit: 1 })]),
  ...MISSING.map(missing => words.noTip({ missing, part: .41 })), words.KI.first(8), words.KI.loading(.41), words.KI.failed(), words.KI.givenUp(), words.KI.ready(), words.HELP_IS(true), words.HELP_IS(false), words.MENU(false, true), words.MENU(true, true),
  words.percent(.57), words.percentSpoken(.57), words.tipPercent(.57), words.tipSpoken(), words.tipSpoken(.57), words.tipFor('Gras-Unter'), words.tipHeard('Gras-Unter'), words.tipHeard('Gras-Unter', .57), words.nearly('Herz-Zehn'), words.countedOut('Gras-Acht', 'Gras-Zehn'), words.givenAway('Gras-Zehn'), words.smeared('Gras-Acht'), ...Array.from({ length: 8 }, (_, card) => words.wasted(card)),
  ...Array.from({ length: 32 }, (_, card) => [words.cardName(card), words.cardName(card, true), words.again(card)]).flat(),
  ...PLACES.flatMap(place => [words.dealing(12, place), words.takes(place), words.SIE(place), ...CLASSES.map(level => words.wants(place, level)), ...GAMES.map(game => words.plays(place, game)),
    ...['deals', 'plays', 'partner', 'kontra', 're'].map(role => words.tag(place, role))]),
  ...codes('Word').filter(word => word !== 'game' && word !== 'haette').map(word => words.said({ word })),
  ...CLASSES.slice(1).map(level => words.said({ word: 'haette', class: level })),
  ...GAMES.flatMap(game => [words.gameName(game), words.called(game), words.said({ word: 'game', class: 1, game }), ...codes('Part').map(what => words.part({ what, count: 3 }, game))]),
  ...[...codes('reason'), 'tout'].flatMap(reason => SUITS.map(suit => words.why({ reason, suit: ['trump', 'less', 'tout'].includes(reason) ? null : suit }, 4))),
  words.STRONG.loading(.41), words.STRONG.failed(), words.STRONG.costs(53e6), ...codes('opponent').map(opponent => words.OPPONENTS[opponent]), ...CLASSES.map(words.atLeast), ...codes('pace').map(pace => words.PACES[pace]), ...[0, 1, 2, 8].map(words.TRICKS), words.STAKE('×2'), words.MENU(false), words.MENU(true), words.names([0, 3]), words.names([1, 2, 3]), words.names([0]),
];
/** All else that stands there, but for the codes of the marks. */
const texts = value => (typeof value === 'string' ? [value] : typeof value === 'object' ? Object.entries(value).flatMap(([key, one]) => (key === 'mark' ? [] : texts(one))) : []);
const constants = Object.values(words).flatMap(texts);
/** A set of cards brings its own name and its maker's, so they stand with it. */
const NAMED = 'cards/sets.js', names = SETS.flatMap(({ name, by }) => [name, by]);

test('every code has words, and none of them holds a hole', () => {
  for (const said of [...SAID, ...constants, ...names]) assert.ok(typeof said === 'string' && said.trim().length > 0 && !/undefined|NaN|\[object|\$\{/.test(said), JSON.stringify(said));
  for (const said of SAID) assert.doesNotMatch(said, /null/);
  assert.deepEqual(codes('kind'), ['ruf', 'wenz', 'solo', 'sie']);
  // A code that somebody adds has no words yet, and this list is how it is found out.
  assert.deepEqual(codes('Word'), ['weiter', 'spiele', 'auch', 'selbst', 'haette', 'game', 'tout', 'kontra', 're']);
  assert.deepEqual(codes('Part'), ['game', 'schneider', 'schwarz', 'laufende', 'tout', 'sie', 'kontra', 're']);
  assert.deepEqual(codes('reason'), ['trump', 'suit', 'sought', 'stays', 'only', 'own', 'missing', 'less']);
  assert.deepEqual(codes('About'), ['comes', 'safe', 'higher', 'ruffed', 'under', 'top', 'takes', 'open', 'misses', 'ours', 'oursOpen', 'robs']);
  assert.deepEqual(codes('Does'), ['seeks', 'draws', 'runs', 'smears', 'gives', 'adds', 'lowest', 'least', 'frees', 'fresh']);
  assert.deepEqual([MISSING, codes('by')], [['off', 'loading', 'failed', 'late', 'weak', 'broken'], ['ki', 'thin', 'counted', 'passed']]);
  assert.deepEqual([LIKES, KINDS], [['same', 'other', 'far', 'weak'], ['say', 'name', 'kontra', 're', 'tout', 'card']]);
  assert.deepEqual(Object.keys(words.TIPS_WHEN), codes('tips'));
});

test('nobody is told that he has no reception', () => {
  for (const said of [...SAID, ...constants, ...names]) assert.doesNotMatch(said, /netz/i);
});

test('the sentences are those of the table', () => {
  const [gras, herz] = [{ kind: 'ruf', suit: 1, tout: false }, { kind: 'solo', suit: 2, tout: true }];
  assert.deepEqual([words.number(-1340), words.number(1128), words.number(1234567), words.number(999), words.signed(40), words.signed(0), words.signed(-20), words.times(4)],
    ['−1.340', '1.128', '1.234.567', '999', '+40', '0', '−20', '×4']);
  assert.deepEqual([words.cardName(20), words.cardName(0), words.cardName(31, true)], ['Herz-Ober', 'Eichel-Sieben', 'Schellen-Sau, Trumpf']);
  assert.deepEqual([words.plays(1, gras), words.plays(0, herz), words.plays(2, { kind: 'wenz', suit: null, tout: false }), words.plays(0, GAMES.at(-1))],
    ['Resi spielt mit der Gras-Sau', 'Du spielst ein Herz-Solo-Tout', 'Sepp spielt einen Wenz', 'Du hast einen Sie']);
  assert.deepEqual([words.called(gras), words.called(herz), words.names([1, 2, 3]), words.names([0, 3])], ['Mit der Gras-Sau', 'Herz-Solo-Tout', 'Resi, Sepp und Toni', 'Du und Toni']);
  assert.deepEqual([words.TRICKS(1), words.TRICKS(3), words.STAKE('×2')], ['1 Stich', '3 Stiche', 'Einsatz ×2']);
  assert.deepEqual([words.STRONG.costs(53012345), words.STRONG.costs(52499999)], ['stark braucht 53 MB', 'stark braucht 52 MB']);
  assert.deepEqual([words.said({ word: 'haette', class: 5 }), words.said({ word: 'haette', class: 8 })], ['Ich hätte ein Solo', 'Ich hätte einen Wenz-Tout']);
  // A Tout and a Sie are lines of their own, so the game before them is named without.
  assert.deepEqual([['game', 1], ['laufende', 3], ['tout', 1]].map(([what, count]) => words.part({ what, count }, herz)), ['Herz-Solo', '3 Laufende', 'Tout']);
  assert.deepEqual(['game', 'laufende', 'sie'].map(what => words.part({ what, count: 8 }, GAMES.at(-1))), ['Solo', '8 Laufende', 'Sie']);
  assert.deepEqual([words.amount({ value: 20, times: 1 }), words.amount({ value: 0, times: 4 })], ['20', '×4']);
});

test('help is on or off, comes from the KI, and says why there is none', () => {
  assert.deepEqual([words.HELP_IS(false), words.HELP_IS(true), words.HELP_OFFER], ['Hilfe: aus', 'Hilfe: an', 'Hilfe?']);
  assert.deepEqual([[false, true], [true, true], [true], [false]].map(state => words.MENU(...state)), ['Einstellungen, Hilfe an', 'Einstellungen, Hilfe an, neue Version', 'Einstellungen, neue Version', 'Einstellungen']);
  assert.deepEqual([words.KI.first(8), words.KI.loading(.419), words.KI.failed(), words.KI.givenUp(), words.KI.ready()], ['Lädt einmal 8 MB', 'Lädt: 41 %', 'Nicht geladen, darum keine Tipps', 'Nicht geladen. Gegner neu wählen.', 'KI geladen']);
  assert.deepEqual(['loading', 'failed', 'off', 'late', 'weak', 'broken'].map(missing => words.noTip({ missing, part: .419 })),
    ['Lädt noch: 41 %', 'Kein Tipp: nicht geladen', 'Kein Tipp: nicht geladen', 'Kein Tipp: dauert zu lange', 'Kein Tipp: da irrt die KI zu oft', 'Kein Tipp: da ging etwas schief']);
});

test('a share is in hundredths and never all of them, and is spoken in full', () => {
  assert.deepEqual([.569, .074, .9997, 1, .0051].map(words.percent), ['57 %', '7 %', '99 %', '99 %', '1 %']);
  assert.deepEqual([words.tipPercent(1), words.tipSpoken(.569), words.tipSpoken()], ['Tipp 99 %', 'Tipp, 57 Prozent', 'Tipp']);
  assert.deepEqual([words.tipFor('Ich spiele'), words.tipHeard('Gras-Unter', .569), words.tipHeard('Gras-Unter')], ['Tipp: Ich spiele', 'Tipp: Gras-Unter, 57 Prozent.', 'Tipp: Gras-Unter.']);
});

test('how much the KI is for a move cannot be read as a chance to win, nor the other way round', () => {
  for (const said of [words.SURE, ...words.MARKS.filter(({ mark }) => ['clear', 'share'].includes(mark)).map(({ means }) => means)]) assert.doesNotMatch(said, /sicher|keine|chance/i, said);
  assert.equal(words.SURE, 'Prozent heißt: So klar ist die KI dafür. Ob du gewinnst, sagt das nicht.');
});

test('what a card does is one sentence for the trick and one for the card', () => {
  /** Sepp has the trick, if there is one. */
  const said = (name, about, more) => loose(words.cardDoes(facts(about, more), card(name), 2).join(' '));
  assert.equal(said('G7', 'comes'), 'Die Gras-Sau muss kommen.');
  assert.equal(said('G10', 'comes', { does: [does('seeks'), does('gives', { points: 10 })] }), 'Sucht die Gras-Sau, sie muss kommen. Gibt 10 Augen mit.');
  assert.deepEqual([said('G7', 'comes', { does: [does('seeks'), does('fresh', { suit: 1 })] }), said('G7', 'comes', { does: [does('frees', { suit: 1 }), does('fresh', { suit: 1 })] })],
    ['Sucht die Gras-Sau, sie muss kommen.', 'Die Gras-Sau muss kommen. Macht dich in Gras frei.'], 'she comes only as her suit is led for the first time');
  assert.equal(said('EO', 'safe', { does: [does('draws')] }), 'Kein Gegner kann drüber. Zieht Trumpf.');
  assert.deepEqual([2, 1].map(count => said('HA', 'higher', { count })), ['2 höhere sind noch draußen.', '1 höherer ist noch draußen.']);
  assert.deepEqual(['EA', 'GA', 'HA', 'SA'].map(name => said(name, 'ruffed', { who: [1] })), ['Resi hat keine Eichel mehr.', 'Resi hat kein Gras mehr.', 'Resi hat kein Herz mehr.', 'Resi hat keine Schellen mehr.']);
  assert.equal(said('SA', 'ruffed', { who: [2, 3] }), 'Sepp und Toni haben keine Schellen mehr.');
  assert.deepEqual([said('H10', 'under', { over: card('HA'), does: [does('frees', { suit: 2 })] }), said('HK', 'under', { over: card('H10') })], ['Die Herz-Sau ist noch draußen. Macht dich in Herz frei.', 'Die Herz-Zehn ist noch draußen.']);
  assert.deepEqual(['EA', 'GA', 'HA', 'SA'].map(name => said(name, 'top')), ['Höchste Eichel', 'Höchstes Gras', 'Höchstes Herz', 'Höchste Schellen'].map(best => `${best}, kann gestochen werden.`));
  assert.equal(said('GU', 'takes', { there: 17, does: [does('lowest')] }), 'Sticht sicher, 17 Augen. Die kleinste, die sicher reicht.');
  assert.equal(said('GU', 'open', { who: [1], there: 16 }), 'Sticht, Resi kann noch drüber, 16 Augen.');
  assert.equal(said('GU', 'open', { who: [1, 2], there: 4 }), 'Sticht, Resi und Sepp können noch drüber, 4 Augen.');
  assert.equal(said('S10', 'ours', { does: [does('smears', { points: 10 }), does('frees', { suit: 3 })] }), 'Gehört euch, sicher. Schmiert 10 Augen.', 'the first of two alone');
  assert.equal(said('S7', 'oursOpen', { who: [3], does: [does('frees', { suit: 3 })] }), 'Gehört euch, Toni kann noch drüber. Macht dich in Schellen frei.');
  assert.deepEqual([said('GO', 'robs'), said('GO', 'robs', { who: [1] }), said('GO', 'robs', { who: [1, 3] })], ['Ist schon euer Stich.', 'Euer Stich, aber Resi kann noch drüber.', 'Euer Stich, aber Resi und Toni können noch drüber.']);
  assert.deepEqual([said('G10', 'misses', { does: [does('gives', { points: 10 })] }), said('G7', 'misses', { does: [does('least')] })], ['Sticht nicht. Gibt Sepp 10 Augen.', 'Sticht nicht. Kostet am wenigsten Augen.']);
  // Whose trick it is may be open: then somebody can still take it, or it is for whoever has it.
  assert.deepEqual([[3], [1, 3], []].map(who => said('G10', 'misses', { who, does: [does('adds', { points: 10 })] })),
    ['Sticht nicht. 10 Augen dazu, Toni kann noch drüber.', 'Sticht nicht. 10 Augen dazu, Resi und Toni können noch drüber.', 'Sticht nicht. 10 Augen für Sepp.']);
  assert.deepEqual([said('G7', null, { does: [does('runs')] }), ...SUITS.map(suit => said('G7', null, { does: [does('fresh', { suit })] }))],
    ['Läuft davon.', 'Eichel wurde noch nicht angespielt.', 'Gras wurde noch nicht angespielt.', 'Herz wurde noch nicht angespielt.', 'Schellen wurden noch nicht angespielt.']);
});

test('what is usual is one short sentence for every custom, and nothing for what is only measured', () => {
  assert.equal(CUSTOMS.length, 29);
  assert.deepEqual(['says Re', 'says no to Tout', NAMED_ANYHOW].map(words.usually), ['', '', '']);
  assert.deepEqual(['leads a plain suit', 'leaves the trick', 'seeks low', 'seeks', 'the player draws', 'the partner draws', 'plays'].map(words.usually), ['Nichtspieler spielen Farbe', 'Dem Mitspieler lässt man den Stich', 'Man sucht mit einer kleinen Karte',
    'Nichtspieler suchen die Sau', 'Wer spielt, zieht Trumpf', 'Wer mitspielt, zieht auch Trumpf', 'Mit so einem Blatt spielt man'].map(custom => `Üblich ist: ${custom}.`));
  for (const custom of CUSTOMS) assert.match(words.usually(custom), /^Üblich ist: \p{Lu}[^.]{10,57}\.$/u, custom);
});

test('the hand, the game and the three words that double are told in the words of the table', () => {
  const [gras, wenz, solo] = [{ kind: 'ruf', suit: 1, tout: false }, { kind: 'wenz', suit: null, tout: false }, { kind: 'solo', suit: 2, tout: true }];
  assert.deepEqual([...[gras, wenz, solo].map(game => words.likes(game)), words.likes(gras, true)], ['Am liebsten mit der Gras-Sau.', 'Am liebsten einen Wenz.', 'Am liebsten ein Herz-Solo-Tout.', 'Am liebsten ein Rufspiel.']);
  const hand = (more, game = gras) => loose(words.yourHand(strength(more), game));
  assert.equal(hand({ trumps: 6, ober: 2, unter: 2, free: [0] }), 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, in Eichel frei.');
  assert.equal(hand({ trumps: 6, ober: 2, unter: 2, saus: 1, free: [0] }), 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, dazu 1 Sau, in Eichel frei.');
  assert.equal(hand({ trumps: 3, unter: 3, saus: 2, free: [1] }, wenz), 'Dein Blatt: 3 Unter, dazu 2 Sauen, in Gras frei.');
  assert.deepEqual([hand({}), hand({ trumps: 1 }), hand({ trumps: 4, ober: 1 }), hand({}, wenz), hand({ trumps: 5, unter: 1, free: [0, 1, 3] }, solo)],
    ['kein Trumpf', '1 Trumpf', '4 Trümpfe, davon 1 Ober', 'kein Unter', '5 Trümpfe, davon 1 Unter, in Eichel, Gras und Schellen frei'].map(what => `Dein Blatt: ${what}.`));
  // Where there is nothing else among them nobody says "davon".
  assert.deepEqual([hand({ trumps: 1, ober: 1 }), hand({ trumps: 1, unter: 1, saus: 1 }), hand({ trumps: 3, ober: 3 }), hand({ trumps: 2, unter: 2 }), hand({ trumps: 3, ober: 1, unter: 2 })],
    ['1 Trumpf, ein Ober', '1 Trumpf, ein Unter, dazu 1 Sau', '3 Trümpfe, alles Ober', '2 Trümpfe, alles Unter', '3 Trümpfe, 1 Ober und 2 Unter'].map(what => `Dein Blatt: ${what}.`));
  assert.match(words.yourHand(strength({ trumps: 6, ober: 2, unter: 2, saus: 1 }), gras), /^\D*6\u00a0Trümpfe, davon 2\u00a0Ober und 2\u00a0Unter, dazu 1\u00a0Sau\.$/, 'a number stays with its word');
  assert.deepEqual([words.doubles('kontra'), words.doubles('kontra', { tout: true })], ['Verdoppelt alles. Euch reichen weiter 60 Augen.', 'Verdoppelt alles. Euch reicht weiter ein Stich.']);
  assert.deepEqual([words.doubles('re'), words.doubles('re', { suit: 1 })], ['Verdoppelt noch einmal.', 'Verdoppelt noch einmal. Damit wissen alle, dass du die Gras-Sau hast.']);
  assert.deepEqual([words.nearly('Herz-Zehn'), words.countedOut('Eichel-Zehn', 'Eichel-Sieben'), words.givenAway('Gras-Zehn'), words.smeared('Eichel-Neun')],
    ['Fast genauso gern: Herz-Zehn.', 'Die KI allein hätte Eichel-Sieben gespielt. Durchgerechnet ist Eichel-Zehn besser.', 'Als Letzter verschenkt man keine Augen: besser als Gras-Zehn.', 'Als Letzter schmiert man: besser als Eichel-Neun.']);
  assert.deepEqual(['EU', 'GO', 'H9'].map(name => words.wasted(card(name))), ['Der Eichel-Unter wäre dafür zu schade.', 'Der Gras-Ober wäre dafür zu schade.', 'Die Herz-Neun wäre dafür zu schade.']);
});

test('a line of the bill says what it stands for, and of whom', () => {
  const means = (what, won, side = [1, 2]) => words.partMeans(what, { side, won });
  assert.deepEqual(['game', 'laufende', 'tout', 'kontra', 're', 'sie'].map(what => means(what, true)),
    ['Der Grundpreis.', 'Die höchsten Trümpfe ohne Lücke auf einer Seite:', 'Verdoppelt.', 'Verdoppelt.', 'Zweimal verdoppelt.', 'Ein Sie zählt vierfach.']);
  // Whoever has lost is Schneider, and may play alone.
  assert.deepEqual([means('schneider', false), means('schneider', false, [0]), means('schneider', true), means('schwarz', false), means('schwarz', true, [0])],
    ['Die Spieler haben keine 31 Augen.', 'Der Spieler hat keine 31 Augen.', 'Die Gegenspieler haben keine 30 Augen.', 'Die Spieler haben keine 31 Augen und keinen Stich.', 'Die Gegenspieler haben keine 30 Augen und keinen Stich.']);
  assert.equal(words.cardNames(['EO', 'GO', 'HO'].map(card)), 'Eichel-Ober, Gras-Ober und Herz-Ober');
});

test('the review says which deal it is, how often you did what the KI would have done, and where you stand in it', () => {
  assert.deepEqual([words.REVIEW, words.reviewOf(1128), words.asTheKi(12, 5, 8), words.asTheKi(12, 0, 8), words.asTheKi(12)],
    ['Rückblick', 'Rückblick, Spiel 1.128', 'Spiel 12 · 5 von 8 wie die KI', 'Spiel 12 · 0 von 8 wie die KI', 'Spiel 12']);
  assert.deepEqual(KINDS.map(kind => words.column({ kind, trick: kind === 'card' ? 1 : null })), ['', '', '×2', '×4', '', '2.']);
  assert.deepEqual(LIKES.map(like => words.LIKES[like]), ['✓', '·', '≠', undefined], 'no mark where the KI errs too often');
  const stands = more => words.stepSpoken({ kind: 'card', trick: 1, move: 'Gras-Zehn', like: 'far', before: true, after: true, nth: 3, steps: 8, ...more });
  assert.equal(stands(), '2. Stich, Gras-Zehn, die KI klar anders, zu gewinnen vorher und nachher, 3 von 8');
  assert.equal(stands({ like: 'other', after: false }), '2. Stich, Gras-Zehn, die KI anders, zu gewinnen vorher, nachher nicht mehr, 3 von 8');
  assert.equal(stands({ like: 'same', before: false, after: false }), '2. Stich, Gras-Zehn, wie die KI, nicht zu gewinnen, 3 von 8');
  assert.equal(stands({ like: 'weak', before: null, after: null }), '2. Stich, Gras-Zehn, da irrt die KI zu oft, 3 von 8');
  assert.equal(stands({ like: null, before: null, after: null }), '2. Stich, Gras-Zehn, 3 von 8', 'before anything is known');
  const word = (kind, move) => words.stepSpoken({ kind, trick: null, move, like: 'same', before: null, after: null, nth: 1, steps: 8 });
  assert.deepEqual([word('say', 'Weiter'), word('name', 'Mit der Gras-Sau'), word('kontra', 'Kontra'), word('re', 'Nein'), word('tout', 'Tout')],
    ['Spielst du? Weiter', 'Was spielst du? Mit der Gras-Sau', 'Kontra? Kontra', 'Re? Nein', 'Doch Tout? Tout'].map(asked => `${asked}, wie die KI, 1 von 8`));
});

test('the review says what both sides had, what became of the trick, and whose cards lie there', () => {
  assert.deepEqual([[[[0, 3], [1, 2]], [17, 0]], [[[0], [1, 2, 3]], [40, 12]], [[[0, 1, 3], [2]], [17, 20]], [[[0], [1, 2, 3]], [3, 1], true]].map(had => words.bothHad(...had)),
    ['Ihr 17, sie 0 Augen', 'Du 40, sie 12 Augen', 'Ihr 17, Sepp 20 Augen', 'Du 3, sie 1 Stiche']);
  assert.deepEqual([words.tookIt(2, 21), words.tookIt(0, 17), words.tookIt(2), words.tookIt(1, 0)], ['Stich für Sepp: 21', 'Dein Stich: 17', 'Stich für Sepp', 'Stich für Resi: 0']);
  assert.deepEqual([words.cardsOf(0), words.cardsOf(1), words.kiSpoken(.569), words.kiSpoken()], ['Deine Karten', 'Karten von Resi', 'KI, 57 Prozent', 'KI']);
  // Beside a sign the suit needs no name.
  assert.deepEqual([{ kind: 'ruf', suit: 1, tout: false }, { kind: 'wenz', suit: null, tout: true }, { kind: 'solo', suit: 3, tout: false }, { kind: 'solo', suit: 3, tout: true }].map(words.besideSign), ['Sau', 'Wenz-Tout', 'Solo', 'Solo-Tout']);
  assert.deepEqual([words.KI_ASKED, words.OPENING], ['KI …', 'Mit offenen Karten …'], 'where something is still to come its sentence has begun');
});

test('two cards are set beside each other in short words, each with what the other does not do', () => {
  const short = (about, more) => loose(words.inShort(facts(about, more), 2).join(', ')), beside = (...both) => words.cardsDo(...both.map(([name, about, more]) => ({ card: card(name), facts: facts(about, more) }))).map(loose);
  assert.deepEqual([['comes'], ['safe'], ['higher', { count: 2 }], ['higher', { count: 1 }], ['ruffed', { who: [1] }], ['ruffed', { who: [1, 2] }], ['under', { over: card('HA') }], ['top'], ['takes'], ['open', { who: [1] }], ['open', { who: [1, 2] }], ['misses'], ['ours'], ['oursOpen', { who: [3] }],
    ['oursOpen', { who: [1, 3] }], ['robs'], ['robs', { who: [1] }], ['robs', { who: [1, 3] }], [null]].map(said => short(...said)),
  ['sucht die Sau', 'kein Gegner kann drüber', '2 höhere draußen', '1 höherer draußen', 'Resi kann stechen', 'Resi und Sepp können stechen', 'Herz-Sau noch draußen', 'noch nicht sicher', 'Stich sicher', 'Resi kann drüber', 'noch nicht sicher', 'sticht nicht', 'gehört euch',
    'Toni kann drüber', 'noch nicht sicher', 'schon euer Stich', 'euer Stich, Resi kann drüber', 'euer Stich, noch nicht sicher', '']);
  assert.deepEqual([does('seeks'), does('draws'), does('runs'), does('smears', { points: 10 }), does('gives', { points: 10 }), does('adds', { points: 10 }), does('lowest'), does('least'), does('frees', { suit: 3 }), does('fresh', { suit: 0 }), does('fresh', { suit: 3 })].map(one => short(null, { does: [one] })),
    ['sucht die Sau', 'zieht Trumpf', 'läuft davon', 'schmiert 10 Augen', 'gibt Sepp 10 Augen', '10 Augen für Sepp', 'die kleinste, die sicher reicht', 'kostet am wenigsten Augen', 'macht dich in Schellen frei', 'Eichel wurde noch nicht angespielt', 'Schellen wurden noch nicht angespielt']);
  assert.equal(short('misses', { who: [1], does: [does('adds', { points: 11 })] }), 'sticht nicht, 11 Augen dazu, Resi kann noch drüber');
  // Your Zehn seeks, and the KI would have drawn trumps.
  const ZEHN = ['G10', 'comes', { does: [does('seeks', { suit: 1 }), does('gives', { points: 10 })] }], ACHT = ['H8', 'higher', { count: 5, does: [does('draws')] }];
  assert.deepEqual(beside(ZEHN, ACHT), ['Gras-Zehn: sucht die Sau, gibt 10 Augen mit.', 'Herz-Acht: 5 höhere draußen, zieht Trumpf.']);
  assert.deepEqual(beside(ZEHN), ['Gras-Zehn: sucht die Sau, gibt 10 Augen mit.'], 'yours alone where the KI would have played it too');
  assert.deepEqual(beside(['HO', 'takes'], ['GU', 'open', { who: [1] }]), ['Herz-Ober: Stich sicher.', 'Gras-Unter: Resi kann drüber.']);
  // Only what is not the same of both is said, and only if there is nothing of that, what is.
  assert.deepEqual(beside(['EO', 'higher', { count: 1, does: [does('draws')] }], ACHT), ['Eichel-Ober: 1 höherer draußen.', 'Herz-Acht: 5 höhere draußen.']);
  assert.deepEqual([beside(['S10', 'ours', { does: [does('smears', { points: 10 })] }], ['S7', 'ours']), beside(['S7', 'ours'], ['S10', 'ours', { does: [does('smears', { points: 10 })] }])],
    [['Schellen-Zehn: schmiert 10 Augen.'], ['Schellen-Zehn: schmiert 10 Augen.']]);
  assert.deepEqual([beside(['GU', 'takes'], ['SU', 'takes']), beside(['GU', null], ['SU', null]), beside(['GU', null])], [['Beide: Stich sicher.'], [], []]);
});

test('the review says what the KI would have done, where the engine has decided, and where the KI errs too often nothing of you', () => {
  assert.deepEqual([words.kiSays('same', 'ki', 'Herz-Acht'), words.kiSays('other', 'ki', 'Gras-Unter'), words.kiSays('far', 'ki', 'Herz-Acht'), words.kiSays('other', 'counted', 'Eichel-Unter'), words.kiSays('same', 'counted', 'Eichel-Unter')],
    ['Wie die KI.', 'Die KI hätte Gras-Unter gespielt.', 'Die KI war klar für Herz-Acht.', 'Ausgezählt: Eichel-Unter.', 'Wie die KI.']);
  assert.deepEqual([words.kiSays('other', 'ki', 'Ich spiele', false), words.kiSays('far', 'ki', 'Weiter', false), words.kiSays('other', 'thin', 'Weiter', false, 3), words.kiSays('other', 'thin', 'Weiter', false, 4)],
    ['Die KI hätte „Ich spiele“ gesagt.', 'Die KI war klar für „Weiter“.', 'Die KI hätte „Weiter“ gesagt. Für ein Rufspiel zu wenig Trumpf.', 'Die KI hätte „Weiter“ gesagt. Ohne Ober zu schwach für ein Rufspiel.']);
  // Whoever says yes on his own hears that it would have passed, also where he names the game that it would have named then.
  assert.deepEqual(['same', 'other', 'far'].map(like => words.kiSays(like, 'passed', 'Wenz', false)), Array(3).fill('Die KI hätte „Weiter“ gesagt, sonst „Wenz“.'));
  for (const by of BYS) for (const isCard of [true, false]) assert.equal(words.kiSays('weak', by, 'Herz-Acht', isCard), 'Da irrt die KI zu oft.');
  assert.ok(words.noTip({ missing: 'weak', part: 1 }).endsWith('da irrt die KI zu oft'), 'in the words of the tip');
  assert.deepEqual([words.noTip({ missing: 'loading', part: .419 }), words.WITHOUT_KI, words.TRY_AGAIN, words.loadKi(8)], ['Lädt noch: 41 %', 'Ohne KI: nur die offenen Karten', 'Nochmal versuchen', 'KI laden, 8\u00a0MB'], 'and no line ends between a number and its unit');
});

test('with open cards the review says what your card came to, beside the KI\'s or the best, and how the game would have ended', () => {
  const says = (own, other, best = other, more = {}) => loose(words.openCards(reached(own), other === null ? null : reached(other), reached(best), more));
  assert.deepEqual([says(71, 71), says(69, 66), says(45, 50), says(50, 45), says(58, 66), says(66, 58)], [
    'gleich: 71 Augen, gewonnen', '69 statt 66 Augen, gewonnen so oder so', '45 statt 50 Augen, verloren so oder so', '50 statt 45 Augen, verloren so oder so',
    'war das das Spiel: 58 statt 66 Augen', 'hat das das Spiel gerettet: 66 statt 58 Augen'].map(what => `Mit offenen Karten ${what}.`));
  // You played what the KI would have played, or there is no KI: beside the best of all.
  assert.deepEqual([says(71, null, 71), says(66, null, 69), says(45, null, 45), says(45, null, 50), says(58, null, 66)], [
    'die beste: 71 Augen, gewonnen', 'waren 69 Augen drin, so sind es 66: gewonnen so oder so', 'die beste: 45 Augen, verloren', 'waren 50 Augen drin, so sind es 45: verloren so oder so',
    'war das das Spiel: 58 statt 66 Augen'].map(what => `Mit offenen Karten ${what}.`));
  // The other side wins with 60 already.
  assert.equal(words.openCards(reached(60, false), reached(61), reached(61)), 'Mit offenen Karten war das das Spiel: 60 statt 61\u00a0Augen.', 'and the number stays with its word on one line');
  // A card that you only ask about was not played.
  assert.deepEqual([says(58, 66, 66, { isPlayed: false }), says(66, 58, 66, { isPlayed: false }), says(64, 66, 69, { isPlayed: false })],
    ['wäre das das Spiel gewesen: 58 statt 66 Augen', 'hätte das das Spiel gerettet: 66 statt 58 Augen', '64 statt 66 Augen, gewonnen so oder so'].map(what => `Mit offenen Karten ${what}.`));
});

test('in a Tout the review counts no Augen', () => {
  const [won, lost] = [reached(120), reached(109, false)], says = (own, other, best = other, isPlayed = true) => words.openCards(own, other, best, { isTout: true, isPlayed });
  assert.deepEqual([says(won, won), says(lost, reached(98, false)), says(lost, won), says(won, lost), says(won, null, won), says(lost, null, reached(118, false)), says(lost, null, won), says(lost, won, won, false)],
    ['gleich: gewonnen', 'gleich: verloren', 'war das das Spiel', 'hat das das Spiel gerettet', 'gewonnen', 'verloren', 'war das das Spiel', 'wäre das das Spiel gewesen'].map(what => `Mit offenen Karten ${what}.`));
});

test('the marks of the review are explained beside those of the table', () => {
  const marks = words.MARKS.filter(({ mark }) => ['likes', 'opened', 'halves', 'later'].includes(mark));
  assert.deepEqual(marks.map(({ mark, name }) => [mark, name]), [['likes', '✓ · ≠'], ['opened', 'Mit offenen Karten'], ['halves', 'Goldene und rote Linie'], ['later', 'Dunkle Karte im Rückblick']]);
  const [likes, opened, halves, later] = marks.map(({ means }) => means);
  assert.equal(likes, `Wie die KI. Anders. Die KI war klar für etwas anderes; schlechter muss deine Karte darum nicht sein. Ohne Zeichen: ${words.kiSays('weak', 'ki', '')}`);
  assert.deepEqual([opened, halves, later], ['So viele Augen wären es, wenn ab da alle vier alles sehen und bestens spielen.', 'Mit offenen Karten von hier an gewonnen oder verloren.', 'Im Rückblick: Kam erst nach deiner.'], 'of two dark cards in the list the second says where it is meant');
});

test('what is needed to win is that of the game, and the prices are those of the rules', () => {
  const needs = GAMES.map(game => [game.tout, words.needs(game)]);
  for (const [tout, said] of needs) assert.equal(said, tout ? 'Wer spielt, braucht alle Stiche, den anderen reicht einer.' : 'Wer spielt, braucht 61, die anderen 60. Schneider ab 91 und 90.');
  assert.equal(words.COUNTS.replaceAll('\u00a0', ' '), 'Sau 11, Zehn 10, König 4, Ober 3, Unter 2.');
  const { means } = words.MARKS.find(({ mark }) => mark === 'prices');
  assert.ok(means.startsWith(`Rufspiel ${RULES.ruf}, Wenz und Solo ${RULES.solo}. Schneider ${RULES.extra}, Schwarz noch einmal ${RULES.extra}, Laufende je ${RULES.extra}, `), means);
  // What the page does not have yet is explained nowhere.
  assert.deepEqual(words.MARKS.map(({ mark }) => mark), ['trump', 'takes', 'lifted', 'veiled', 'led', 'next', 'won', 'time', 'help', 'ki', 'tip', 'clear', 'share', 'sure', 'likes', 'opened', 'halves', 'later', 'prices', 'keys']);
});

// ---- No German anywhere else. A string or a text of the page is German if it has an umlaut or one of the page's own words that begins with a capital, or
// if it is as a whole something the page says and no code. A component writes no letters of its own at all. The customs are codes, with words of the game in them.
const ENGLISH_TOO = ['Browser', 'Version', 'Die', 'Was', 'Schafkopf', 'Enter'];
const page = new Set([...SAID, ...constants]);
const CAPITALS = new Set([...page].flatMap(said => said.match(/\p{Lu}\p{L}+/gu) ?? []).filter(word => !ENGLISH_TOO.includes(word)));
const CODES = new Set([...types.matchAll(/'(\w+)'/g)].map(([, code]) => code));
const CODED = [...CUSTOMS, 'says Re', 'says no to Re', 'says Tout', 'says no to Tout'];
const isGerman = text => !CODED.includes(text) && (/[äöüÄÖÜß]/.test(text) || (text.match(/\p{Lu}\p{L}+/gu) ?? []).some(word => CAPITALS.has(word)) || (page.has(text.trim()) && !CODES.has(text.trim()) && /\p{L}/u.test(text)));

/** The strings of a script. */
function strings(source, name) {
  const found = [];
  const visit = node => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) found.push(node.text);
    if (!ts.isImportDeclaration(node)) ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, source, ts.ScriptTarget.ESNext, true));
  return found;
}

const SPOKEN = ['aria-label', 'aria-description', 'aria-roledescription', 'title', 'alt', 'placeholder', 'content'];
/** What of a component is German, and every letter that stands in it as text. */
function ofComponent(source) {
  const tree = parse(source, { modern: true }), found = [];
  const visit = (node, attribute = null) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Text' && (attribute === null || SPOKEN.includes(attribute)) && /\p{L}/u.test(node.data)) found.push(node.data.trim());
    if (node.type === 'Literal' && typeof node.value === 'string' && isGerman(node.value)) found.push(node.value);
    if (node.type === 'TemplateElement' && isGerman(node.value.raw)) found.push(node.value.raw);
    if (node.type === 'ImportDeclaration') return;
    for (const [key, value] of Object.entries(node)) if (!['parent', 'comments', 'metadata'].includes(key)) for (const child of [value].flat()) visit(child, node.type === 'Attribute' ? node.name : attribute);
  };
  for (const part of [tree.fragment, tree.instance?.content, tree.module?.content]) visit(part);
  return found;
}

test('no German stands outside words.de.js', () => {
  const files = readdirSync(src, { recursive: true }).map(name => name.replaceAll('\\', '/')).filter(name => /\.(js|ts|svelte)$/.test(name) && !name.startsWith('wasm/') && !['lib/words.de.js', NAMED].includes(name));
  assert.ok(files.includes('lib/session.js') && files.includes('lib/screen.js') && files.includes('App.svelte'), files.join(' '));
  const read = name => readFileSync(new URL(name, src), 'utf8');
  const found = files.flatMap(name => (name.endsWith('.svelte') ? ofComponent(read(name)) : strings(read(name), name).filter(isGerman)).map(text => `${name}: ${text}`));
  assert.deepEqual(found, []);
  assert.deepEqual(strings(read(NAMED), NAMED).filter(isGerman).filter(text => !names.includes(text)), [], 'nor there but in the names');
  // Before the game runs its words come from there too (scripts/page-words.mjs).
  const html = readFileSync(new URL('../index.html', src), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual(html.split(/[<>"']/).filter(isGerman), []);
});

test('that test does find German', () => {
  assert.deepEqual(strings("import a from 'Weiter'; f('weiter', 'Weiter', `Ich ${a}`, 'spielt mit', 'M3 6H21', 'gibt', 'M\u00e4rz', \"Version 2\");", 'a.js').filter(isGerman), ['Weiter', 'Ich ', 'spielt mit', 'gibt', 'M\u00e4rz']);
  assert.deepEqual(ofComponent('<script>const word = "Kontra", code = "kontra";</script><p title="{word}" class="large" aria-label="Table">1. {word} {code ? "Nein" : ""}</p><b>next</b>'), ['Table', 'Nein', 'next', 'Kontra']);
});
