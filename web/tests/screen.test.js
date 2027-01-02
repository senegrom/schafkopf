import assert from 'node:assert/strict';
import test from 'node:test';
import { gameOf, moreOf, moveOf, OFFERS, pick, show } from '../src/lib/screen.js';
import { card, cards } from './fixtures/cards.js';

// Every state of a deal, in the order in which they come, with the words the player reads. One deal runs through most of them: the twelfth, you give, Resi plays with
// the Gras-Sau, which Sepp has, and you say Kontra. Places are you, Resi, Sepp, Toni.
const RUF = cards('EO GO HO SO EU GU HU SU HA H10 HK H9 H8 H7');
const MINE = cards('EO HO GU SU H10 H8 G10 S9');
const GRAS = { kind: 'ruf', suit: 1, tout: false }, HERZ = { kind: 'solo', suit: 2, tout: false };
const [PASS, PLAY, KONTRA] = [32, 33, 57];

const saidOf = text => text.split(', ').filter(Boolean).map(entry => {
  const [who, word, level] = entry.split(' ');
  return { place: ['du', 'resi', 'sepp', 'toni'].indexOf(who), word, class: Number(level ?? 0), game: word === 'game' ? GRAS : null };
});
const BIDDING = 'resi spiele 1, sepp weiter, toni weiter, du weiter', NAMED = `${BIDDING}, resi game 1`;
const trick = (names, led, best) => ({ cards: cards(names), led, best });

function stateOf(stage, { said = '', choices = [], window = null, bill = null, anew = false, deal = 12, ...view } = {}) {
  return { stage, choices, window, bill, anew, deal, totals: [-80, 120, -220, 180],
    view: { phase: 'say', repeats: false, dealer: 0, turn: null, hand: MINE, gap: 6, hidden: 0, trumps: [], said: saidOf(said), holder: null, promised: 0, yes: null, game: null, declarer: null, partner: null,
      stake: 1, trick: null, last: null, won: [0, 0, 0, 0], sie: null, ...view } };
}
const named = more => ({ phase: 'play', said: NAMED, holder: 1, promised: 1, game: GRAS, declarer: 1, trumps: RUF, ...more });
const heldOf = more => ({ lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, ...more });
const look = (state, held) => show(state, heldOf(held));

/** What each of the four shows of this kind: you, Resi, Sepp, Toni. */
const each = (picture, what) => picture.seats.map(seat => seat[what]);
const buttons = ({ left, right, wide }) => [left && left.words, right && right.words, wide];
const across = ({ large, largeCard, largeSign }) => [large, largeCard, largeSign];
const NOTHING = ['', null, null];

test('1, dealt: whose deal it is, whose turn, and the totals', () => {
  const picture = look(stateOf('dealt', { turn: 1 }));
  assert.deepEqual([picture.bar, picture.stake, picture.line, across(picture), picture.outline, picture.dot], ['Spiel 12 · Du gibst', '', '', NOTHING, false, false]);
  assert.deepEqual(each(picture, 'name'), ['Du', 'Resi', 'Sepp', 'Toni']);
  assert.deepEqual(each(picture, 'total'), ['−80', '+120', '−220', '+180']);
  assert.deepEqual(each(picture, 'tag'), ['gibst', '', '', '']);
  assert.deepEqual(each(picture, 'next'), [false, true, false, false]);
  assert.deepEqual([each(picture, 'words'), each(picture, 'card'), buttons(picture)], [['', '', '', ''], [null, null, null, null], [null, null, false]]);
  assert.equal(look(stateOf('dealt', { dealer: 3, turn: 0, deal: 1128 })).bar, 'Spiel 1.128 · Toni gibt');
});

test('2, others speak: their words stay, and the bar says who plays and from a Wenz on what he promised', () => {
  const first = look(stateOf('say', { said: 'resi weiter', turn: 2 }));
  assert.deepEqual([first.bar, each(first, 'words'), each(first, 'next')], ['Spiel 12 · Du gibst', ['', 'Weiter', '', ''], [false, false, true, false]]);
  const second = look(stateOf('say', { said: 'resi spiele 1', holder: 1, promised: 1, turn: 2 }));
  assert.deepEqual([second.bar, each(second, 'words'), buttons(second), second.line], ['Resi spielt', ['', 'Ich spiele', '', ''], [null, null, false], '']);
  const duel = look(stateOf('say', { said: 'resi spiele 1, sepp auch 4, resi selbst 4, sepp haette 5', holder: 1, promised: 4, turn: 1 }));
  assert.deepEqual([duel.bar, each(duel, 'words')], ['Resi spielt, mindestens Wenz', ['', 'Ich spiele selbst', 'Ich hätte ein Solo', '']]);
  assert.equal(look(stateOf('say', { holder: 0, promised: 9 })).bar, 'Du spielst, mindestens Solo-Tout');
});

test('3, you speak: the harmless button left, and on the other one what it binds you to', () => {
  const ask = (yes, more) => look(stateOf('say', { said: 'resi spiele 1, sepp weiter, toni weiter', holder: 1, promised: 1, turn: 0, choices: [PASS, PLAY], yes, ...more }));
  const picture = ask({ word: 'auch', class: 4, least: 4 });
  assert.deepEqual([picture.line, buttons(picture), each(picture, 'words')], ['Spielst du?', ['Weiter', 'Ich spiele auch', true], ['', 'Ich spiele', 'Weiter', 'Weiter']]);
  assert.deepEqual([picture.left, picture.right], [{ id: 'pass', words: 'Weiter', small: '', faint: false }, { id: 'yes', words: 'Ich spiele auch', small: 'mindestens Wenz', faint: false }]);
  const say = (word, level, least) => { const { right } = ask({ word, class: level, least }); return [right.words, right.small]; };
  assert.deepEqual(say('spiele', 1, 1), ['Ich spiele', '']);
  assert.deepEqual(say('spiele', 1, 4), ['Ich spiele', 'Rufspiel geht nicht'], 'a hand that can call no Sau, and nobody plays yet');
  assert.deepEqual(say('selbst', 5, 5), ['Ich spiele selbst', 'mindestens Solo']);
  assert.deepEqual(say('haette', 5, 5), ['Ich hätte ein Solo', ''], 'the words say it already');
  assert.deepEqual(say('haette', 5, 8), ['Ich hätte ein Solo', 'mindestens Wenz-Tout']);
  // Asked a second time, you see what you said the first time where your card will lie.
  const second = ask({ word: 'selbst', class: 4, least: 4 }, { said: 'du spiele 1, resi auch 4', holder: 0, promised: 1 });
  assert.deepEqual([second.line, each(second, 'words')], ['Hast du ein höheres Spiel?', ['Ich spiele', 'Ich spiele auch', '', '']]);
});

