import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { SETS } from '../src/cards/sets.js';
import { UNTOLD } from '../src/lib/real.js';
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
/** Why there may be no tip: that nobody waits for it any more is no reason to be told, but that the KI has not learned to answer is, and that the page has a fault. */
const MISSING = [...codes('Missing').filter(code => code !== 'dropped'), 'passed', 'broken'];
/** What cards come to with open hands. The better one wins in a Rufspiel, and both that and the other are paid 20, 30 with Schneider and 40 with Schwarz. */
const reached = (points, isWon = points > 59) => ({ card: 14, points, all: points === 120, none: false, paid: isWon ? 20 : -20 });
const SCHNEIDER = { paid: 30 }, SCHWARZ = { all: true, paid: 40 }, priced = (points, more, isWon = points > 59) => ({ ...reached(points, isWon), all: false, ...more, ...!isWon && { paid: -(more?.paid ?? 20), all: false, none: Boolean(more?.all) } });
/** Two on the same side at another price, the one with less Augen first. */
const PRICED = [[priced(19, SCHNEIDER), priced(34)], [priced(0, SCHWARZ), priced(5, SCHNEIDER)], [priced(0, SCHWARZ), priced(0, SCHNEIDER)], [priced(85), priced(90, SCHNEIDER)], [priced(110, SCHNEIDER), priced(120, SCHWARZ)], [priced(120, SCHNEIDER), priced(120, SCHWARZ)]];
const OPEN = [...[[69, 66], [66, 66], [45, 50], [58, 66], [66, 58]].map(both => both.map(points => reached(points))), ...PRICED, ...PRICED.map(both => both.toReversed())];
const [LIKES, KINDS, BYS] = ['Like', 'StepKind', 'by'].map(codes);
/** Without the blanks that keep a number at its word. */
const loose = said => said.replaceAll('\u00a0', ' ');
/** The line on the sheet for real cards, and all else that is said there. */
const lineOf = (more, told = {}) => words.realLine({ told: { ...UNTOLD, ...told }, priced: { price: null }, news: null, totals: [0, 0, 0, 0], asks: false, saved: true, ...more });
const REFUSED = ['tout', 'points', 'runs', 'schwarz', 're'], priceOf = (won, parts, value) => ({ won, parts: parts.map(([what, value, times = 1]) => ({ what, count: 1, value, times })), value, paid: [-20, 20, 20, -20] });
const PRICES = [[true, []], [false, [['schneider', 10]]], [true, [['schneider', 10], ['schwarz', 10]]]].flatMap(([won, more]) => [[], [['kontra', 0, 2]]].map(doubled => priceOf(won, [['game', 20], ...more, ...doubled], 20)));
const REAL = [
  ...REFUSED.map(part => lineOf({ news: { what: 'cannot', part } })), lineOf({ news: { what: 'cannot', part: 'schwarz' } }, { tout: true }), ...Object.keys(words.ASKED).map(part => lineOf({ news: { what: 'lacks', part } })),
  ...['written', 'back', 'cleared', 'nothing'].map(what => lineOf({ news: { what } })), lineOf({ news: { what: 'nothing' }, totals: [20, 20, -20, -20] }), lineOf({ saved: false }), ...PRICES.flatMap(price => [lineOf({ priced: { price } }), words.outcome(price)]), ...PRICES.slice(1).map(words.sumOf),
  ...[true, false].flatMap(is => [words.pointsOf(is), words.stepOf('points', is), words.stepOf('runs', is)]), words.runsFrom(3), words.runsFrom(), words.numberOf('points', 71), words.numberOf('runs', 3),
  ...PLACES.map(declarer => words.lastWritten({ told: { ...UNTOLD, declarer }, paid: [-20, 20, 20, -20] })),
];
/** What is said at the real table: why an entry cannot have been, as long as no game is named and after that; and what is asked there. */
const REFUSALS = [...codes('reason'), 'turn', 'yours', 'theirs', 'fallen', 'shown', 'kept', 'never'], PLAYED = { game: GAMES[1], promised: 1 }, NAMING = { game: null, promised: 4 };
const refused = (reason, { place = 1, suit = 1, trick = null, view = PLAYED } = {}) => words.newsThere({ what: 'refused', refused: { at: 3, place, reason, suit }, trick }, view);
const THERE = [
  ...REFUSALS.flatMap(reason => PLACES.flatMap(place => [...SUITS, ...(reason === 'shown' ? [null] : [])].flatMap(suit => [refused(reason, { place, suit }), refused(reason, { place, suit, trick: 8 }), refused(reason, { place, suit, view: NAMING }), words.newsThere({ what: 'refused', refused: { at: 3, place, reason, suit }, trick: null, isNaming: true }, PLAYED)]))),
  ...['changed', 'only', 'thrown', 'back', 'eight'].map(what => words.newsThere({ what }, null)), ...PLACES.flatMap(place => [words.ASKED_THERE.game(place), words.newsThere({ what: 'deals', place }, null), words.playerThere(place), ...GAMES.map(game => words.playsThere(place, game))]), ...GAMES.slice(0, -1).map(words.gameThere), ...PLACES.slice(1).map(words.ASKED_THERE.card),
  ...Array.from({ length: 32 }, (_, card) => [words.newsThere({ what: 'swapped', cards: [0, card] }, null), words.ASKED_THERE.instead(card, false), words.ASKED_THERE.instead(card, true)]).flat(), ...[8, 1].map(words.ASKED_THERE.hand), words.LOADS_ONCE(55e6), words.wrongThere('Links', 9, true),
];
/** In how many of a thousand deals the card of the KI is better, and the other one: on either side of what is told otherwise. And all cases in which yours would have been the better one. */
const OFTEN = [1, 49, 50, 149, 150, 325, 949, 950, 1000].flatMap(worse => [0, 49, 50, 149, 150, 325, 450].filter(better => worse + better <= 1000).map(better => [worse, better]));
const CASES = [1, 2, 3].flatMap(place => [...Array.from({ length: 32 }, (_, card) => ({ place, card, suit: null })), ...[...SUITS, null].map(suit => ({ place, card: null, suit }))]);
/** Everything the functions can say. */
const SAID = [
  ...REAL, ...THERE, ...[7, 'far'].flatMap(warning => [words.warnsOf(warning), words.warnsSpoken(warning, 20)]), ...[0, 7].flatMap(points => [words.lessThanTip(points), words.lessSpoken(points)]),
  ...codes('Part').flatMap(what => [true, false].flatMap(won => [[1, 2], [0]].map(side => words.partMeans(what, { side, won })))), words.cardNames([4, 12, 20]),
  words.reviewOf(12), words.asTheKi(12), ...[true, false].flatMap(isWon => [null, 71].map(points => words.asTheKi(12, words.endedWith(isWon, points), 5, 8))), ...[0, 7].flatMap(points => [words.gaveAway(12, words.endedWith(true, 71), points), words.onAverage(points)]), ...OFTEN.map(often => words.onAverage(7, often)), ...CASES.flatMap(only => [words.NAMES, words.NAMES_THERE].flatMap(four => [words.onlyIf(only, four), words.onlyIfSpoken(only, four)])), ...[words.NAMES, words.NAMES_THERE].map(words.onlyIfRoom), words.costMark(7), ...['kontra', 're'].flatMap(kind => [false, true].map(repeats => words.column({ kind, trick: null, repeats }))), words.column({ kind: 'card', trick: 1 }),
  ...[null, 1].flatMap(trick => [...LIKES, null].flatMap(like => [[null, null], [true, true], [true, false], [false, false]].map(([before, after]) => words.stepSpoken({ question: words.LINE.stillKontra, trick, move: 'Weiter', like, before, after, nth: 3, steps: 8 })))), words.stepSpoken({ question: '', trick: 1, move: 'Gras-Zehn', like: 'far', cost: 7, before: null, after: null, nth: 3, steps: 8 }),
  ...[false, true].flatMap(isTout => [0, 1, 2].map(count => words.bothHad([[0], [1, 2, 3]], [17, count], isTout))), ...PLACES.flatMap(place => [words.tookIt(place), words.tookIt(place, 21), words.cardsOf(place)]), words.kiSpoken(), words.kiSpoken(.57), ...GAMES.slice(0, -1).map(words.besideSign),
  ...[...codes('About'), null].flatMap(about => [[1], [1, 3]].flatMap(who => codes('Does').flatMap(what => [false, true].flatMap(isTout => {
    const does_ = { card: 14, facts: facts(about, { who, count: who.length, over: 23, does: [does(what, { suit: 1, points: 10 }), does('frees', { suit: 1 })] }) };
    return [null, { ...does_, card: 13 }].flatMap(other => words.cardsDo(does_, other, 2, isTout));
  })))),
  ...LIKES.flatMap(like => BYS.flatMap(by => [true, false].flatMap(isCard => [false, true].map(isAlike => words.kiSays(like, by, 'Weiter', isCard, isAlike))))),
  ...OPEN.flatMap(([own, other]) => [false, true].flatMap(isTout => [true, false].flatMap(isPlayed => [other, null].flatMap(beside => [other, reached(80)].map(best => words.openCards(own, beside, best, { isTout, isPlayed })))))), words.loadKi(53e6), words.kiLoads(.4), ...[true, false].map(words.openTout),
  ...SUITS.flatMap(suit => [...codes('About'), null].flatMap(about => [[], [1], [1, 3]].flatMap(who => codes('Does').flatMap(what =>
    words.cardDoes(facts(about, { who, count: who.length, over: suit * 8 + 7, there: 10, does: [does(what, { suit, points: 10 })] }), suit * 8 + 6, 2))))),
  ...GAMES.slice(0, -1).flatMap(game => [words.likes(game), words.needs(game), words.yourHand(strength(), game), words.yourHand(strength({ trumps: 6, ober: 2, unter: 2, saus: 2, free: SUITS }), game)]),
  ...CLASSES.slice(1).map(words.onlyHigher),
  ...codes('Rule').flatMap(rule => PLACES.flatMap(who => [21, 22, 23].flatMap(card => [1, 2, 4].flatMap(count => [1, 4, 5].map(level => words.because({ rule, who, card, count, class: level })))))),
  ...['kontra', 're', 'tout'].flatMap(word => [words.doubles(word), words.doubles(word, { tout: true, suit: 1 })]),
  ...MISSING.flatMap(missing => [words.noTip({ missing, part: .41 }), words.noMove({ missing, part: .41 })]), ...[true, false].flatMap(is => [words.exercised(is), words.backThen({ paid: -40, isThrown: is, points: is ? null : 52 })]), words.noTip({ missing: 'loading', part: 1 }), words.KI.costs(53e6), words.KI.loading(.41), words.KI.failed(), words.KI.givenUp(), words.KI.ready(), words.HELP_IS(true), words.HELP_IS(false), words.MENU(false, true), words.MENU(true, true),
  words.percent(.57), words.percentSpoken(.57), words.tipPercent(.57), words.tipSpoken(), words.tipSpoken(.57), words.tipFor('Gras-Unter'), words.tipHeard('Gras-Unter'), words.tipHeard('Gras-Unter', .57), words.nearly('Herz-Zehn'), words.countedOut('Gras-Acht', 'Gras-Zehn'),
  ...Array.from({ length: 32 }, (_, card) => [words.cardName(card), words.cardName(card, true), words.again(card)]).flat(),
  ...PLACES.flatMap(place => [words.dealing(12, place), words.takes(place), words.SIE(place), ...CLASSES.map(level => words.wants(place, level)), ...GAMES.map(game => words.plays(place, game)),
    ...['deals', 'plays', 'partner', 'kontra', 're'].map(role => words.tag(place, role))]),
  ...codes('Word').filter(word => word !== 'game' && word !== 'haette').map(word => words.said({ word })),
  ...CLASSES.slice(1).map(level => words.said({ word: 'haette', class: level })),
  ...GAMES.flatMap(game => [words.gameName(game), words.called(game), words.said({ word: 'game', class: 1, game }), ...codes('Part').map(what => words.part({ what, count: 3 }, game))]),
  ...[...codes('reason'), 'tout'].flatMap(reason => SUITS.map(suit => words.why({ reason, suit: ['trump', 'less', 'tout'].includes(reason) ? null : suit }, 4))),
  words.STRONG.loading(.41), words.STRONG.failed(), words.STRONG.givenUp(), words.STRONG.costs(53e6), ...codes('opponent').map(opponent => words.OPPONENTS[opponent]), ...CLASSES.map(words.atLeast), ...codes('pace').map(pace => words.PACES[pace]), ...[0, 1, 2, 8].map(words.TRICKS), words.STAKE('×2'), words.MENU(false), words.MENU(true), words.names([0, 3]), words.names([1, 2, 3]), words.names([0]),
];
/** What one can keep count of, with the names of either table. */
const side = (places, points, lacks, won = false) => ({ places, points, lacks, won }), SIDES = [[side([0, 3], 17, 43), side([1, 2], 21, 40)], [side([0], 63, 0, true), side([1, 2, 3], 21, 9)], [side([0, 1, 3], 34, 0), side([2], 61, 0, true)]];
const COUNTED = [words.NAMES, words.NAMES_THERE].flatMap(four => [
  ...SIDES.flatMap(sides => [...sides.map(one => words.sideHas(one, four)), words.bothHave(sides, four), words.augenSpoken({ taken: [1, 2, 3, 4], sides }, four)]), words.augenSpoken({ taken: [1, 2, 3, 4], sides: null }, four), words.eachHas([1, 2, 3, 4], [0, 1], four),
  ...[[1], [1, 3], [1, 2, 3]].map(places => words.sauWith(places, four)), ...[null, ...SUITS].flatMap(suit => [words.freeSpoken(2, [suit], four), words.freeSpoken(2, [suit, 1], four), words.newsOut({ what: 'gone', suit }, four), ...[[1], [1, 3]].map(places => words.newsOut({ what: 'free', places, suit }, four))]),
  ...[0, 1, 3].map(suit => words.newsOut({ what: 'sau', place: 2, suit }, four)),
  ...[...codes('About'), null].flatMap(about => [[], [1], [1, 3]].flatMap(who => [1, 3].flatMap(count => ['seeks', 'draws'].map(what => words.liftedDoes(30, facts(about, { who, count, over: 31, does: [does(what, { suit: 3 })] }), four))))),
]).concat([null, ...SUITS].flatMap(suit => [words.sortName(suit), ...[[], [7], [7, 6]].map(cards => words.outSpoken(suit, cards))]), [0, 1, 3].map(words.sauOf), words.trumpsOut(4),
  [0, .001, .57, .999].flatMap(part => [words.guessed(part), words.guessedSpoken(part)]), ['turn', 'loading', 'failed', 'off', 'late', 'broken'].flatMap(missing => [.41, 1].map(part => words.noGuess({ missing, part }))));