test('4, you name the game: the words go, and one button waits for your pick', () => {
  const RUFE = [35, 36], REST = [37, 43, 45, 46, 47, 53, 55, 56], state = more => stateOf('say', { phase: 'name', said: 'du spiele 1, resi weiter, sepp weiter, toni weiter', holder: 0, promised: 1, turn: 0, choices: [...RUFE, ...REST], ...more });
  const picture = look(state());
  assert.deepEqual([picture.bar, picture.line, each(picture, 'words'), buttons(picture)], ['Du spielst', 'Was spielst du?', ['', '', '', ''], [null, 'Ich spiele …', true]]);
  assert.deepEqual([picture.right.id, picture.right.faint], ['name', true]);
  const pick = (picked, tout, more) => { const all = state(more), held = heldOf({ picked, tout }), { right } = show(all, held); return [right.words, right.faint, moveOf('name', all, held)]; };
  assert.deepEqual(pick(1, false), ['Mit der Gras-Sau', false, 35]);
  assert.deepEqual(pick(1, true), ['Mit der Gras-Sau', false, 35], 'no Tout with a Rufspiel');
  assert.deepEqual(pick(3, false), ['Wenz', false, 37]);
  assert.deepEqual(pick(3, true), ['Wenz-Tout', false, 47]);
  assert.deepEqual(pick(11, false), ['Herz-Solo', false, 45]);
  assert.deepEqual(pick(12, true), ['Schellen-Solo-Tout', false, 56]);
  assert.deepEqual(pick(3, false, { promised: 8, choices: [47, 53, 55, 56] }), ['Wenz-Tout', false, 47], 'a promised Tout is one without being switched on');
  assert.deepEqual(pick(10, false), ['Ich spiele …', true, null], 'a game that is closed cannot be named');
  // The first game has the number 0, and not having picked is no game at all.
  assert.deepEqual([pick(0, false, { choices: [34, ...REST] }), pick(null, false, { choices: [34, ...REST] })], [['Mit der Eichel-Sau', false, 34], ['Ich spiele …', true, null]]);
  // While somebody else names his, the words of all stay.
  const others = look(stateOf('say', { phase: 'name', said: BIDDING, holder: 1, promised: 1, turn: 1 }));
  assert.deepEqual([others.line, each(others, 'words'), each(others, 'next'), buttons(others)], ['', ['Weiter', 'Ich spiele', 'Weiter', 'Weiter'], [false, true, false, false], [null, null, false]]);
});

test('4, a Tout that you switch on goes along to another game, and one that came by itself goes with its own', () => {
  const free = [35, 37, 47, 43, 53, 45, 55], promisedSolo = [47, 43, 53, 45, 55], promisedTout = [47, 53, 55];
  /** Whether it is a Tout after these games were picked, or the Tout pressed, one after another. */
  const isTout = (choices, ...presses) => presses.reduce((held, what) => heldOf(what === 'tout' ? { ...held, tout: !held.tout } : pick(what, stateOf('say', { choices }), held)), heldOf()).tout;
  assert.deepEqual([isTout(free, 3), isTout(free, 3, 9), isTout(free, 3, 'tout', 9), isTout(free, 9, 'tout', 1), isTout(free, 9, 'tout', 1, 9)], [false, false, true, false, false]);
  // Whoever promised a Solo can play a Wenz only as a Tout, and his Solo with or without.
  assert.deepEqual([isTout(promisedSolo, 3), isTout(promisedSolo, 3, 9), isTout(promisedSolo, 9, 3, 11), isTout(promisedSolo, 9, 'tout', 11)], [true, false, false, true]);
  assert.deepEqual([isTout(promisedTout, 3), isTout(promisedTout, 3, 9), isTout(promisedTout, 9, 11)], [true, true, true]);
  assert.equal(pick(11, stateOf('say', { choices: free }), heldOf()).picked, 11);
});

test('4, a game that is closed says why', () => {
  const why = (reason, suit = null, promised = 1) => look(stateOf('say', { phase: 'name', holder: 0, promised, turn: 0, choices: [37] }), { why: { reason, suit } }).line;
  assert.deepEqual([why('own', 1), why('missing', 1), why('less', null, 4), why('less', null, 8), why('tout')],
    ['Die hast du selbst', 'Dir fehlt Gras', 'Mindestens Wenz', 'Mindestens Wenz-Tout', 'Tout nur bei Wenz und Solo']);
});

test('5, the game is named: large, with the Sau that is called or the sign of the Solo, and who plays', () => {
  const picture = look(stateOf('named', named({ turn: 1, phase: 'kontra', choices: [PASS, KONTRA], window: 2100 })));
  assert.deepEqual([picture.bar, across(picture), picture.line], ['Resi spielt mit der Gras-Sau', ['Mit der Gras-Sau', card('GA'), null], 'Kontra?']);
  assert.deepEqual([each(picture, 'tag'), each(picture, 'words'), each(picture, 'next')], [['', 'spielt', '', ''], ['', 'Mit der Gras-Sau', '', ''], [false, true, false, false]]);
  assert.deepEqual([buttons(picture), picture.left.id, picture.right.id], [['Nein', 'Kontra', true], 'no', 'kontra']);
  const others = look(stateOf('named', named({ turn: 1 })));
  assert.deepEqual([buttons(others), others.line], [[null, null, false], ''], 'who may not say it is not asked');
  const large = (game, more) => { const picture = look(stateOf('named', named({ game, turn: 1, ...more }))); return [picture.bar, ...across(picture)]; };
  assert.deepEqual(large(HERZ), ['Resi spielt ein Herz-Solo', 'Herz-Solo', null, 2]);
  assert.deepEqual(large({ ...HERZ, tout: true }), ['Resi spielt ein Herz-Solo-Tout', 'Herz-Solo-Tout', null, 2]);
  assert.deepEqual(large({ kind: 'wenz', suit: null, tout: false }, { declarer: 0 }), ['Du spielst einen Wenz', 'Wenz', null, null]);
  assert.deepEqual(large({ kind: 'wenz', suit: null, tout: true }, { declarer: 2 }), ['Sepp spielt einen Wenz-Tout', 'Wenz-Tout', null, null]);
  assert.deepEqual(large({ kind: 'ruf', suit: 3, tout: false }, { declarer: 3 }), ['Toni spielt mit der Schellen-Sau', 'Mit der Schellen-Sau', card('SA'), null]);
  assert.deepEqual(large({ kind: 'ruf', suit: 0, tout: false }), ['Resi spielt mit der Eichel-Sau', 'Mit der Eichel-Sau', card('EA'), null]);
  assert.deepEqual(large({ kind: 'solo', suit: 0, tout: false }), ['Resi spielt ein Eichel-Solo', 'Eichel-Solo', null, 0]);
  // Yours is on the table already, where your own words would stand.
  assert.deepEqual(each(look(stateOf('named', named({ said: 'du spiele 1, resi weiter, sepp weiter, toni weiter, du game 1', declarer: 0, turn: 1 }))), 'words'), ['', '', '', '']);
});

test('5, before the lead somebody says Kontra or Re, and you may be asked for Re and for Tout', () => {
  const kontra = look(stateOf('named', named({ said: `${NAMED}, toni kontra`, phase: 're', stake: 2, turn: 0, choices: [PASS, KONTRA, ...MINE], partner: 0 })));
  assert.deepEqual([kontra.stake, each(kontra, 'words'), each(kontra, 'tag'), buttons(kontra), kontra.right.id], ['×2', ['', 'Mit der Gras-Sau', '', 'Kontra'], ['gerufen', 'spielt', '', 'Kontra'], ['Nein', 'Re', true], 're']);
  assert.deepEqual([kontra.outline, kontra.line], [false, 'Re?'], 'the called Sau still lies at your place');
  const once = repeats => look(stateOf('play', named({ said: `${NAMED}, toni kontra`, phase: 're', repeats, stake: 2, turn: 2, trick: trick('- GO - -', 1, 1), choices: [PASS, KONTRA], partner: 0 }))).line;
  assert.deepEqual([once(false), once(true)], ['Re?', 'Doch Re?'], 'after a Kontra on the first card, and after one before it, to which you have said no');
  const re = look(stateOf('named', named({ said: `${NAMED}, toni kontra, resi re`, stake: 4, turn: 1 })));
  assert.deepEqual([re.stake, each(re, 'words'), each(re, 'tag')], ['×4', ['', 'Re', '', 'Kontra'], ['', 'Re', '', 'Kontra']]);
  const state = stateOf('named', named({ said: `${NAMED}, toni kontra`, game: HERZ, declarer: 0, phase: 'tout', stake: 2, turn: 0, choices: [PASS, 55] })), tout = look(state);
  assert.deepEqual([tout.line, buttons(tout), moveOf('tout', state, heldOf()), moveOf('no', state, heldOf())], ['Doch Tout?', ['Nein', 'Tout', true], 55, PASS]);
});

test('6, another plays: the card that led, the one that takes the trick so far, and who comes next', () => {
  const lead = look(stateOf('play', named({ phase: 'kontra', repeats: true, turn: 2, trick: trick('- GO - -', 1, 1), choices: [PASS, KONTRA], window: 1200 })));
  assert.deepEqual([each(lead, 'card'), each(lead, 'led'), each(lead, 'takes'), each(lead, 'next')], [[null, card('GO'), null, null], [false, true, false, false], [false, true, false, false], [false, false, true, false]]);
  assert.deepEqual([buttons(lead), across(lead), lead.outline, each(lead, 'words'), lead.line], [['Nein', 'Kontra', true], NOTHING, false, ['', '', '', ''], 'Doch Kontra?'], 'asked for the second time');
  const later = look(stateOf('play', named({ turn: 3, trick: trick('- - HK -', 2, 2), won: [1, 0, 1, 0], last: trick('G10 G8 GA G9', 0, 2), partner: 2 })));
  assert.deepEqual([buttons(later), later.left.id, each(later, 'tag'), each(later, 'won')], [['Letzter Stich', null, false], 'last', ['', 'spielt', 'spielt mit', ''], [1, 0, 1, 0]]);
  assert.deepEqual(buttons(look(stateOf('play', named({ turn: 3, trick: trick('- GO H7 -', 1, 1) })))), [null, null, false], 'there is no last trick during the first');
  assert.deepEqual(buttons(look(stateOf('play', named({ turn: 1, won: [0, 1, 0, 0] })))), ['Letzter Stich', null, false], 'from the second on there is');
  // The Eichel-Sieben has the number 0.
  const seven = look(stateOf('play', named({ turn: 2, trick: trick('- E7 - -', 1, 1) })));
  assert.deepEqual([each(seven, 'card'), each(seven, 'led'), each(seven, 'takes')], [[null, 0, null, null], [false, true, false, false], [false, true, false, false]]);
});

test('6, a Kontra on the first card stands at its seat until the next card, and the tag stays', () => {
  const words = stage => { const picture = look(stateOf(stage, named({ said: `${NAMED}, sepp kontra`, stake: 2, turn: 2, trick: trick('- GO - -', 1, 1) }))); return [each(picture, 'words'), each(picture, 'tag'), picture.large, each(picture, 'card')[1]]; };
  assert.deepEqual(words('named'), [['', '', 'Kontra', ''], ['', 'spielt', 'Kontra', ''], '', card('GO')]);
  assert.deepEqual(words('play'), [['', '', '', ''], ['', 'spielt', 'Kontra', ''], '', card('GO')]);
  const yours = look(stateOf('named', named({ said: `${NAMED}, du kontra`, stake: 2, turn: 2, trick: trick('- GO - -', 1, 1) })));
  assert.deepEqual([each(yours, 'words'), each(yours, 'tag')], [['Kontra', '', '', ''], ['Kontra', 'spielt', '', '']]);
});

test('7, you play: an outline at your place, and the line says what to do or why not', () => {
  const open = cards('HO GU SU H10 H8'), turn = more => stateOf('play', named({ said: `${NAMED}, du kontra`, stake: 2, partner: 2, turn: 0, trick: trick('- - HK S10', 2, 2), won: [1, 0, 1, 0], choices: open, ...more }));
  const picture = look(turn());
  assert.deepEqual([picture.line, picture.outline, picture.stake, each(picture, 'tag'), buttons(picture)], ['Du bist dran', true, '×2', ['Kontra', 'spielt', 'spielt mit', ''], ['Letzter Stich', null, false]]);
  assert.equal(look(turn(), { lifted: card('HO') }).line, 'Nochmal tippen: Herz-Ober');
  assert.equal(look(turn(), { lifted: card('S9') }).line, 'Du bist dran', 'a card lifted before the turn that may not go now');
  assert.equal(look(turn({ choices: cards('E7 E9') }), { lifted: card('E7') }).line, 'Nochmal tippen: Eichel-Sieben');
  assert.equal(look(turn({ trick: null })).line, 'Du kommst raus');
  const why = (reason, suit) => look(turn(), { lifted: card('HO'), why: { reason, suit } }).line;
  assert.deepEqual([why('trump', null), why('suit', 1), why('sought', 1), why('stays', 3), why('only', 0)],
    ['Trumpf zugeben!', 'Gras zugeben!', 'Die Gras-Sau ist gesucht!', 'Die Sau darf noch nicht weg', 'Von Eichel nur die Sau']);
  // With the first card you may still say Kontra, without a limit, or play.
  const asked = look(turn({ phase: 'kontra', repeats: true, said: NAMED, stake: 1, won: [0, 0, 0, 0], trick: trick('- - - GO', 3, 3), choices: [PASS, KONTRA, ...open] }));
  assert.deepEqual([asked.line, asked.outline, buttons(asked)], ['Doch Kontra?', true, ['Nein', 'Kontra', true]]);
  // The eighth card goes by itself, so nothing asks for it.
  const eighth = look(turn({ choices: [], hand: [card('S9')], won: [3, 2, 1, 1] }));
  assert.deepEqual([eighth.line, eighth.outline, eighth.seats[0].next], ['', false, true]);
});

test('7, where there is no tip the line says for a moment why, whatever else it would say', () => {
  const line = (missing, part = 0) => look(stateOf('play', named({ turn: 0, choices: cards('HO GU') })), { lifted: card('HO'), why: { missing, part } }).line;
  assert.deepEqual([line('loading', .41), line('failed'), line('off'), line('late', 1)], ['Lädt noch: 41\u00a0%', 'Kein Tipp: nicht geladen', 'Kein Tipp: nicht geladen', 'Kein Tipp: dauert zu lange']);
});