SAID.push(...COUNTED);
/** What the list of earlier deals says. */
const EARLIER = [
  ...GAMES.flatMap(game => [words.playedBy(1, game), words.playedBy(2, game, words.NAMES_THERE)]), ...[0, .3, 1, 6.4, 1128].flatMap(points => [null, 0, .3, 9].map(before => words.averages(20, points, before))), words.whenAverage(10), words.whenAverage(10, true), ...[1, 2, 10].flatMap(count => [words.stillMissing(count), words.stillMissing(count, true)]),
  words.yoursOf(0, 1, 0), words.yoursOf(14, 60, 9), words.goingThrough(3, 20), words.asTheKi(null, '', 5, 8),
  ...[-50, 0, 1340].flatMap(paid => [null, 0, 12].flatMap(cost => [true, false].map(is => words.earlierSpoken({ deal: 1128, played: 'Resi, Wenz', tipped: is, paid, cost, says: cost === null && is ? words.NOTHING_ASKED : '', isLeft: cost === null && !is })))),
];
SAID.push(...EARLIER);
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
  assert.deepEqual(codes('Rule'), ['draws', 'helps', 'stops', 'seeks', 'plain', 'sau', 'leaves', 'smears', 'little', 'takes', 'home', 'weak', 'higher', 'strong', 'short', 'fat', 'kontra', 'unsure']);
  assert.deepEqual([MISSING, codes('by')], [['off', 'loading', 'failed', 'late', 'passed', 'broken'], ['ki', 'counted']]);
  assert.deepEqual([LIKES, KINDS], [['same', 'other', 'far', 'passed', 'tout'], ['say', 'name', 'kontra', 're', 'tout', 'card']]);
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
  assert.deepEqual([words.STRONG.costs(53012345), words.STRONG.costs(52499999)], ['stark braucht 53\u00a0MB', 'stark braucht 52\u00a0MB'], 'a number stays with its word');
  assert.deepEqual([words.STRONG.loading(.419), words.STRONG.failed(), words.STRONG.givenUp()], ['Lädt: 41\u00a0%, bis dahin einfach', 'Nicht geladen, es spielen die einfachen', 'Nicht geladen. „stark“ neu wählen.']);
  assert.deepEqual([words.said({ word: 'haette', class: 5 }), words.said({ word: 'haette', class: 8 })], ['Ich hätte ein Solo', 'Ich hätte einen Wenz-Tout']);
  // A Tout and a Sie are lines of their own, so the game before them is named without.
  assert.deepEqual([['game', 1], ['laufende', 3], ['tout', 1]].map(([what, count]) => words.part({ what, count }, herz)), ['Herz-Solo', '3 Laufende', 'Tout']);
  assert.deepEqual(['game', 'laufende', 'sie'].map(what => words.part({ what, count: 8 }, GAMES.at(-1))), ['Solo', '8 Laufende', 'Sie']);
  assert.deepEqual([words.amount({ value: 20, times: 1 }), words.amount({ value: 0, times: 4 })], ['20', '×4']);
});

test('help is on or off, comes from the KI, and says why there is none', () => {
  assert.deepEqual([words.HELP_IS(false), words.HELP_IS(true), words.HELP_OFFER], ['Hilfe: aus', 'Hilfe: an', 'Hilfe?']);
  assert.deepEqual([[false, true], [true, true], [true], [false]].map(state => words.MENU(...state)), ['Einstellungen, Hilfe an', 'Einstellungen, Hilfe an, neue Version', 'Einstellungen, neue Version', 'Einstellungen']);
  // Not "once", as another network of a later version costs the same again.
  assert.deepEqual([words.KI.costs(55157472), words.KI.loading(.419), words.KI.failed(), words.KI.givenUp(), words.KI.ready()], ['Tipps brauchen 55\u00a0MB', 'Lädt: 41\u00a0%', 'Nicht geladen, darum keine Tipps', 'Nicht geladen. Tipps neu wählen.', 'KI geladen']);
  assert.deepEqual(['loading', 'failed', 'off', 'late', 'passed', 'broken'].map(missing => words.noTip({ missing, part: .419 })),
    ['Lädt noch: 41\u00a0%', 'Kein Tipp: nicht geladen', 'Kein Tipp: nicht geladen', 'Kein Tipp: dauert zu lange', 'Kein Tipp: Die KI sagt hier Weiter', 'Kein Tipp: da ging etwas schief']);
  assert.deepEqual([.999, 1].map(part => words.noTip({ missing: 'loading', part })), ['Lädt noch: 99\u00a0%', 'Tipp kommt gleich'], 'all has come, and gets ready');
});