test('7, where one card may go the game has lifted it, and the line says so, or that the called Sau is sought', () => {
  const line = (names, more, held) => look(stateOf('play', named({ turn: 0, choices: cards(names), ...more })), { lifted: card(names.split(' ').at(-1)), ...held }).line;
  assert.equal(line('S9', { trick: trick('- - - SA', 3, 3) }), 'Du bist dran: nur Schellen-Neun');
  const gras = { partner: 0, trick: trick('- - G9 G7', 2, 2) };
  assert.equal(line('GA', gras), 'Die Gras-Sau ist gesucht!');
  assert.equal(line('GA', { ...gras, trick: null }), 'Du kommst raus: nur Gras-Sau', 'you lead, and may not lead another Gras');
  assert.equal(line('GA', { ...gras, trick: trick('- - - GO', 3, 3) }), 'Du bist dran: nur Gras-Sau', 'a Gras-Ober is a trump, and seeks nobody');
  assert.equal(line('G10', { trick: gras.trick }), 'Du bist dran: nur Gras-Zehn');
  assert.equal(line('GA', { ...gras, choices: [PASS, KONTRA, card('GA')], phase: 'kontra', repeats: true }), 'Doch Kontra?', 'the question comes first');
  assert.equal(line('GA G10', { trick: gras.trick }), 'Nochmal tippen: Gras-Zehn', 'a card that you have lifted yourself');
  const taken = look(stateOf('full', named({ turn: 0, last: trick('HO H9 HK S10', 2, 0), won: [2, 0, 1, 0], choices: cards('GA') })), { lifted: card('GA') });
  assert.equal(taken.line, 'Dein Stich', 'the trick is seen first');
});

test('7, the tags: one for each, the last that applies, and what only you know of yourself', () => {
  const tags = more => each(look(stateOf('play', named(more))), 'tag');
  assert.deepEqual(tags({ declarer: 0, partner: null }), ['spielst', '', '', ''], 'nobody else is told, not even that there is somebody');
  assert.deepEqual(tags({ partner: 0 }), ['gerufen', 'spielt', '', '']);
  assert.deepEqual(tags({ said: `${NAMED}, du kontra, sepp re`, partner: 2 }), ['Kontra', 'spielt', 'Re', '']);
  assert.deepEqual(tags({ said: `${NAMED}, toni kontra, du re`, partner: 0 }), ['Re', 'spielt', '', 'Kontra']);
  assert.deepEqual(tags({ game: null, declarer: null, said: BIDDING, dealer: 3 }), ['', '', '', 'gibt'], 'who deals is told until the game is named');
});

test('8, the trick is full: it lies there, and who takes it has it only afterwards', () => {
  const full = more => stateOf('full', named({ turn: 0, partner: 2, last: trick('HO H9 HK S10', 2, 0), won: [2, 0, 1, 0], choices: cards('GU SU H10 H8 S9'), ...more }));
  const picture = look(full());
  assert.deepEqual([picture.line, each(picture, 'card'), each(picture, 'led'), each(picture, 'takes')], ['Dein Stich', cards('HO H9 HK S10'), [false, false, true, false], [true, false, false, false]]);
  assert.deepEqual([each(picture, 'won'), each(picture, 'next'), picture.outline, buttons(picture)], [[1, 0, 1, 0], [false, false, false, false], false, ['Letzter Stich', null, false]]);
  assert.equal(look(full(), { lifted: card('GU') }).line, 'Nochmal tippen: Gras-Unter', 'you may lead at once');
  const theirs = look(full({ turn: 1, last: trick('S9 HU SK S8', 0, 1), won: [2, 1, 1, 0], choices: [] }), { lifted: card('GU') });
  assert.deepEqual([theirs.line, each(theirs, 'won')], ['Stich für Resi', [2, 0, 1, 0]]);
  assert.deepEqual(buttons(look(full({ won: [1, 0, 0, 0] }))), [null, null, false], 'the first trick is no last one yet');
  assert.deepEqual(buttons(look(full({ won: [1, 1, 0, 0] }))), ['Letzter Stich', null, false]);
  const over = look(full({ phase: 'over', turn: null, choices: [], won: [4, 3, 1, 0], hand: [] }));
  assert.deepEqual([each(over, 'won'), over.line], [[3, 3, 1, 0], 'Dein Stich']);
});

test('9, the last trick again: its cards in place of the others, and nobody plays on', () => {
  const state = stateOf('play', named({ turn: 0, trick: trick('- - HK S10', 2, 2), last: trick('S9 HU SK S8', 0, 1), won: [2, 1, 1, 0], choices: cards('GU SU H10 H8') }));
  const picture = look(state, { last: true, lifted: card('GU') });
  assert.deepEqual([each(picture, 'card'), each(picture, 'takes'), each(picture, 'led'), each(picture, 'next')], [cards('S9 HU SK S8'), [false, true, false, false], [true, false, false, false], [false, false, false, false]]);
  assert.deepEqual([picture.line, picture.outline, buttons(picture), picture.left.id, each(picture, 'won')], ['Stich für Resi', false, ['Zurück', null, false], 'back', [2, 1, 1, 0]]);
  assert.equal(moveOf('back', state, heldOf({ last: true })), null);
  const waiting = look(stateOf('full', named({ last: trick('S9 HU SK S8', 0, 1), won: [2, 1, 1, 0] })), { last: true });
  assert.deepEqual(each(waiting, 'won'), [2, 0, 1, 0], 'a trick not taken yet is still not taken');
});

test('10 and 11, the bill: the table is empty behind the sheet', () => {
  for (const sheet of ['bill', 'tricks', null]) {
    const picture = look(stateOf('bill', named({ phase: 'over', stake: 2, said: `${NAMED}, du kontra`, partner: 2, last: trick('GU E7 S7 GK', 0, 0), won: [4, 3, 1, 0], hand: [] })), { sheet });
    assert.deepEqual([picture.bar, picture.stake, picture.line, each(picture, 'card'), buttons(picture), across(picture)], ['Resi spielt mit der Gras-Sau', '×2', '', [null, null, null, null], [null, null, false], NOTHING]);
    assert.deepEqual([each(picture, 'won'), each(picture, 'total')], [[4, 3, 1, 0], ['−80', '+120', '−220', '+180']], 'the totals before this deal');
  }
});

test('12, all passed', () => {
  const picture = look(stateOf('thrown', { phase: 'over', deal: 13, dealer: 1, said: 'sepp weiter, toni weiter, du weiter, resi weiter' }));
  assert.deepEqual([picture.bar, across(picture), each(picture, 'words'), each(picture, 'tag')], ['Spiel 13 · Resi gibt', ['Zusammengeworfen', null, null], ['Weiter', 'Weiter', 'Weiter', 'Weiter'], ['', 'gibt', '', '']]);
  assert.deepEqual([picture.line, buttons(picture)], ['', [null, null, false]]);
  // It has no bill, so one looks back at it from the foot, but only where there was something to decide.
  const { right, left, wide } = look(stateOf('thrown', { phase: 'over' }), { decided: true });
  assert.deepEqual([left, right, wide], [null, { id: 'review', words: 'Rückblick', small: '', faint: false }, false]);
  assert.equal(look(stateOf('play', named({ turn: 1, won: [1, 0, 0, 0] })), { decided: true }).right, null);
});

test('13, a Sie: first the cards are dealt like any others', () => {
  const sie = { phase: 'over', dealer: 3, declarer: 1, game: { kind: 'sie', suit: null, tout: false }, sie: cards('EO GO HO SO EU GU HU SU') };
  const dealt = look(stateOf('dealt', sie));
  assert.deepEqual([dealt.bar, dealt.large], ['Spiel 12 · Toni gibt', '']);
  const picture = look(stateOf('sie', sie));
  assert.deepEqual([picture.bar, across(picture), each(picture, 'tag'), each(picture, 'words')], ['Resi hat einen Sie', ['Resi hat einen Sie!', null, null], ['', '', '', 'gibt'], ['', '', '', '']]);
  assert.equal(look(stateOf('sie', { ...sie, declarer: 0 })).large, 'Du hast einen Sie!');
  assert.deepEqual([look(stateOf('bill', sie)).bar, look(stateOf('bill', sie)).large], ['Resi hat einen Sie', '']);
});