test('of the side table it is said that it was an exercise and what it was then, and why the KI makes no move', () => {
  assert.deepEqual([true, false].map(words.exercised), ['Übung: gewonnen', 'Übung: verloren']);
  assert.deepEqual([{ paid: -40, isThrown: false, points: 52 }, { paid: 1340, isThrown: false, points: null }, { paid: 0, isThrown: true, points: null }].map(words.backThen), ['Damals −40 mit 52 Augen', 'Damals +1.340', 'Damals zusammengeworfen']);
  assert.deepEqual(['loading', 'failed', 'off', 'late', 'passed', 'broken'].map(missing => loose(words.noMove({ missing, part: .419 }))),
    ['Lädt noch: 41 %', 'Die KI ist nicht geladen', 'Die KI ist nicht geladen', 'Die KI braucht zu lange', 'Die KI hätte gepasst. Dein Spiel?', 'Da ging etwas schief']);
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

test('what a card costs is told in points and on average, as in the look back, and nobody is told what he should do', () => {
  const [HO, S7] = ['HO', 'S7'].map(card);
  assert.deepEqual([words.warnsOf(7), words.warnsOf(1207), words.warnsOf('far'), words.warnsSpoken(7, HO), words.warnsSpoken('far', S7)].map(loose), ['Kostet im Schnitt 7 Punkte', 'Kostet im Schnitt 1.207 Punkte', 'Die KI rät ab', 'Herz-Ober: Kostet im Schnitt 7 Punkte.', 'Schellen-Sieben: Die KI rät ab.']);
  assert.deepEqual([words.lessThanTip(7), words.lessThanTip(0), words.lessSpoken(7), words.lessSpoken(0)].map(loose), ['−7', '≈', 'im Schnitt 7 Punkte weniger', 'im Schnitt kaum ein Unterschied']);
  // The line over the hand has room for 30 letters on every phone (Screen.svelte), and 528 points are the most that there ever were.
  for (const warning of [2, 528, 'far']) assert.ok(words.warnsOf(warning).length <= 30, words.warnsOf(warning));
  assert.deepEqual(Object.values(words.TIPS_WHEN), ['aus', 'nur warnen', 'auf Wunsch', 'immer']);
  assert.deepEqual(Object.keys(words.TIPS_THERE), ['immer', 'aus'], 'at the real table nothing is lifted');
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
  assert.deepEqual([said('SA', 'ruffed', { who: [2, 3] }), said('SK', 'ruffed', { who: [1, 2, 3] })], ['Sepp und Toni haben keine Schellen mehr.', 'Resi, Sepp und Toni haben keine Schellen mehr.']);
  assert.deepEqual([said('H10', 'under', { over: card('HA'), does: [does('frees', { suit: 2 })] }), said('HK', 'under', { over: card('H10') })], ['Die Herz-Sau ist noch draußen. Macht dich in Herz frei.', 'Die Herz-Zehn ist noch draußen.']);
  assert.deepEqual(['EA', 'GA', 'HA', 'SA'].map(name => said(name, 'top')), ['Höchste Eichel', 'Höchstes Gras', 'Höchstes Herz', 'Höchste Schellen'].map(best => `${best}, kann gestochen werden.`));
  assert.equal(said('GU', 'takes', { there: 17, does: [does('lowest')] }), 'Sticht sicher, 17 Augen. Die kleinste, die sicher reicht.');
  assert.equal(said('GU', 'open', { who: [1], there: 16 }), 'Sticht, Resi kann noch drüber, 16 Augen.');
  assert.equal(said('GU', 'open', { who: [1, 2], there: 4 }), 'Sticht, Resi und Sepp können noch drüber, 4 Augen.');
  assert.equal(said('S10', 'ours', { does: [does('smears', { points: 10 }), does('frees', { suit: 3 })] }), 'Gehört euch, sicher. Schmiert 10 Augen.', 'the first of two alone');
  assert.equal(said('S7', 'oursOpen', { who: [3], does: [does('frees', { suit: 3 })] }), 'Gehört euch, Toni kann noch drüber. Macht dich in Schellen frei.');
  assert.deepEqual([said('GO', 'robs'), said('GO', 'robs', { who: [1] }), said('GO', 'robs', { who: [1, 3] })], ['Ist schon euer Stich.', 'Euer Stich, aber Resi kann noch drüber.', 'Euer Stich, aber Resi und Toni können noch drüber.']);
  assert.deepEqual([said('G10', 'misses', { does: [does('gives', { points: 10 })] }), said('G7', 'misses', { does: [does('least')] })], ['Sticht nicht. Gibt Sepp 10 Augen.', 'Sticht nicht. Kostet am wenigsten Augen.']);
  // Whose trick it is may be open: then somebody can still take it, or it is for whoever has it. "Drüber" is only ever said of whoever would take a trick from you.
  assert.deepEqual([[3], [1, 3], []].map(who => said('G10', 'misses', { who, does: [does('adds', { points: 10 })] })),
    ['Sticht nicht. 10 Augen dazu, Toni kann den Stich noch holen.', 'Sticht nicht. 10 Augen dazu, Resi und Toni können den Stich noch holen.', 'Sticht nicht. 10 Augen für Sepp.']);
  assert.deepEqual([said('G7', null, { does: [does('runs')] }), ...SUITS.map(suit => said('G7', null, { does: [does('fresh', { suit })] }))],
    ['Läuft davon.', 'Eichel wurde noch nicht angespielt.', 'Gras wurde noch nicht angespielt.', 'Herz wurde noch nicht angespielt.', 'Schellen wurden noch nicht angespielt.']);
});

test('nothing that is said of a tip judges a move or tells what one should do, nor does the reason for it', () => {
  const all = [...SAID, ...constants];
  assert.ok(all.length > 1000);
  // What your cards have cost in all has the word that the table has for it, and is no more than a sum of what was counted.
  // So has the list of earlier deals, over the numbers and for which of them it shows.
  const SUMS = / · (nichts|[\d.]+\u00a0Punkte) verschenkt$|^verschenkt$|^Bisher nichts verschenkt\.$|im Schnitt (nichts|(weniger als )?[\d.]+\u00a0Punkte?) verschenkt|, (nichts|[\d.]+\u00a0Punkte) verschenkt$/;
  // And which of two cards is better in how many deals is what was counted, and told of a deal that is over alone.
  const COUNTED_OVER = /: besser in (wenigen|fast allen|\d\u00a0von\u00a010) Verteilungen(, sonst gleich|, schlechter in\u00a0\d(\u00a0von\u00a010)?)?\.$|^Deine Karte ist nur besser, wenn /;
  for (const said of all.map(said => said.replace(SUMS, '').replace(COUNTED_OVER, ''))) assert.doesNotMatch(said, /üblich|meistens|normalerweise|besser|schlechter als|falsch|richtig|Fehler|\bman\b|verschenk|zu schade|zu schwach|zu wenig|reicht es nicht|irrt/i, said);
});

test('a reason begins with "Warum:", or says that it is one for any trump or any plain card, says "du" to you, and is no more than a line or two', () => {
  const all = SAID.filter(said => said.startsWith('Warum')), said = reason => loose(words.because(reason));
  assert.ok(all.length > 500);
  for (const one of all) assert.ok(/^Warum( Trumpf| Farbe)?: \S.+\.$/.test(one) && one.length < 80 && !/\bSie\b|\bIhnen\b|\bIhr\b/.test(one), one);
  assert.deepEqual(codes('Rule').filter(rule => !said({ rule }).startsWith('Warum: ')), ['draws', 'helps', 'plain']);
  assert.deepEqual([0, 2].map(who => said({ rule: 'little', who })), ['Der Stich ist den Gegnern', 'Den Stich hat Sepp'].map(theirs => `Warum: ${theirs} sicher, also keine Augen dazu.`));
  assert.deepEqual([0, 3].map(who => said({ rule: 'seeks', who })), ['Warum: Wer nicht spielt, sucht die Sau. Dann zeigt sich, wer mitspielt.', 'Warum: Wer nicht spielt, sucht die Sau.']);
  assert.deepEqual([20, 21, 22, 23].map(card => said({ rule: 'fat', card: card - 8 })), ['deine Gras-Ober', 'dein Gras-König', 'deine Gras-Zehn', 'deine Gras-Sau'].map(own => `Warum: Bei der gerufenen Sau ist ${own} gut aufgehoben.`));
  assert.deepEqual([said({ rule: 'short', card: card('E9'), count: 1 }), said({ rule: 'short', card: card('S9'), count: 2 })], ['Warum: Von Eichel hast du nur 1 Karte, da bist du schnell frei.', 'Warum: Von Schellen hast du nur 2 Karten, da bist du schnell frei.']);
  assert.deepEqual([3, 4].map(count => said({ rule: 'weak', count })), ['Warum: Für ein Spiel fehlen dir Trümpfe.', 'Warum: Für ein Spiel fehlen dir hohe Trümpfe.']);
});

test('the hand, the game and the three words that double are told in the words of the table', () => {
  const [gras, wenz, solo] = [{ kind: 'ruf', suit: 1, tout: false }, { kind: 'wenz', suit: null, tout: false }, { kind: 'solo', suit: 2, tout: true }];
  assert.deepEqual([gras, wenz, solo].map(game => words.likes(game)), ['Am liebsten mit der Gras-Sau.', 'Am liebsten einen Wenz.', 'Am liebsten ein Herz-Solo-Tout.']);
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
  assert.deepEqual([words.doubles('kontra'), words.doubles('kontra', { tout: true })], ['Verdoppelt alles. Euch reichen weiter 60\u00a0Augen.', 'Verdoppelt alles. Euch reicht weiter ein Stich.']);
  assert.deepEqual([words.doubles('re'), words.doubles('re', { suit: 1 })], ['Verdoppelt noch einmal.', 'Verdoppelt noch einmal. Damit wissen alle, dass du die Gras-Sau hast.']);
  assert.deepEqual([words.nearly('Herz-Zehn'), words.countedOut('Eichel-Zehn', 'Eichel-Sieben')], ['Fast genauso gern: Herz-Zehn.', 'Die KI allein hätte Eichel-Sieben gespielt. Durchgerechnet liegt Eichel-Zehn vorn.']);
  assert.deepEqual([4, 5, 8, 9].map(words.onlyHigher), ['Möglich wäre nur ein Wenz oder ein Solo.', 'Möglich wäre nur ein Solo.', 'Möglich wäre nur ein Tout.', 'Möglich wäre nur ein Tout.']);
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

test('your hand is told with its game only where nobody sees yet which one is meant', () => {
  const hand = (kind, suit, isNamed) => loose(words.yourHand(strength({ trumps: 6, ober: 1, unter: 1, saus: 1, free: [1] }), { kind, suit, tout: false }, isNamed));
  assert.deepEqual([hand('solo', 3, false), hand('solo', 3, true), hand('solo', 3)], ['Dein Blatt für ein Schellen-Solo: 6 Trümpfe, davon 1 Ober und 1 Unter, dazu 1 Sau, in Gras frei.', ...Array(2).fill('Dein Blatt: 6 Trümpfe, davon 1 Ober und 1 Unter, dazu 1 Sau, in Gras frei.')]);
  assert.equal(loose(words.yourHand(strength({ trumps: 3, unter: 3, saus: 2 }), { kind: 'wenz', suit: null, tout: false }, false)), 'Dein Blatt für einen Wenz: 3 Unter, dazu 2 Sauen.');
});

test('the review says which deal it is, how it ended, how often you did what the KI would have done, and where you stand in it', () => {
  assert.deepEqual([words.REVIEW, words.reviewOf(1128), words.asTheKi(12, 'verloren mit 57', 5, 8), words.asTheKi(12, 'gewonnen', 0, 8), words.asTheKi(12, '', 1, 1), words.asTheKi(12)],
    ['Rückblick', 'Rückblick, Spiel 1.128', 'Spiel 12 · verloren mit 57 · 5 von 8 wie die KI', 'Spiel 12 · gewonnen · 0 von 8 wie die KI', 'Spiel 12 · 1 von 1 wie die KI', 'Spiel 12']);
  // And what your cards have cost in all, in points, which are none of the Augen.
  assert.deepEqual([words.gaveAway(12, 'gewonnen mit 71', 12), words.gaveAway(12, 'verloren', 1128), words.gaveAway(12, 'verloren mit 57', 0)].map(loose), ['Spiel 12 · gewonnen mit 71 · 12 Punkte verschenkt', 'Spiel 12 · verloren · 1.128 Punkte verschenkt', 'Spiel 12 · verloren mit 57 · nichts verschenkt']);
  // In a Tout no Augen are counted.
  assert.deepEqual([words.endedWith(true, 71), words.endedWith(false, 0), words.endedWith(true), words.endedWith(false)], ['gewonnen mit 71', 'verloren mit 0', 'gewonnen', 'verloren']);
  assert.deepEqual(KINDS.map(kind => words.column({ kind, trick: kind === 'card' ? 1 : null })), ['', '', '×2', '×4', '', '2.']);
  assert.deepEqual(['kontra', 're'].map(kind => words.column({ kind, trick: null, repeats: true })), ['1.×2', '1.×4'], 'asked once more, as the first card lay');
  assert.deepEqual(LIKES.map(like => words.LIKES[like]), ['✓', '·', '≠', undefined, undefined], 'no mark where the KI is no measure');
  const stands = more => words.stepSpoken({ question: '', trick: 1, move: 'Gras-Zehn', like: 'far', before: true, after: true, nth: 3, steps: 8, ...more });
  assert.equal(stands(), '2. Stich, Gras-Zehn, die KI klar anders, zu gewinnen vorher und nachher, 3 von 8');
  assert.equal(loose(stands({ cost: 7 })), '2. Stich, Gras-Zehn, im Schnitt 7 Punkte weniger, zu gewinnen vorher und nachher, 3 von 8');
  assert.equal(stands({ like: 'other', after: false }), '2. Stich, Gras-Zehn, die KI anders, zu gewinnen vorher, nachher nicht mehr, 3 von 8');
  assert.equal(stands({ like: 'same', before: false, after: false }), '2. Stich, Gras-Zehn, wie die KI, nicht zu gewinnen, 3 von 8');
  assert.equal(stands({ like: null, before: null, after: null }), '2. Stich, Gras-Zehn, 3 von 8', 'before anything is known');
  const word = (question, move, like = 'same') => words.stepSpoken({ question, trick: null, move, like, before: null, after: null, nth: 1, steps: 8 });
  assert.deepEqual([word(words.LINE.speak, 'Weiter'), word(words.LINE.stillKontra, 'Kontra', 'far'), word(words.LINE.name, 'Wenz', 'passed'), word(words.LINE.name, 'Wenz-Tout', 'tout')],
    ['Spielst du? Weiter, wie die KI, 1 von 8', 'Doch Kontra? Kontra, die KI klar anders, 1 von 8', 'Was spielst du? Wenz, die KI hätte gepasst, 1 von 8', 'Was spielst du? Wenz-Tout, die KI ohne Tout, 1 von 8']);
});

test('the review says what both sides had, what became of the trick, and whose cards lie there', () => {
  assert.deepEqual([[[[0, 3], [1, 2]], [17, 0]], [[[0], [1, 2, 3]], [40, 12]], [[[0, 1, 3], [2]], [17, 20]], [[[0], [1, 2, 3]], [3, 0], true], [[[0, 1, 3], [2]], [0, 1], true], [[[0, 1, 3], [2]], [0, 4], true]].map(had => loose(words.bothHad(...had))),
    ['Ihr 17, sie 0 Augen', 'Du 40, sie 12 Augen', 'Ihr 17, Sepp 20 Augen', 'Du 3, sie 0 Stiche', 'Ihr 0, Sepp 1 Stich', 'Ihr 0, Sepp 4 Stiche']);
  assert.deepEqual([words.tookIt(2, 21), words.tookIt(0, 17), words.tookIt(2), words.tookIt(1, 0)], ['Stich für Sepp: 21', 'Dein Stich: 17', 'Stich für Sepp', 'Stich für Resi: 0']);
  assert.deepEqual([words.cardsOf(0), words.cardsOf(1), words.kiSpoken(.569), words.kiSpoken()], ['Deine Karten', 'Karten von Resi', 'KI, 57 Prozent', 'KI']);
  // Beside a sign the suit needs no name.
  assert.deepEqual([{ kind: 'ruf', suit: 1, tout: false }, { kind: 'wenz', suit: null, tout: true }, { kind: 'solo', suit: 3, tout: false }, { kind: 'solo', suit: 3, tout: true }].map(words.besideSign), ['Sau', 'Wenz-Tout', 'Solo', 'Solo-Tout']);
  assert.deepEqual([words.KI_ASKED, words.OPENING], ['KI …', 'Mit offenen Karten …'], 'where something is still to come its sentence has begun');
});

test('two cards are set beside each other in short words, each with what the other does not do', () => {
  const short = (about, more, of = 'G9', isTout = false) => loose(words.inShort(facts(about, more), card(of), 2, isTout).join(', ')), beside = (...both) => words.cardsDo(...both.map(([name, about, more]) => ({ card: card(name), facts: facts(about, more) }))).map(loose);
  // Above them all hands lie open: of whoever could have done something it says no more than that he is still to come.
  assert.deepEqual([['comes', { does: [does('seeks', { suit: 1 })] }], ['comes'], ['safe'], ['higher', { count: 2 }], ['higher', { count: 1 }], ['ruffed', { who: [1] }], ['ruffed', { who: [1, 2] }], ['under', { over: card('HA') }], ['top'], ['takes'], ['open', { who: [1] }], ['open', { who: [1, 2] }], ['misses'], ['ours'], ['oursOpen', { who: [3] }],
    ['oursOpen', { who: [1, 3] }], ['robs'], ['robs', { who: [1] }], ['robs', { who: [1, 3] }], [null]].map(said => short(...said)),
  ['sucht die Sau', 'die Sau muss kommen', 'kein Gegner kann drüber', '2 höhere draußen', '1 höherer draußen', 'Resi hat kein Gras', 'Resi und Sepp haben kein Gras', 'Herz-Sau noch draußen', 'höchstes Gras', 'Stich sicher', 'sticht, Resi kommt noch', 'sticht, Resi und Sepp kommen noch', 'sticht nicht', 'gehört euch',
    'gehört euch, Toni kommt noch', 'gehört euch, Resi und Toni kommen noch', 'schon euer Stich', 'euer Stich, Resi kommt noch', 'euer Stich, Resi und Toni kommen noch', '']);
  assert.deepEqual(['EA', 'G10', 'HK', 'SA'].map(name => short('top', {}, name)), ['höchste Eichel', 'höchstes Gras', 'höchstes Herz', 'höchste Schellen']);
  const DOES = [does('seeks'), does('draws'), does('runs'), does('smears', { points: 10 }), does('gives', { points: 10 }), does('adds', { points: 10 }), does('lowest'), does('least'), does('frees', { suit: 3 }), does('fresh', { suit: 0 })];
  assert.deepEqual(DOES.map(one => short(null, { does: [one] })),
    ['sucht die Sau', 'zieht Trumpf', 'läuft davon', 'schmiert 10 Augen', 'gibt Sepp 10 Augen', '10 Augen für Sepp', 'die kleinste, die sicher reicht', 'kostet am wenigsten Augen', 'macht dich in Schellen frei', 'neue Farbe']);
  assert.equal(short('top', { does: [does('fresh', { suit: 3 })] }, 'SA'), 'höchste Schellen, neue Farbe', 'and nothing twice');
  // In a Tout nobody counts Augen, and only who takes the trick is of any matter.
  assert.deepEqual(DOES.map(one => short('misses', { does: [one] }, 'G9', true)), ['sucht die Sau', 'sticht nicht, zieht Trumpf', 'sticht nicht, läuft davon', ...Array(3).fill('sticht nicht'), 'sticht nicht, die kleinste, die sicher reicht', 'sticht nicht', 'sticht nicht, macht dich in Schellen frei', 'sticht nicht, neue Farbe']);
  // That it empties a suit is said beside anything else, and of all other pairs only the first.
  const FREES = does('frees', { suit: 1 });
  assert.deepEqual([[does('least'), FREES], [does('gives', { points: 4 }), FREES], [FREES, does('fresh', { suit: 1 })], [does('gives', { points: 4 }), does('least')]].map(all => short('misses', { does: all })),
    ['sticht nicht, kostet am wenigsten Augen, macht dich in Gras frei', 'sticht nicht, gibt Sepp 4 Augen, macht dich in Gras frei', 'sticht nicht, macht dich in Gras frei', 'sticht nicht, gibt Sepp 4 Augen']);
  assert.equal(short('misses', { does: [does('smears', { points: 11 }), FREES] }, 'GA', true), 'sticht nicht, macht dich in Gras frei');
  assert.deepEqual([[1], [1, 2]].map(who => short('misses', { who, does: [does('adds', { points: 11 })] })), ['sticht nicht, 11 Augen dazu, Resi kommt noch', 'sticht nicht, 11 Augen dazu, Resi und Sepp kommen noch']);
  assert.deepEqual(['E9', 'H9', 'S9'].map(name => short('ruffed', { who: [3] }, name)), ['Toni hat keine Eichel', 'Toni hat kein Herz', 'Toni hat keine Schellen']);
  // Your Zehn seeks, and the KI would have drawn trumps.
  const ZEHN = ['G10', 'comes', { does: [does('seeks', { suit: 1 }), does('gives', { points: 10 })] }], ACHT = ['H8', 'higher', { count: 5, does: [does('draws')] }];
  assert.deepEqual(beside(ZEHN, ACHT), ['Gras-Zehn: sucht die Sau, gibt 10 Augen mit.', 'Herz-Acht: 5 höhere draußen, zieht Trumpf.']);
  assert.deepEqual(beside(ZEHN), ['Gras-Zehn: sucht die Sau, gibt 10 Augen mit.'], 'yours alone where the KI would have played it too');
  assert.deepEqual(beside(['HO', 'takes'], ['GU', 'open', { who: [1] }]), ['Herz-Ober: Stich sicher.', 'Gras-Unter: sticht, Resi kommt noch.']);
  assert.deepEqual(beside(['GU', 'open', { who: [1] }], ['G9', 'oursOpen', { who: [1] }]), ['Gras-Unter: sticht, Resi kommt noch.', 'Gras-Neun: gehört euch, Resi kommt noch.'], 'whoever takes the trick, and whoever leaves it');
  // Only what is not the same of both is said, and only if there is nothing of that, what is.
  assert.deepEqual(beside(['EO', 'higher', { count: 1, does: [does('draws')] }], ACHT), ['Eichel-Ober: 1 höherer draußen.', 'Herz-Acht: 5 höhere draußen.']);
  assert.deepEqual([beside(['S10', 'ours', { does: [does('smears', { points: 10 })] }], ['S7', 'ours']), beside(['S7', 'ours'], ['S10', 'ours', { does: [does('smears', { points: 10 })] }])],
    [['Schellen-Zehn: schmiert 10 Augen.'], ['Schellen-Zehn: schmiert 10 Augen.']]);
  const LEAST = { does: [does('least')] };
  assert.deepEqual(beside(['E8', 'oursOpen', { who: [1], ...LEAST }], ['G8', 'oursOpen', { who: [1], does: [...LEAST.does, FREES] }]), ['Gras-Acht: macht dich in Gras frei.'], 'the one thing that only one of them does');
  assert.deepEqual([beside(['GU', 'takes'], ['SU', 'takes']), beside(['G8', 'misses', LEAST], ['S8', 'misses', LEAST]), beside(['GU', null], ['SU', null]), beside(['GU', null])],
    [['Gras-Unter: Stich sicher. Schellen-Unter auch.'], ['Gras-Acht: sticht nicht, kostet am wenigsten Augen. Schellen-Acht auch.'], [], []]);
});

test('the review says what the KI would have done and how clearly, that it has counted, that its card makes no difference, and where it is no measure only what it would have done itself', () => {
  assert.deepEqual([words.kiSays('same', 'ki', 'Herz-Acht'), words.kiSays('other', 'ki', 'Gras-Unter'), words.kiSays('far', 'ki', 'Herz-Acht'), words.kiSays('other', 'counted', 'Eichel-Unter'), words.kiSays('far', 'counted', 'Eichel-Unter'), words.kiSays('same', 'counted', 'Eichel-Unter')],
    ['Wie die KI.', 'Die KI hätte Gras-Unter gespielt.', 'Die KI war klar für Herz-Acht.', 'Die KI hat durchgerechnet: Eichel-Unter.', 'Die KI hat durchgerechnet: Eichel-Unter.', 'Wie die KI.']);
  // And behind that what its card brings beside yours, where that can be known. No line ends between the number and its word.
  assert.deepEqual([words.onAverage(7), words.onAverage(1128), words.onAverage(0), words.AVERAGE, words.costMark(7), words.costMark(120)], ['Im Schnitt 7\u00a0Punkte mehr.', 'Im Schnitt 1.128\u00a0Punkte mehr.', 'Im Schnitt kaum ein Unterschied.', 'Im Schnitt …', '−7', '−120']);
  // And where that comes from: in tenths of the deals, and at the ends in words. Where the other card is better in hardly any it is told as good as this one in all the rest.
  const often = (...both) => loose(words.onAverage(7, both)).replace('Im Schnitt 7 Punkte mehr: ', '');
  assert.deepEqual([[1, 0], [49, 0], [50, 0], [149, 0], [150, 0], [320, 26], [949, 0], [950, 0], [1000, 0]].map(both => often(...both)), ['besser in wenigen Verteilungen, sonst gleich.', 'besser in wenigen Verteilungen, sonst gleich.', 'besser in 1 von 10 Verteilungen, sonst gleich.',
    'besser in 1 von 10 Verteilungen, sonst gleich.', 'besser in 2 von 10 Verteilungen, sonst gleich.', 'besser in 3 von 10 Verteilungen, sonst gleich.', 'besser in 9 von 10 Verteilungen, sonst gleich.', 'besser in fast allen Verteilungen.', 'besser in fast allen Verteilungen.']);
  assert.deepEqual([[320, 49], [320, 50], [320, 149], [320, 250], [550, 450], [940, 60], [950, 50], [49, 50], [30, 150]].map(both => often(...both)), ['besser in 3 von 10 Verteilungen, sonst gleich.', 'besser in 3 von 10 Verteilungen, schlechter in 1.', 'besser in 3 von 10 Verteilungen, schlechter in 1.',
    'besser in 3 von 10 Verteilungen, schlechter in 3.', 'besser in 6 von 10 Verteilungen, schlechter in 4.', 'besser in 9 von 10 Verteilungen, schlechter in 1.', 'besser in fast allen Verteilungen.', 'besser in wenigen Verteilungen, schlechter in 1 von 10.', 'besser in wenigen Verteilungen, schlechter in 2 von 10.']);
  // Of ten there are never more than ten.
  for (const [worse, better] of OFTEN) { const [is, not = 0] = [...often(worse, better).matchAll(/in (\d)(?! von 10\.)/g)].map(([, n]) => Number(n)); assert.ok(!is || is + not <= 10, `${worse}, ${better}`); }
  assert.equal(loose(words.onAverage(0, [320, 50])), 'Im Schnitt kaum ein Unterschied.');
  assert.deepEqual([words.kiSays('other', 'ki', 'Ich spiele', false), words.kiSays('far', 'ki', 'Weiter', false)], ['Die KI hätte „Ich spiele“ gesagt.', 'Die KI war klar für „Weiter“.']);
  assert.equal(words.kiSays('same', 'ki', 'Gras-Ober', true, true), 'Wie die KI: Gras-Ober wäre hier dasselbe.');
  // Whoever has said yes with such a hand hears that it would have passed, and never which game it would have named.
  assert.equal(words.kiSays('passed', 'ki', 'Wenz', false), 'Die KI hätte „Weiter“ gesagt und nennt darum kein Spiel.');
  assert.deepEqual(words.kiSays('tout', 'ki', 'Schellen-Solo', false), 'Die KI hätte „Schellen-Solo“ gesagt, an einen Tout denkt sie nicht.');
  assert.deepEqual([words.kiLoads(.419), words.WITHOUT_KI, words.TRY_AGAIN, words.loadKi(53_441_371)], ['Lädt noch: 41\u00a0%', 'Ohne KI.', 'Nochmal versuchen', 'KI laden, 53\u00a0MB'], 'and no line ends between a number and its unit');
});

test('with open cards the review says what your card would have come to, beside the KI\'s or the best, and how the game would have ended', () => {
  const says = (own, other, best = other, more = {}) => loose(words.openCards(reached(own), other === null ? null : reached(other), reached(best), more));
  assert.deepEqual([says(71, 71), says(69, 66), says(45, 50), says(50, 45), says(58, 66), says(66, 58)], [
    'wären beide gleich: 71 Augen, gewonnen', 'wären es 69 statt 66 Augen: gewonnen so oder so', 'wären es 45 statt 50 Augen: verloren so oder so', 'wären es 50 statt 45 Augen: verloren so oder so',
    'hätte deine Karte das Spiel gekostet: 58 statt 66 Augen', 'hätte deine Karte das Spiel gerettet: 66 statt 58 Augen'].map(what => `Mit offenen Karten ${what}.`));
  // You played what the KI would have played, or there is no KI: beside the best of all, which has its name there if it is another one. All these cards are the Gras-Zehn.
  assert.deepEqual([says(71, null, 71), says(66, null, 69), says(45, null, 45), says(45, null, 50), says(58, null, 66)], [
    'brächte deine Karte das Meiste: 71 Augen, gewonnen', 'brächte Gras-Zehn 69 statt 66 Augen: gewonnen so oder so', 'brächte deine Karte das Meiste: 45 Augen, verloren', 'brächte Gras-Zehn 50 statt 45 Augen: verloren so oder so',
    'hätte deine Karte das Spiel gekostet: Gras-Zehn brächte 66 statt 58 Augen'].map(what => `Mit offenen Karten ${what}.`));
  // Where yours and the KI's would both have lost, and a third card would not, that one is named.
  assert.deepEqual([says(59, 59, 65), says(54, 57, 73), says(59, 59, 59)], ['Mit offenen Karten wäre es mit beiden verloren: 59 Augen. Gewonnen hätte Gras-Zehn: 65.', 'Mit offenen Karten wäre es mit beiden verloren: 54 und 57 Augen. Gewonnen hätte Gras-Zehn: 73.', 'Mit offenen Karten wären beide gleich: 59 Augen, verloren.']);
  // The other side wins with 60 already.
  assert.equal(words.openCards(reached(60, false), reached(61), reached(61)), 'Mit offenen Karten hätte deine Karte das Spiel gekostet: 60 statt 61\u00a0Augen.', 'and the number stays with its word on one line');
  // A card that you only ask about was not played.
  assert.deepEqual([says(58, 66, 66, { isPlayed: false }), says(66, 58, 66, { isPlayed: false }), says(64, 66, 69, { isPlayed: false }), says(71, null, 71, { isPlayed: false })],
    ['hätte diese Karte das Spiel gekostet: 58 statt 66 Augen', 'hätte diese Karte das Spiel gerettet: 66 statt 58 Augen', 'wären es 64 statt 66 Augen: gewonnen so oder so', 'brächte diese Karte das Meiste: 71 Augen, gewonnen'].map(what => `Mit offenen Karten ${what}.`));
});

test('where two cards end on the same side of the game but at another price the review says what makes that, and where every card comes to the same it praises none', () => {
  const says = (own, other, best = other, more = {}) => loose(words.openCards(own, other, best, more)).replace(/^Mit offenen Karten (.*)\.$/, '$1');
  assert.deepEqual(PRICED.map(([less, more]) => [says(less, more), says(more, less)]), [
    ['wären es 19 statt 34 Augen: verloren, und mit Schneider', 'wären es 34 statt 19 Augen: verloren, aber ohne Schneider'],
    ['wären es 0 statt 5 Augen: verloren, und Schwarz', 'wären es 5 statt 0 Augen: verloren, aber nicht Schwarz'],
    // A single trick without any Augen is enough against Schwarz.
    ['wären es auch 0 Augen: verloren, und Schwarz', 'wären es auch 0 Augen: verloren, aber nicht Schwarz'],
    ['wären es 85 statt 90 Augen: gewonnen, aber ohne Schneider', 'wären es 90 statt 85 Augen: gewonnen, und mit Schneider'],
    ['wären es 110 statt 120 Augen: gewonnen, aber nicht Schwarz', 'wären es 120 statt 110 Augen: gewonnen, und Schwarz'],
    ['wären es auch 120 Augen: gewonnen, aber nicht Schwarz', 'wären es auch 120 Augen: gewonnen, und Schwarz'],
  ]);
  // Beside the best of all it is that one of which it is said.
  assert.deepEqual(PRICED.map(([less, more]) => says(less, null, more)), [
    'brächte Gras-Zehn 34 statt 19 Augen: verloren, aber ohne Schneider', 'brächte Gras-Zehn 5 statt 0 Augen: verloren, aber nicht Schwarz', 'brächte Gras-Zehn auch 0 Augen: verloren, aber nicht Schwarz',
    'brächte Gras-Zehn 90 statt 85 Augen: gewonnen, und mit Schneider', 'brächte Gras-Zehn 120 statt 110 Augen: gewonnen, und Schwarz', 'brächte Gras-Zehn auch 120 Augen: gewonnen, und Schwarz',
  ]);
  const [low, high] = [reached(21), reached(105)], isAll = true;
  assert.deepEqual([says(low, null, low, { isAll }), says(high, high, high, { isAll }), says(low, low, low, { isAll, isPlayed: false }), says(low, null, low, { isAll, isTout: true })],
    ['wären alle gleich: 21 Augen, verloren', 'wären alle gleich: 105 Augen, gewonnen', 'wären alle gleich: 21 Augen, verloren', 'wären alle gleich: verloren']);
});

test('nothing that is said of open cards can be taken for how the deal did end', () => {
  // The deal may have been won all the same, or lost, as nobody saw all four hands.
  const all = OPEN.flatMap(([own, other]) => [false, true].flatMap(isTout => [other, null].flatMap(beside => [other, reached(80)].map(best => words.openCards(own, beside, best, { isTout })))));
  for (const said of [...all, ...[true, false].map(words.openTout)]) assert.match(said, /^Mit offenen Karten (wäre|wären|hätte|brächte) /, said);
});

test('when your card would have been the better one is told of a card that somebody has, or of a suit or the trumps that he has none of, as it is said at the table', () => {
  const only = (place, name, suit = null, four) => words.onlyIf({ place, card: name && card(name), suit }, four);
  assert.deepEqual(['ES', 'SZ', 'HO', 'EU', 'GK', 'H7', 'E8', 'S9'].map(name => only(3, { ES: 'EA', SZ: 'S10' }[name] ?? name)), ['die Eichel-Sau', 'die Schellen-Zehn', 'den Herz-Ober', 'den Eichel-Unter', 'den Gras-König', 'die Herz-Sieben', 'die Eichel-Acht', 'die Schellen-Neun'].map(what => `Deine nur, wenn Toni ${what} hat.`));
  assert.deepEqual([0, 1, 2, 3, null].map(suit => only(1, null, suit)), ['keine Eichel', 'kein Gras', 'kein Herz', 'keine Schellen', 'keinen Trumpf'].map(what => `Deine nur, wenn Resi ${what} mehr hat.`));
  assert.deepEqual([1, 2, 3].map(place => only(place, 'GA', null, words.NAMES_THERE)), ['Links', 'Drüben', 'Rechts'].map(name => `Deine nur, wenn ${name} die Gras-Sau hat.`));
  // It comes later than all else, and then is heard by itself.
  assert.deepEqual([words.onlyIfSpoken({ place: 3, card: card('EA'), suit: null }), words.onlyIfSpoken({ place: 2, card: null, suit: null }, words.NAMES_THERE)], ['Deine Karte ist nur besser, wenn Toni die Eichel-Sau hat.', 'Deine Karte ist nur besser, wenn Drüben keinen Trumpf mehr hat.']);
});

test('in a Tout the review counts no Augen', () => {
  const [won, lost] = [reached(120), reached(109, false)], says = (own, other, best = other, isPlayed = true) => words.openCards(own, other, best, { isTout: true, isPlayed });
  assert.deepEqual([says(won, won), says(lost, reached(98, false)), says(lost, won), says(won, lost), says(won, null, won), says(lost, null, reached(118, false)), says(lost, null, won), says(lost, won, won, false)],
    ['wären beide gleich: gewonnen', 'wären beide gleich: verloren', 'hätte deine Karte das Spiel gekostet', 'hätte deine Karte das Spiel gerettet', 'wäre es gewonnen', 'wäre es verloren', 'hätte deine Karte das Spiel gekostet, mit Gras-Zehn wäre es gewonnen', 'hätte diese Karte das Spiel gekostet'].map(what => `Mit offenen Karten ${what}.`));
  assert.equal(says(lost, reached(98, false), won), 'Mit offenen Karten wäre es mit beiden verloren. Gewonnen hätte Gras-Zehn.');
  assert.deepEqual([true, false].map(words.openTout), ['Mit offenen Karten wäre er gewonnen.', 'Mit offenen Karten wäre er verloren.']);
});

test('the marks of the review have a list of their own, from the top of the screen down, and of what means something else there none says what it means at the table', () => {
  const means = marks => Object.fromEntries(marks.map(({ mark, means }) => [mark, means])), [table, review] = [words.MARKS, words.REVIEW_MARKS].map(means);
  assert.deepEqual(Object.keys(review), ['words', 'likes', 'cost', 'halves', 'opened', 'led', 'took', 'later', 'asked', 'clear', 'share', 'ki']);
  assert.equal(review.likes, 'Wie die KI. Anders. Beim Ansagen und im ersten Stich: Die KI war klar für etwas anderes; schlechter muss deins darum nicht sein. Ohne Zeichen: Dazu sagt die KI nichts.');
  assert.equal(review.cost, 'So viele Punkte auf der Abrechnung, nicht Augen, bringt deine Karte im Schnitt weniger als die der KI, über viele mögliche Verteilungen gerechnet. Ab dem zweiten Stich, davor weiß es niemand.');
  assert.deepEqual([review.opened, review.halves, review.later], ['So viele Augen wären es, wenn ab da alle vier alles sehen und bestens spielen.', 'Mit offenen Karten von hier an gewonnen oder verloren.', 'Kam erst nach deiner. Bei dir: Durfte nicht.']);
  // At the table a press on a lifted card plays it, and one on a dark card says why it may not go. Here neither does.
  assert.deepEqual([table.lifted, table.veiled], ['Gehoben. Nochmal antippen spielt sie.', 'Darf jetzt nicht. Antippen sagt, warum.']);
  assert.ok(!Object.values(review).some(said => /spielt sie|sagt, warum/.test(said)) && Object.keys(table).every(mark => !['likes', 'cost', 'opened', 'halves', 'later'].includes(mark)));
  assert.equal(review.led, table.led);
  assert.deepEqual(words.REVIEW_MARKS.filter(({ mark }) => ['clear', 'share'].includes(mark)).map(({ name }) => name), ['Helles Fähnchen, 57 %', 'Dunkles Fähnchen, 35 %']);
});

test('a game with real cards is told in few and plain words, and nobody there is called "Sie"', () => {
  assert.deepEqual([words.PRICE, words.REAL_TABLE, ...words.SEATS, ...Object.values(words.KINDS), ...Object.values(words.ASKED), ...Object.values(words.SWITCHES), words.YES, words.WRITE, words.CLEAR, words.BEFORE, words.CLOSE], ['Abrechnung', 'Am echten Tisch', 'Ich', 'Links', 'Drüben', 'Rechts',
    'Rufspiel', 'Wenz', 'Solo', 'Sie', 'Wer spielt?', 'Welches Spiel?', 'Mit wem?', 'Wie viele Augen?', 'Alle Stiche?', 'Tout', 'Schwarz', 'Kontra', 'Re', 'Ja', 'Aufschreiben', 'Eingabe leeren', 'Bisher', 'Schließen']);
  assert.deepEqual(REFUSED.map(part => lineOf({ news: { what: 'cannot', part } })), ['Tout nur bei Wenz und Solo', 'Es gibt nur 120 Augen', 'Mehr Laufende gibt es nicht', 'Schwarz nur bei 0 oder 120 Augen', 'Re gibt es nur nach Kontra']);
  assert.equal(lineOf({ news: { what: 'cannot', part: 'schwarz' } }, { tout: true }), 'Im Tout zählt Schwarz nicht');
  assert.deepEqual(['written', 'back', 'cleared', 'nothing'].map(what => lineOf({ news: { what } })), ['Aufgeschrieben', 'Zurückgenommen', 'Eingabe geleert', 'Noch nichts aufgeschrieben']);
  // Of more games than can be taken back something is written all the same.
  assert.equal(lineOf({ news: { what: 'nothing' }, totals: [-150, 450, -150, -150] }), 'Weiter zurück geht es nicht');
  assert.deepEqual([lineOf({ asks: true, priced: { price: PRICES[0] } }), lineOf({ asks: 'twice', priced: { price: PRICES[0] } }), lineOf({ saved: false }), lineOf({})], ['Alle Punkte auf null?', 'Steht schon da. Nochmal?', 'Hier wird nichts gespeichert.', '']);
  assert.deepEqual([priceOf(true, [['game', 20]], 20), priceOf(false, [['game', 50], ['schneider', 10]], 60), priceOf(true, [['game', 50], ['schneider', 10], ['schwarz', 10], ['laufende', 990], ['kontra', 0, 2], ['re', 0, 2]], 4240)].map(price => [words.outcome(price), words.sumOf(price)]),
    [['Gewonnen, macht 20', ''], ['Schneider verloren, macht 60', '50 + 10'], ['Schwarz gewonnen, macht 4.240', '(50 + 10 + 10 + 990) × 4']]);
  assert.equal(words.sumOf(priceOf(true, [['game', 20], ['kontra', 0, 2]], 40)), '20 × 2');
  assert.deepEqual([words.pointsOf(true), words.pointsOf(false), words.runsFrom(2), words.runsFrom(), words.stepOf('points', false), words.stepOf('runs', true), loose(words.numberOf('runs', 3))], ['Augen des Spielers', 'Augen der Spieler', 'Laufende ab 2', 'Laufende', 'Weniger Augen', 'Mehr Laufende', '3 Laufende']);
  assert.deepEqual([{ told: { ...UNTOLD, declarer: 0 }, paid: [-1080, 360, 360, 360] }, { told: null, paid: [1, 1, 1, -3] }, null].map(words.lastWritten), ['Ich −1.080', '', '']);
  // "Sie" is a game here, and stands alone.
  for (const said of [...REAL, words.PRICE, words.REAL_TABLE, ...words.SEATS, ...Object.values(words.ASKED), words.WRITE, words.CLEAR, words.BEFORE, words.CLOSE]) assert.doesNotMatch(said, /\b(Sie|Ihnen|Ihre?n?)\b/, said);
  // On the smallest phone the line has room for one row of so many letters.
  for (const said of REAL) assert.ok(said.length <= 32, said);
});

test('at the real table one thing is asked in a few words, and what cannot have been is refused with its reason', () => {
  const { ASKED_THERE: asked } = words;
  assert.deepEqual([asked.dealer, asked.hand(3), asked.plays, asked.game(1), asked.game(0), asked.card(2), ...Object.values(asked.who), asked.instead(card('H9'), false), asked.instead(card('H9'), true)], ['Wer gibt?', 'Deine Karten, noch 3', 'Wer spielt?', 'Was spielt Links?', 'Was spielst du?', 'Drüben: was liegt?',
    'Wer hat einen Sie?', 'Wer spielt höher?', 'Wer sagt Kontra?', 'Wer sagt Re?', 'Wer sagt Tout?', 'Was lag statt Herz-Neun?', 'Was hast du statt Herz-Neun?']);
  assert.deepEqual(codes('Aside').map(aside => words.ASIDES[aside]), ['Sie', 'Höheres Spiel', 'Kontra', 'Re', 'Tout']);
  assert.deepEqual(Object.fromEntries(REFUSALS.map(reason => [reason, refused(reason)])), {
    trump: 'Links muss Trumpf zugeben', suit: 'Links muss Gras zugeben', sought: 'Die Gras-Sau ist gesucht!', stays: 'Die Sau darf noch nicht weg', only: 'Von Gras nur die Sau', own: 'Links hat die Gras-Sau gerufen', missing: 'Links fehlt Gras', less: 'Mindestens Rufspiel',
    turn: 'Dann wäre ein anderer dran', yours: 'Die hast du selbst', theirs: 'Die ist nicht in deinem Blatt', fallen: 'Die ist schon gefallen', shown: 'Links hatte kein Gras', kept: 'Links hat die Gras-Sau nicht', never: 'So kann es nicht gewesen sein',
  });
  // To you it says "du", and of a game that cannot be named what the other table says.
  assert.deepEqual(['trump', 'suit', 'shown', 'kept'].map(reason => refused(reason, { place: 0 })), ['Du musst Trumpf zugeben', 'Du musst Gras zugeben', 'Du hattest kein Gras', 'Du hast die Gras-Sau nicht']);
  assert.deepEqual(['own', 'missing', 'less'].flatMap(reason => [0, 1].map(place => refused(reason, { place, view: NAMING }))), ['Die hast du selbst', 'Links hat sie selbst', 'Dir fehlt Gras', 'Links fehlt Gras', 'Mindestens Wenz', 'Mindestens Wenz']);
  assert.deepEqual([refused('shown', { place: 2, suit: null, trick: 3 }), refused('shown', { place: 3, suit: 0 })], ['3. Stich: Drüben hatte keinen Trumpf', 'Rechts hatte keine Eichel']);
  assert.deepEqual([[1, GAMES[1]], [0, GAMES[5]], [2, GAMES[12]], [3, GAMES.at(-1)]].map(([place, game]) => words.playsThere(place, game)), ['Links: Gras-Sau', 'Du: Gras-Solo', 'Drüben: Schellen-Solo-Tout', 'Rechts hat einen Sie']);
  assert.deepEqual([words.WHOLE, words.LOADS_ONCE(55157472), words.LEAVE, words.NOBODY, words.CHANGE, words.WRONG, words.YOUR_HAND, words.AND_ON, words.NOT_WRITTEN, words.LEFT_OUT, words.EARLY, words.NOT_PLAYED_OUT], ['Ganzes Spiel', 'lädt einmal 55 MB', 'Zurück zu Resi, Sepp und Toni', 'Keiner', 'Karte ändern', 'Welche stimmt nicht?', 'Dein Blatt', 'und nächstes Spiel',
    'ohne Aufschreiben', 'dieses weglassen', 'Schon aus', 'Rest nicht ausgespielt']);
  // The line is one row, and its letters get smaller for a long one (RealScreen.svelte), but not too small to be read. Nobody there is called "Sie", but the game is.
  for (const said of THERE) { assert.ok(said.length <= 46, said); assert.doesNotMatch(said.replaceAll('einen Sie', ''), /\b(Sie|Ihnen|Ihre?n?)\b/, said); }
});

test('whoever has other names is called by them wherever he is named', () => {
  const four = words.NAMES_THERE, loud = said => { assert.doesNotMatch(said, /Resi|Sepp|Toni/, said); return said; };
  assert.deepEqual([words.names([0, 1, 2], four), words.dealing(3, 2, four), words.wants(1, 4, four), words.plays(3, GAMES[1], four), words.takes(1, four), words.SIE(2, four)].map(loud),
    ['Du, Links und Drüben', 'Spiel 3 · Drüben gibt', 'Links spielt, mindestens Wenz', 'Rechts spielt mit der Gras-Sau', 'Stich für Links', 'Drüben hat einen Sie!']);
  for (const about of codes('About')) for (const what of codes('Does')) for (const who of [[], [1], [2, 3]]) words.cardDoes(facts(about, { who, over: 7, does: [does(what, { suit: 1, points: 10 })] }), 14, 2, four).forEach(loud);
  for (const rule of codes('Rule')) for (const who of PLACES) loud(words.because({ rule, who, card: 14, count: 3, class: 4 }, four));
  for (const only of CASES) [words.onlyIf(only, four), words.onlyIfSpoken(only, four)].forEach(loud);
});

test('what is needed to win is that of the game, and the prices are those of the rules', () => {
  const needs = GAMES.map(game => [game.tout, words.needs(game)]);
  for (const [tout, said] of needs) assert.equal(said, tout ? 'Wer spielt, braucht alle Stiche, den anderen reicht einer.' : 'Wer spielt, braucht 61, die anderen 60. Schneider ab 91 und 90.');
  assert.equal(words.COUNTS.replaceAll('\u00a0', ' '), 'Sau 11, Zehn 10, König 4, Ober 3, Unter 2.');
  const { means } = words.MARKS.find(({ mark }) => mark === 'prices');
  assert.ok(means.startsWith(`Rufspiel ${RULES.ruf}, Wenz und Solo ${RULES.solo}. Schneider ${RULES.extra}, Schwarz noch einmal ${RULES.extra}, Laufende je ${RULES.extra}, `), means);
  // What the page does not have yet is explained nowhere.
  assert.deepEqual(words.MARKS.map(({ mark }) => mark), ['trump', 'takes', 'lifted', 'veiled', 'led', 'next', 'won', 'time', 'help', 'trumps', 'suits', 'lacks', 'free', 'ki', 'tip', 'clear', 'share', 'less', 'sure', 'prices', 'keys']);
});

test('what one can keep count of is told in few and plain words, and a guess is called one', () => {
  const [[ours, theirs], [yours, them], [three, alone]] = SIDES;
  assert.deepEqual([ours, theirs, yours, them, three, alone].map(one => words.sideHas(one)), ['Ihr 17, fehlen 43', 'sie 21, fehlen 40', 'Du 63 ✓', 'sie 21, fehlen 9', 'Ihr 34', 'Sepp 61 ✓']);
  assert.deepEqual([words.bothHave(SIDES[0]), words.bothHave(SIDES[1]), words.eachHas([11, 28, 14, 0], [2, 3]), words.sauOf(1)], ['Ihr 17 : 21', 'Du 63 : 21', 'Sepp 14, Toni 0', 'Gras-Sau:']);
  assert.deepEqual([[1], [1, 3], [1, 2, 3]].map(places => words.sauWith(places)), ['hat Resi', 'Resi oder Toni', 'noch offen']);
  assert.deepEqual([{ what: 'free', places: [3], suit: null }, { what: 'free', places: [1, 2], suit: 1 }, { what: 'gone', suit: 0 }, { what: 'gone', suit: null }, { what: 'sau', place: 3, suit: 1 }].map(news => words.newsOut(news)),
    ['Toni hat keinen Trumpf mehr', 'Resi und Sepp haben kein Gras mehr', 'Keine Eichel mehr draußen', 'Kein Trumpf mehr draußen', 'Toni hat die Gras-Sau']);
  assert.equal(loose(words.augenSpoken({ taken: [17, 0, 21, 0], sides: SIDES[0] })), 'Ihr 17 Augen, es fehlen 43, sie 21 Augen, es fehlen 40.');
  assert.deepEqual([[null, [28, 3]], [null, [28]], [1, [13, 8]], [0, []]].map(one => loose(words.outSpoken(...one))), ['2 Trümpfe: Schellen-Ober, Eichel-Unter.', '1 Trumpf: Schellen-Ober.', 'Gras 2: Gras-König, Gras-Sieben.', 'Eichel 0.']);
  const line = (about, more = {}) => words.liftedDoes(30, facts(about, more));
  assert.deepEqual([line('safe'), line('takes'), line('higher', { count: 1 }), line('higher', { count: 3 }), line('ruffed', { who: [2] }), line('under', { over: 31 }), line('open', { who: [1] }), line('open', { who: [1, 2] }), line('ours'), line('robs'), line('robs', { who: [1] }), line('robs', { who: [1, 3] }), line('misses'), line('comes', { does: [does('seeks', { suit: 3 })] }), line('comes'), line('comes', { over: 31 }), line('comes', { over: 15 }), line('top', { who: [2] }), line('top', { who: [1, 2] }), line(null)],
    ['Stich sicher', 'Stich sicher', '1 höherer draußen', '3 höhere draußen', 'Sepp kann stechen', 'Sau noch draußen', 'Resi kann drüber', 'noch nicht sicher', 'gehört euch', 'schon euer Stich', 'Resi kann drüber', 'noch nicht sicher', 'sticht nicht', 'sucht die Sau', 'die Sau muss kommen', 'die Sau muss kommen', 'die Gras-Sau kommt', 'Sepp kann stechen', 'noch nicht sicher'].map(what => `Schellen-Zehn: ${what}`).concat(words.again(30)));
  // Nothing is quite certain that the KI says, and what cannot be is no share at all.
  assert.deepEqual([0, .001, .5, .999].map(words.guessed), ['–', '1 %', '50 %', '99 %']);
  // Those who play against you are "sie", and nobody is called so who holds the phone.
  for (const said of COUNTED) assert.doesNotMatch(said, /\bSie\b|\bIhnen\b|sollte|musst/, said);
});

// ---- No German anywhere else. A string or a text of the page is German if it has an umlaut or one of the page's own words that begins with a capital, or
// if it is as a whole something the page says and no code. A component writes no letters of its own at all.
const ENGLISH_TOO = ['Browser', 'Version', 'Die', 'Was', 'Schafkopf', 'Enter'];
const page = new Set([...SAID, ...constants]);
const CAPITALS = new Set([...page].flatMap(said => said.match(/\p{Lu}\p{L}+/gu) ?? []).filter(word => !ENGLISH_TOO.includes(word)));
const CODES = new Set([...types.matchAll(/'(\w+)'/g)].map(([, code]) => code));
const isGerman = text => /[äöüÄÖÜß]/.test(text) || (text.match(/\p{Lu}\p{L}+/gu) ?? []).some(word => CAPITALS.has(word)) || (page.has(text.trim()) && !CODES.has(text.trim()) && /\p{L}/u.test(text));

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