test('cards dealt anew because the saved ones could not be read are told until you have spoken', () => {
  const line = (stage, more) => look(stateOf(stage, { anew: true, ...more })).line, words = 'Neu gegeben, der Stand bleibt';
  assert.deepEqual([line('dealt'), line('say', { turn: 1 }), line('say', { turn: 0, choices: [PASS, PLAY], yes: { word: 'spiele', class: 1, least: 1 } })], [words, words, words]);
  assert.equal(line('named', named({ turn: 1 })), '');
});

test('a new version that waits is a dot at the menu, and an open sheet changes nothing else', () => {
  const state = stateOf('play', named({ turn: 1, won: [1, 0, 0, 0] })), without = look(state);
  assert.deepEqual(look(state, { waits: true }), { ...without, dot: true });
  for (const sheet of ['said', 'settings']) assert.deepEqual(look(state, { sheet }), without);
});

test('the buttons make the engine\'s moves, and the games have the engine\'s numbers', () => {
  const state = stateOf('say', { choices: [PASS, PLAY] });
  assert.deepEqual(['pass', 'yes', 'no', 'kontra', 're', 'tout', 'name', 'last', 'back', ''].map(id => moveOf(id, state, heldOf())), [32, 33, 32, 57, 57, null, null, null, null, null]);
  const names = ['ruf 0', 'ruf 1', 'ruf 3', 'wenz null', 'solo 0', 'solo 1', 'solo 2', 'solo 3'];
  const numbers = [0, 1, 2, 3, 9, 10, 11, 12], text = ({ kind, suit }) => `${kind} ${suit}`;
  assert.deepEqual(numbers.map(n => text(gameOf(n))), names);
  assert.deepEqual(numbers.slice(3).map(n => gameOf(n + 10)).map(game => [text(game), game.tout]), names.slice(3).map(name => [name, true]));
  assert.ok(numbers.every(n => !gameOf(n).tout));
});

// Help. Every tip is for the position with the number 7.
const says = (...parts) => ({ move: parts[0][0], shares: parts.map(([move, part]) => ({ move, part })), by: 'ki', alone: parts[0][0] });
const tipOf = (advice, more) => ({ at: 7, state: advice ? 'there' : 'none', missing: null, advice, game: null, facts: null, hand: null, second: null, reason: null, weighing: false, costs: null, against: [], isWarned: false, ...more });
const at7 = (stage, more) => ({ ...stateOf(stage, more), at: 7 });
const helped = (state, tip, settings, held) => show(state, heldOf({ tip, ...held }), { tips: 'wunsch', shares: false, offered: 0, offeredIn: null, ...settings });
/** What the engine says of a card. */
const factsOf = (about, more) => ({ about, who: [], count: 0, over: null, ours: null, there: 14, does: [], ...more });
/** The paragraphs behind a tip, without the blanks that keep a number at its word. */
const behind = (state, tip) => moreOf(state, tip).says.map(words => words.replaceAll('\u00a0', ' '));
/** What is asked of you, one after another: whether you play, which game, Kontra before the lead and on the first card, where the next one is yours, Re, Tout, and a card. */
const ASKED = {
  say: at7('say', { said: 'resi spiele 1', holder: 1, promised: 1, turn: 0, choices: [PASS, PLAY], yes: { word: 'auch', class: 4, least: 4 } }),
  name: at7('say', { phase: 'name', holder: 0, promised: 1, turn: 0, choices: [35, 36, 37, 45, 46, 47, 55, 56] }),
  kontra: at7('named', named({ phase: 'kontra', turn: 1, choices: [PASS, KONTRA], window: 6000 })),
  card: at7('play', named({ phase: 'kontra', repeats: true, turn: 0, trick: trick('- - - GO', 3, 3), choices: [PASS, KONTRA, ...cards('EO HO GU')] })),
  re: at7('named', named({ phase: 're', turn: 1, stake: 2, partner: 0, choices: [PASS, KONTRA] })),
  tout: at7('named', named({ phase: 'tout', turn: 1, game: HERZ, declarer: 0, choices: [PASS, 55] })),
  play: at7('play', named({ turn: 0, trick: trick('- - HK S10', 2, 2), won: [1, 0, 1, 0], choices: cards('HO GU SU H10 H8') })),
};
const NOBODY_ASKS = [at7('dealt', { turn: 0 }), at7('say', { turn: 2 }), at7('thrown', { phase: 'over' }), at7('sie', { phase: 'over', declarer: 1, game: { kind: 'sie', suit: null, tout: false } }), at7('bill', named({ phase: 'over' }))];

test('help that is off is nowhere to be seen, but is offered at your question in the first deals', () => {
  const OFFER = { id: 'help', words: 'Hilfe?', small: '', faint: false, place: 'corner' };
  assert.equal(OFFERS, 3);
  const off = (offered, offeredIn = null) => ({ tips: 'aus', shares: false, offered, offeredIn });
  for (const offered of [0, 1, 2]) assert.deepEqual(show(ASKED.say, heldOf(), off(offered)).ask, OFFER);
  assert.deepEqual(show(ASKED.say, heldOf(), off(3, ASKED.say.deal)).ask, OFFER, 'the last deal in which it is offered is counted as soon as it is seen there');
  for (const settings of [undefined, off(3), off(3, ASKED.say.deal - 1), off(4)]) assert.equal(show(ASKED.say, heldOf(), settings).ask, null);
  const { ask, ...offering } = show(ASKED.say, heldOf(), off(0)), { ask: none, ...without } = look(ASKED.say);
  assert.deepEqual([offering, ask.id, none], [without, 'help', null], 'nothing else is another');
  // A tip that is left over from before is not shown, nor is help offered where nobody asks you whether you play.
  const tip = tipOf(says([card('HO'), 1])), { say, ...others } = ASKED;
  assert.ok(say);
  for (const state of [...Object.values(others), ...NOBODY_ASKS]) {
    const { help, ask, flags, tip: heard } = show(state, heldOf({ tip }), { tips: 'aus', shares: true, offered: 0, offeredIn: null });
    assert.deepEqual([help, ask, flags, heard], [false, null, {}, ''], `${state.stage}, ${state.view.phase}`);
  }
});

test('the button for a tip stands in the foot, or in the corner over a question there, and only once there is a game or a question', () => {
  const place = state => { const { help, ask } = helped(state, null); assert.equal(help, true); return ask && ask.place; };
  assert.deepEqual(Object.fromEntries(Object.entries(ASKED).map(([name, state]) => [name, place(state)])), { say: 'corner', name: 'left', kontra: 'corner', card: 'corner', re: 'corner', tout: 'corner', play: 'right' });
  assert.deepEqual(NOBODY_ASKS.map(place), [null, null, null, null, null]);
  assert.deepEqual([at7('named', named({ turn: 1 })), at7('play', named({ turn: 2 })), at7('full', named({ turn: 1, last: trick('HO H9 HK S10', 2, 0) }))].map(place), ['right', 'right', 'right']);
});

test('the button says how it stands with the tip, and is faint where a press would bring none', () => {
  const button = (tip, state = ASKED.play, held = {}) => { const { id, words, faint, small } = helped(state, tip, {}, held).ask; assert.equal(small, ''); return [id, words, faint]; };
  const none = missing => tipOf(null, { missing }), FAINT = ['tip', 'Tipp', true], OPEN = ['tip', 'Tipp', false], there = tipOf(says([card('HO'), 1]));
  assert.deepEqual([null, 'late', 'dropped'].map(missing => button(none(missing))), [OPEN, OPEN, OPEN]);
  for (const missing of ['loading', 'failed', 'off', 'single', 'turn', 'passed', 'broken']) assert.deepEqual(button(none(missing)), FAINT, missing);
  assert.deepEqual([button(tipOf(null, { state: 'asked' })), button(there)], [['tip', 'Tipp …', false], ['more', 'Genauer', false]]);
  // One that comes by itself is mostly there before anybody has read the button, so that does not change twice.
  const always = tip => { const { id, words, faint } = helped(ASKED.play, tip, { tips: 'immer' }).ask; return [id, words, faint]; };
  assert.deepEqual([none(null), tipOf(null, { state: 'asked' }), there, none('late'), none('passed'), none('loading')].map(always), [['more', 'Genauer', true], ['tip', 'Tipp …', false], ['more', 'Genauer', false], OPEN, FAINT, FAINT]);
  // Before anybody has looked it goes by whose turn it is; a tip for another position is none; and the last trick has none either.
  assert.deepEqual([button(null), button(null, at7('play', named({ turn: 2 }))), button({ ...there, at: 6 }), button(there, ASKED.play, { last: true })], [OPEN, FAINT, OPEN, FAINT]);
  assert.deepEqual([helped(ASKED.play, there, {}, { last: true }), helped(ASKED.play, { ...there, at: 6 })].map(({ flags }) => flags), [{}, {}]);
});

test('a flag is on the card of the tip, and with shares the others have theirs, but for those under one in a hundred', () => {
  const [HO, GU, SU, H10, H8] = cards('HO GU SU H10 H8'), tip = tipOf(says([GU, .569], [H10, .351], [SU, .0651], [H8, .01], [HO, .0099]));
  assert.deepEqual(helped(ASKED.play, tip).flags, { [GU]: { kind: 'tip', words: 'Tipp', spoken: 'Tipp' } });
  const share = (words, spoken) => ({ kind: 'share', words, spoken });
  assert.deepEqual(helped(ASKED.play, tip, { shares: true }).flags, { [GU]: { kind: 'tip', words: '57 %', spoken: 'Tipp, 57 Prozent' }, [H10]: share('35 %', '35 Prozent'), [SU]: share('7 %', '7 Prozent'), [H8]: share('1 %', '1 Prozent') });
  assert.deepEqual([helped(ASKED.play, tip).tip, helped(ASKED.play, tip, { shares: true }).tip, helped(ASKED.play, null).tip], ['Tipp: Gras-Unter.', 'Tipp: Gras-Unter, 57 Prozent.', '']);
  // Back from the last trick the tip is not told again.
  assert.equal(helped(ASKED.play, tip, {}, { last: true }).tip, 'Tipp: Gras-Unter.');
});

test('where something is said the flags are for the two buttons alone, and have the word beside the number', () => {
  const seen = (state, ...parts) => { const { flags, tip } = helped(state, tipOf(says(...parts)), { shares: true }); return [Object.fromEntries(Object.entries(flags).map(([move, { kind, words }]) => [move, `${kind} ${words}`])), tip]; };
  assert.deepEqual(seen(ASKED.say, [PLAY, .9997], [PASS, .0003]), [{ [PLAY]: 'tip Tipp 99 %' }, 'Tipp: Ich spiele auch, 99 Prozent.']);
  assert.deepEqual(seen(ASKED.say, [PASS, .6], [PLAY, .4]), [{ [PASS]: 'tip Tipp 60 %', [PLAY]: 'share 40 %' }, 'Tipp: Weiter, 60 Prozent.']);
  assert.deepEqual(seen(ASKED.kontra, [PASS, .6], [KONTRA, .4])[1], 'Tipp: Nein, 60 Prozent.');
  assert.deepEqual(seen(ASKED.card, [KONTRA, .88], [PASS, .12]), [{ [KONTRA]: 'tip Tipp 88 %', [PASS]: 'share 12 %' }, 'Tipp: Kontra, 88 Prozent.'], 'also where a card could be played');
  assert.deepEqual(seen(ASKED.re, [KONTRA, .7], [PASS, .3])[1], 'Tipp: Re, 70 Prozent.');
  assert.deepEqual(seen(ASKED.tout, [55, .7], [PASS, .3]), [{ 55: 'tip Tipp 70 %', [PASS]: 'share 30 %' }, 'Tipp: Tout, 70 Prozent.']);
});

test('a game and its Tout have one button together, and the Tout a flag of its own if the KI is for that', () => {
  const seen = (parts, settings, held) => { const { flags, tip } = helped(ASKED.name, tipOf(says(...parts)), { shares: true, ...settings }, held); return [Object.fromEntries(Object.entries(flags).map(([move, { kind, words }]) => [move, `${kind} ${words}`])), tip]; };
  const tout = [[55, .58], [45, .31], [37, .06], [47, .02], [46, .02], [35, .01]], plain = [[45, .5], [55, .3], [36, .2]];
  assert.deepEqual(seen(tout), [{ 45: 'tip Tipp 89 %', 55: 'tip Tipp', 37: 'share 8 %', 46: 'share 2 %', 35: 'share 1 %' }, 'Tipp: Herz-Solo-Tout.'], 'the number of both is none of the Tout');
  assert.deepEqual(seen(plain), [{ 45: 'tip Tipp 80 %', 36: 'share 20 %' }, 'Tipp: Herz-Solo, 80 Prozent.']);
  assert.deepEqual(seen(tout, { shares: false }), [{ 45: 'tip Tipp', 55: 'tip Tipp' }, 'Tipp: Herz-Solo-Tout.']);
  // On the switch it would be taken for the game that is picked.
  assert.deepEqual([null, 11, 3].map(picked => 55 in seen(tout, {}, { picked })[0]), [true, true, false]);
});

test('where a card was counted out there are no shares at all, or the tip would have less than the card that it brings more than, and the sheet says so', () => {
  const [GU, SU, H10] = cards('GU SU H10'), tip = tipOf({ ...says([GU, .99], [H10, .006], [SU, .004]), move: SU, by: 'counted' }, { facts: factsOf('misses') }), { flags, tip: heard } = helped(ASKED.play, tip, { shares: true });
  assert.deepEqual([flags, heard, moreOf(ASKED.play, tip).rows.every(({ part }) => part === null)], [{ [SU]: { kind: 'tip', words: 'Tipp', spoken: 'Tipp' } }, 'Tipp: Schellen-Unter.', true]);
  assert.deepEqual(behind(ASKED.play, tip), ['Sticht nicht.', 'Die KI allein hätte Gras-Unter gespielt. Durchgerechnet liegt Schellen-Unter vorn.']);
});

test('from the second trick on there is a row behind the tip for every open card, with what it brings less, and none of them moves as that comes', () => {
  const [HO, GU, SU, H10, H8] = cards('HO GU SU H10 H8'), advice = says([GU, .6], [H10, .3], [SU, .096], [H8, .004], [HO, 0]), costs = { [HO]: 12, [SU]: 0, [H10]: 7, [H8]: 0 };
  const sheet = (more, state = ASKED.play, its = advice) => { const { rows, costs } = moreOf(state, tipOf(its, { facts: factsOf('open'), ...more })); return [costs, rows.map(({ card, part, less, isTip }) => [card, part, less, isTip])]; };
  const shares = [[GU, .6], [H10, .3], [SU, .096], [H8, .004], [HO, 0]], rows = less => shares.map(([card, part]) => [card, part, less(card), card === GU]);
  assert.deepEqual(sheet({ weighing: true }), ['asked', rows(() => null)]);
  assert.deepEqual(sheet({ costs }), ['there', rows(card => costs[card] ?? null)], 'also those of which the KI hardly thinks');
  assert.deepEqual(sheet({}), ['lost', rows(() => null)], 'it was not asked for, or did not come');
  // Without shares the tip, and then the others as they lie in your hand: not by what they cost, or they would change their places.
  const counted = { ...advice, move: H10, by: 'counted' }, inHand = [HO, GU, SU, H8];
  for (const more of [{ weighing: true }, { costs: { [HO]: 12, [GU]: 3, [SU]: 0, [H8]: 0 } }]) assert.deepEqual(sheet(more, ASKED.play, counted)[1], [[H10, null, null, true], ...inHand.map(card => [card, null, more.costs?.[card] ?? null, false])]);
  // In the first trick nobody knows it, nor of a word, and there all is as it was.
  const first = at7('play', named({ turn: 0, trick: trick('- - HK S10', 2, 2), won: [0, 0, 0, 0], choices: cards('HO GU SU H10 H8') }));
  assert.deepEqual([sheet({ costs: null }, first), sheet({}, first, { ...counted })], [[null, rows(() => null).slice(0, 3)], [null, []]]);
  assert.deepEqual(sheet({ facts: null }, ASKED.kontra, says([KONTRA, .97], [PASS, .03])), [null, [[null, .97, null, true], [null, .03, null, false]]]);
});

test('whoever only wants to be warned sees and hears nothing of help until he lifts a card that costs something, and then what it costs, and "Tipp" from then on', () => {
  const [HO, GU, SU, H10, H8] = cards('HO GU SU H10 H8'), advice = says([GU, .6], [H10, .3], [SU, .1], [H8, 0], [HO, 0]), costs = { [HO]: 12, [SU]: 0, [H10]: 1207, [H8]: 0 }, WARNED = { tips: 'warnen', shares: true };
  const quiet = more => tipOf(advice, { state: 'quiet', facts: factsOf('open'), costs, ...more }), at = (tip, held, settings) => { const { line, warns, ask, flags, tip: heard, help, flagged } = helped(ASKED.play, tip, { ...WARNED, ...settings }, held); return { line: line.replaceAll('\u00a0', ' '), warns: warns.replaceAll('\u00a0', ' '), ask: ask && [ask.id, ask.words, ask.faint, ask.place], flags, heard, help, flagged }; };
  const NOTHING = { warns: '', ask: null, flags: {}, heard: '', help: true, flagged: true };
  for (const tip of [null, tipOf(null), tipOf(null, { missing: 'failed' }), tipOf(null, { missing: 'loading' }), tipOf(null, { state: 'asked' }), quiet(), quiet({ costs: null, weighing: true })]) for (const lifted of [null, GU, SU]) {
    assert.deepEqual(at(tip, { lifted }), { ...NOTHING, line: lifted === null ? 'Du bist dran' : `Nochmal tippen: ${lifted === GU ? 'Gras' : 'Schellen'}-Unter` }, `${tip?.state}, ${lifted}`);
  }
  assert.equal(at(quiet({ costs: null, weighing: true }), { lifted: HO }).line, 'Nochmal tippen: Herz-Ober', 'as long as it is being counted');
  const TIP = ['tip', 'Tipp', false, 'right'], warned = quiet({ isWarned: true });
  assert.deepEqual(at(warned, { lifted: HO }), { ...NOTHING, line: 'Kostet im Schnitt 12 Punkte', warns: 'Herz-Ober: Kostet im Schnitt 12 Punkte.', ask: TIP }, 'the card of the KI is not named');
  assert.deepEqual([at(warned, { lifted: H10 }).line, at(warned, { lifted: SU }), at(warned, { lifted: null })], ['Kostet im Schnitt 1.207 Punkte', { ...NOTHING, line: 'Nochmal tippen: Schellen-Unter', ask: TIP }, { ...NOTHING, line: 'Du bist dran', ask: TIP }]);
  // Once you have asked for it there is a tip like any other, and the card costs what it costs.
  const there = quiet({ isWarned: true, state: 'there' });
  assert.deepEqual(at(there, { lifted: HO }), { ...NOTHING, line: 'Kostet im Schnitt 12 Punkte', warns: 'Herz-Ober: Kostet im Schnitt 12 Punkte.', ask: ['more', 'Genauer', false, 'right'], flags: helped(ASKED.play, there, { shares: true }).flags, heard: 'Tipp: Gras-Unter, 60 Prozent.' });
  // With any other choice nobody is warned, whatever is known.
  for (const tips of ['aus', 'wunsch', 'immer']) assert.deepEqual([at(there, { lifted: HO }, { tips }).line, at(there, { lifted: HO }, { tips }).warns], ['Nochmal tippen: Herz-Ober', ''], tips);
  // What is told for a moment goes before it, as it is about another card; and the last trick, over which nothing can be played.
  assert.deepEqual([at(warned, { lifted: HO, why: { reason: 'trump', suit: null } }).line, at({ ...warned, at: 6 }, { lifted: HO }).line], ['Trumpf zugeben!', 'Nochmal tippen: Herz-Ober']);
  // Whoever counts along is told what a lifted card does, and of this one what it costs, also before what has just become certain.
  const counting = { tally: { free: [[], [], [], []], out: [], sorts: [null, 0, 1, 3].map(suit => ({ suit, out: [], has: ['free', 'free', 'free', 'free'] })), taken: null, sides: null, sau: null, may: [[], [], [], []], left: [0, 0, 0, 0] }, does: factsOf('takes') }, line = held => show(ASKED.play, heldOf({ tip: warned, ...counting, ...held }), { ...WARNED, tally: true, offered: 3, offeredIn: null }).line.replaceAll('\u00a0', ' ');
  assert.deepEqual([line({ lifted: GU }), line({ lifted: HO }), line({ lifted: HO, news: { what: 'gone', suit: null } })], ['Gras-Unter: Stich sicher', 'Kostet im Schnitt 12 Punkte', 'Kostet im Schnitt 12 Punkte']);
  // In the first trick it is not known what a card costs, but that the KI is clearly against it.
  const against = { ...warned, costs: null, against: [HO] };
  assert.deepEqual([at(against, { lifted: HO }).line, at(against, { lifted: HO }).warns, at(against, { lifted: H10 }).line], ['Die KI rät ab', 'Herz-Ober: Die KI rät ab.', 'Nochmal tippen: Herz-Zehn']);
});

test('whoever could play a card already as he is asked for Kontra is warned of it there, and "Tipp" comes over the question', () => {
  const [EO, HO] = cards('EO HO'), WARNS = { tips: 'warnen' }, at = (tip, held) => { const { line, ask, room, flags } = helped(ASKED.card, tip, WARNS, held); return [line, ask && [ask.id, ask.faint, ask.place], room, flags]; };
  assert.deepEqual(at(tipOf(null), { lifted: HO }), ['Nochmal tippen: Herz-Ober', null, 'corner', {}]);
  const warned = tipOf(null, { isWarned: true, against: [HO] });
  assert.deepEqual([at(warned, { lifted: HO }), at(warned, { lifted: EO })], [['Die KI rät ab', ['tip', false, 'corner'], null, {}], ['Nochmal tippen: Eichel-Ober', ['tip', false, 'corner'], null, {}]]);
});

test('the place of a button for a tip is kept just where one may still come: while cards are played, and over a question in which a card can be lifted, and only for whoever is to be warned', () => {
  const rooms = tips => [...Object.entries(ASKED), ...NOBODY_ASKS.map(state => [state.stage, state])].filter(([, state]) => helped(state, null, { tips }).room).map(([name, state]) => [name, helped(state, null, { tips }).room]);
  assert.deepEqual(rooms('warnen'), [['card', 'corner'], ['play', 'right']]);
  for (const tips of ['aus', 'wunsch', 'immer']) assert.deepEqual(rooms(tips), [], tips);
  for (const state of [at7('named', named({ turn: 1 })), at7('play', named({ turn: 2 })), at7('full', named({ turn: 1, last: trick('HO H9 HK S10', 2, 0) }))]) assert.equal(helped(state, null, { tips: 'warnen' }).room, 'right', 'also while the others play');
});

test('behind a tip there is nothing until it is there', () => {
  for (const tip of [null, tipOf(null), tipOf(null, { state: 'asked' })]) assert.equal(moreOf(ASKED.play, tip), null);
});

test('a second choice that comes along with the tip is told as nearly as dear to the KI', () => {
  const [GU, SU] = cards('GU SU'), told = second => behind(ASKED.play, tipOf(says([GU, .45], [SU, .35]), { second }));
  assert.deepEqual([told(SU), told(null)], [['Fast genauso gern: Schellen-Unter.'], []]);
});

test('why the KI does so is a line of its own after what the card does or the word brings, and nothing else of the table or the sheet is another for it', () => {
  const [GU, SU] = cards('GU SU'), TRICK = { rule: 'takes', count: 14 }, HAND = { trumps: 6, ober: 2, unter: 2, saus: 0, free: [] };
  const said = [
    [ASKED.play, says([GU, .5], [SU, .45], [card('HO'), .05]), { facts: factsOf('takes'), second: SU }, TRICK, 'Warum: 14 Augen liegen schon da, und nach dir kommt keiner mehr.', 1],
    [ASKED.play, says([GU, 1]), {}, TRICK, 'Warum: 14 Augen liegen schon da, und nach dir kommt keiner mehr.', 0],
    [ASKED.kontra, says([KONTRA, .97], [PASS, .03]), { hand: HAND }, { rule: 'kontra', who: 1 }, 'Warum: Deine hohen Trümpfe fehlen Resi.', 1],
    [ASKED.say, says([PLAY, 1]), { game: says([45, 1]), hand: HAND }, { rule: 'strong', class: 5 }, 'Warum: Das ist Trumpf genug für ein Solo.', 1],
    [ASKED.say, says([PASS, 1]), { hand: HAND }, { rule: 'higher', class: 4 }, 'Warum: Für einen Wenz fehlen dir Unter, für ein Solo Trümpfe.', 1],
  ];
  for (const [state, advice, more, reason, words, at] of said) {
    const without = tipOf(advice, more), withIt = tipOf(advice, { ...more, reason }), sheet = moreOf(state, without);
    assert.deepEqual(moreOf(state, withIt), { ...sheet, says: sheet.says.toSpliced(at, 0, words.replace(/(\d) /, '$1\u00a0')) });
    for (const settings of [{}, { shares: true }, { tips: 'immer' }]) assert.deepEqual(helped(state, withIt, settings), helped(state, without, settings));
  }
});

test('nothing is said of what one usually does, whatever the tip is: not of the last to play, nor of trumps thrown away, a trick taken from one\'s own side, or a thin hand', () => {
  const said = (tip, lying, best, facts, more) => behind(at7('play', named({ turn: 0, trick: trick(lying, 1, best), choices: cards(tip), ...more })), tipOf(says([card(tip), 1]), { facts: factsOf(...facts) }));
  assert.deepEqual(said('H10', '- EU EA E9', 1, ['misses', { ours: false, does: [{ what: 'gives', suit: null, points: 10 }] }]), ['Sticht nicht. Gibt Resi 10 Augen.']);
  assert.deepEqual(said('GU', '- SO G7 EK', 1, ['misses', { ours: false }]), ['Sticht nicht.']);
  assert.deepEqual([said('GU', '- - HK S10', 2, ['robs', { ours: true }], { declarer: 2, partner: 0 }), said('GU', '- - HK S10', 2, ['robs', { ours: true, who: [1] }], { declarer: 2, partner: 0 })], [['Ist schon euer Stich.'], ['Euer Stich, aber Resi kann noch drüber.']]);
  const THREE = { trumps: 3, ober: 0, unter: 0, saus: 0, free: [] }, first = least => at7('say', { turn: 0, choices: [PASS, PLAY], yes: { word: 'spiele', class: 1, least } });
  assert.deepEqual(behind(first(1), tipOf(says([PLAY, .6], [PASS, .4]), { game: says([34, 1]), hand: THREE })), ['Am liebsten mit der Eichel-Sau.', 'Dein Blatt: 3 Trümpfe.']);
});

test('with "Ich spiele" comes which game it would be, and your hand in that', () => {
  const HAND = { trumps: 6, ober: 2, unter: 2, saus: 0, free: [] }, said = more => behind(ASKED.say, tipOf(says([PLAY, 1]), { game: says([34, 1]), hand: HAND, ...more }));
  assert.deepEqual(said(), ['Am liebsten mit der Eichel-Sau.', 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter.']);
  assert.deepEqual(said({ game: says([37, 1]), hand: { trumps: 3, ober: 0, unter: 3, saus: 2, free: [] } }), ['Am liebsten einen Wenz.', 'Dein Blatt: 3 Unter, dazu 2 Sauen.']);
});

test('with "Weiter" your hand is told as it lies there, and where you could name none but a higher game the sheet says which', () => {
  const HAND = { trumps: 3, ober: 2, unter: 0, saus: 1, free: [3] }, YOURS = 'Dein Blatt: 3 Trümpfe, davon 2 Ober, dazu 1 Sau, in Schellen frei.';
  const said = least => behind(at7('say', { turn: 0, choices: [PASS, PLAY], yes: { word: 'auch', class: least, least } }), tipOf(says([PASS, .9], [PLAY, .1]), { hand: HAND }));
  assert.deepEqual(said(1), [YOURS]);
  assert.deepEqual([4, 5, 8].map(said), ['ein Wenz oder ein Solo', 'ein Solo', 'ein Tout'].map(games => [`Möglich wäre nur ${games}.`, YOURS]));
});

test('a Re tells everybody that you have the called Sau only while you hold her', () => {
  const said = more => moreOf(at7('named', named({ phase: 're', stake: 2, turn: 1, partner: 0, choices: [PASS, KONTRA], ...more })), tipOf(says([KONTRA, 1]))).says[0];
  const SHOWS = 'Verdoppelt noch einmal. Damit wissen alle, dass du die Gras-Sau hast.', PLAIN = 'Verdoppelt noch einmal.';
  assert.deepEqual([said({ hand: cards('EO GA') }), said({ hand: cards('EO G10') }), said({ hand: cards('EO GA'), game: HERZ })], [SHOWS, PLAIN, PLAIN]);
});
