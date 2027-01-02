import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { HELPED, LOOKED_BACK, pictures, REAL } from '../gallery/pictures.js';
import * as reviews from '../gallery/reviews.js';
import { isUnjudged } from '../src/lib/cost.js';
import { earlierOf } from '../src/lib/earlier.js';
import { pastOf } from '../src/lib/past.js';
import { reasonFor } from '../src/lib/reasons.js';
import { gameOf, moreOf } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { isNear } from '../src/lib/shares.js';
import { costMark, lessThanTip, LIKES, partMeans, percent } from '../src/lib/words.de.js';
import { Deal } from './fixtures/engine.js';

// What the gallery shows is made up, and all that draws or checks a picture rests on it.
const [NO, YES, NAME, KONTRA] = [32, 33, 34, 57], AUGEN = [0, 0, 0, 2, 3, 4, 10, 11], points = card => (card === null ? 0 : AUGEN[card & 7]);
const helped = Object.values(HELPED).flatMap(group => Object.entries(group)), tips = helped.filter(([, { held }]) => held.tip?.state === 'there');

test('a picture of help stands in the gallery as soon as what draws it is there, and not before', () => {
  const names = helped.map(([name]) => name);
  assert.equal(new Set([...names, ...Object.keys(BEFORE)]).size, names.length + Object.keys(BEFORE).length, 'no name stands for two');
  for (const [component, group] of Object.entries(HELPED)) {
    const isThere = existsSync(new URL(`../src/lib/${component}.svelte`, import.meta.url));
    for (const name of Object.keys(group)) assert.equal(Object.hasOwn(pictures, name), isThere, `${name}, which ${component} draws`);
  }
});

const looked = Object.values(LOOKED_BACK).flatMap(group => Object.entries(group)), backs = Object.entries(LOOKED_BACK.ReviewSheet);
/** A component draws them once it is there; and the bill, which was there before, once it has the words for a line of the price. */
const draws = (component, file = new URL(`../src/lib/${component}.svelte`, import.meta.url)) => existsSync(file) && (component !== 'BillSheet' || readFileSync(file, 'utf8').includes('partMeans'));
test('a picture of the review stands in the gallery as soon as what draws it is there, and not before', () => {
  const others = [...helped.map(([name]) => name), ...Object.keys(BEFORE)], names = looked.map(([name]) => name);
  assert.deepEqual([new Set(names).size, names.filter(name => others.includes(name))], [names.length, []], 'no name stands for two');
  for (const [component, group] of Object.entries(LOOKED_BACK)) for (const name of Object.keys(group)) assert.equal(Object.hasOwn(pictures, name), draws(component), `${name}, which ${component} draws`);
});

test('every state of help has a picture', () => {
  const kinds = helped.flatMap(([, { held: { sheet, tip, lifted }, settings, ki, state }]) => [
    `sheet ${sheet}`, `tips ${settings.tips}`, `shares ${settings.shares}`, settings.offered < 3 ? 'offer' : settings.offeredIn === state.deal ? 'last offer' : '',
    ...(sheet === 'help' ? [`ki ${ki.isGivenUp ? 'given up' : ki.state}, against ${settings.opponent}`] : []),
    ...(tip?.isWarned ? [tip.costs?.[lifted] ? 'warned by what it costs' : tip.against.includes(lifted) ? 'warned in the first trick' : lifted === null ? 'warned before' : ''] : []), ...(sheet === 'more' ? [`costs ${moreOf(state, tip).costs}`] : []),
    ...(tip ? [`${tip.state} ${tip.missing}`, ...(tip.advice ? [`${state.view.phase} ${tip.advice.by}`] : [])] : []),
  ]);
  const wanted = ['sheet help', 'sheet more', 'sheet guide', 'sheet settings', 'tips aus', 'tips warnen', 'tips wunsch', 'tips immer', 'shares true', 'shares false', 'offer', 'last offer',
    'ki off, against klein', 'ki off, against gross', 'ki loading, against klein', 'ki ready, against klein', 'ki failed, against klein', 'ki given up, against klein',
    ...['null', 'loading', 'failed', 'late', 'passed', 'broken', 'single', 'turn'].map(missing => `none ${missing}`), 'asked null', 'there null', 'quiet null', 'warned by what it costs', 'warned in the first trick', 'warned before',
    'costs asked', 'costs there', 'costs lost',
    'say ki', 'name ki', 'kontra ki', 're ki', 'tout ki', 'play ki', 'play counted'];
  assert.deepEqual(wanted.filter(kind => !kinds.includes(kind)), []);
  assert.ok(tips.some(([, { state: { choices } }]) => choices.includes(KONTRA) && choices.some(move => move < NO)), 'a Kontra where a card could be played instead');
});

/** What the engine says of a hand in this game. */
function strengthOf(hand, { kind, suit }) {
  const own = kind === 'ruf' ? 2 : suit, isTrump = card => (card & 7) === 3 || (kind !== 'wenz' && ((card & 7) === 4 || card >> 3 === own));
  const trumps = hand.filter(isTrump), plain = hand.filter(card => !isTrump(card)), of = rank => trumps.filter(card => (card & 7) === rank).length;
  return { trumps: trumps.length, ober: of(4), unter: of(3), saus: plain.filter(card => (card & 7) === 7).length, free: [0, 1, 2, 3].filter(one => one !== own && !plain.some(card => card >> 3 === one)) };
}

/** What may be answered: where Kontra, Re or a Tout is asked for, a card is no answer. */
const openIn = choices => (choices.includes(NO) ? choices.filter(move => move >= NO) : choices);

test('the tips there are such as could be given: open moves, shares that make a whole, and the facts of card and hand', () => {
  for (const [name, { state, held }] of tips) {
    const { view, choices, at } = state, { advice, game, facts, hand } = held.tip, trick = view.trick?.cards ?? [null, null, null, null], answers = [[advice, openIn(choices)], ...(game ? [[game, null]] : [])];
    assert.equal(held.tip.at, at, name);
    for (const [{ move, shares, by, alone }, moves] of answers) {
      const parts = shares.map(({ part }) => part), all = shares.map(share => share.move);
      assert.ok(Math.abs(parts.reduce((sum, part) => sum + part) - 1) < 1e-9, `${name}: ${parts}`);
      assert.deepEqual(parts, parts.toSorted((a, b) => b - a), name);
      if (moves) assert.deepEqual(all.toSorted((a, b) => a - b), moves.toSorted((a, b) => a - b), name);
      else assert.ok(all.every(one => one >= NAME && one < KONTRA), name);
      assert.deepEqual([new Set(all).size, alone, all.includes(move)], [all.length, all[0], true], name);
      assert.equal(by === 'ki', move === alone, name);
      // Counted out is only a card, and that in the last tricks.
      if (by !== 'ki') assert.ok(move < NO && view.won.reduce((sum, won) => sum + won, 0) > 3, name);
    }
    assert.deepEqual([Boolean(game), Boolean(facts), Boolean(hand)], [advice.move === YES, advice.move < NO, advice.move >= NO], name);
    // With a "Weiter" the hand is told as in a Rufspiel.
    if (hand) assert.deepEqual(hand, strengthOf(view.hand, view.game ?? gameOf(advice.move === NO ? 0 : (game ?? advice).move - NAME)), name);
    assert.equal(held.tip.second, advice.by === 'ki' && isNear(advice.shares) ? advice.shares[1].move : null, name);
    // What the other cards cost is known of each of them, or of none, and only from the second trick on.
    const { costs, against } = held.tip;
    if (costs) assert.deepEqual([Object.keys(costs).map(Number).toSorted((a, b) => a - b), view.won.some(Boolean)], [choices.filter(card => card !== advice.move).toSorted((a, b) => a - b), true], name);
    assert.ok(against.every(card => card !== advice.move && choices.includes(card) && !view.won.some(Boolean)), name);
    if (!facts) continue;
    assert.equal(facts.there, points(advice.move) + trick.reduce((sum, card) => sum + points(card), 0), name);
    assert.ok(facts.who.every(place => place > 0 && trick[place] === null) && facts.does.length < 3, name);
    const known = [...view.hand, ...trick, ...view.last?.cards ?? []], isTheirs = view.trick && [view.declarer, view.partner].includes(view.trick.best);
    assert.equal(facts.count, facts.about === 'higher' ? view.trumps.slice(0, view.trumps.indexOf(advice.move)).filter(card => !known.includes(card)).length : 0, name);
    // In the gallery you play with nobody whose card is yet to lie there: whose trick it is follows from who plays.
    assert.deepEqual([facts.ours, facts.over === null], [view.trick ? !isTheirs : null, facts.about !== 'under'], name);
  }
  assert.ok(tips.length > 20, `${tips.length} tips`);
});

/** The question to which a tip in the gallery answers, with what the engine would tell of the others as far as the picture shows it: whatever is not seen may be with
 * any of them; and once somebody else is known to have the called Sau she has fallen, so her suit was led. */
function askedIn({ choices, view: { hand, trick, last, game, partner } }) {
  const planes = new Uint8Array(100 * 32), fill = (plane, isIn = () => true) => { for (let card = 0; card < 32; card++) if (isIn(card)) planes[plane * 32 + card] = 255; }, seen = [...hand, ...trick?.cards ?? [], ...last?.cards ?? []];
  const mask = new Uint8Array(59);
  for (const move of openIn(choices)) mask[move] = 1;
  const holder = game?.kind !== 'ruf' ? null : hand.includes(game.suit * 8 + 7) ? 0 : partner;
  for (const place of [1, 2, 3]) fill(90 + place, card => !seen.includes(card));
  if (holder !== null) fill(96 + holder);
  if (holder) fill(95);
  return { planes, mask };
}
test('a tip in the gallery has the reason that the page would give for it, or none', () => {
  for (const [name, { state, held: { tip } }] of tips) assert.deepEqual(reasonFor(state.view, askedIn(state), tip), tip.reason, name);
  assert.deepEqual([...new Set(tips.flatMap(([, { held: { tip } }]) => tip.reason?.rule ?? []))].toSorted(), ['helps', 'kontra', 'plain', 'strong', 'weak']);
});

/** What the sheet behind a tip says, a paragraph in each line, and then its shares, with a star at the tip's. */
function told({ state, held }) {
  const { title, says, rows, costs } = moreOf(state, held.tip), isAsShown = rows.every(({ move, card }) => card === (move < NO ? move : null));
  assert.ok(isAsShown, title);
  return [title, ...says, ...(rows.length ? [rows.map(({ words, part, isTip, less }) => [`${isTip ? '*' : ''}${words}`, part === null ? '' : percent(part), less === null ? '' : lessThanTip(less)].filter(Boolean).join(' ')).join(', ')] : []), ...(costs ? [`costs ${costs}`] : [])].map(words => words.replaceAll('\u00a0', ' '));
}
test('the sheet behind a tip says what the card does or the word brings, why by a rule of thumb, how strong the hand is, and what was counted out', () => {
  const COSTS = ['*Gras-Unter 57 %, Herz-Zehn 35 % −15, Schellen-Unter 7 % ≈, Herz-Acht 0 % −3, Herz-Ober 0 % −4', 'costs there'];
  const HAND = 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, in Eichel frei.', PLAIN = 'Warum Farbe: Wer nicht spielt, kommt nicht mit Trumpf raus.';
  assert.deepEqual(Object.fromEntries(Object.entries(HELPED.MoreSheet).map(([name, picture]) => [name, told(picture)])), {
    more: ['Tipp: Gras-Unter', 'Sticht, Resi kann noch drüber, 16 Augen.', ...COSTS],
    'more-weighing': ['Tipp: Gras-Unter', 'Sticht, Resi kann noch drüber, 16 Augen.', '*Gras-Unter 57 %, Herz-Zehn 35 %, Schellen-Unter 7 %, Herz-Acht 0 %, Herz-Ober 0 %', 'costs asked'],
    'more-lost': ['Tipp: Gras-Unter', 'Sticht, Resi kann noch drüber, 16 Augen.', '*Gras-Unter 57 %, Herz-Zehn 35 %, Schellen-Unter 7 %, Herz-Acht 0 %, Herz-Ober 0 %', 'costs lost'],
    'more-leads': ['Tipp: Herz-Acht', '5 höhere sind noch draußen. Zieht Trumpf.', '*Herz-Acht 99 %, Gras-Zehn 0 % ≈, Schellen-Neun 0 % ≈, Schellen-Unter 0 % ≈, Herz-Ober 0 % ≈, Gras-Unter 0 % −2, Herz-Zehn 0 % −15', 'costs there'],
    'more-nearly': ['Tipp: Herz-Acht', 'Sticht nicht. Kostet am wenigsten Augen.', 'Fast genauso gern: Schellen-Unter.', '*Herz-Acht 45 %, Schellen-Unter 40 % ≈, Gras-Unter 14 % ≈, Herz-Zehn 1 % −37', 'costs there'],
    // Where a card was counted out there are no shares, or the tip would have the least of all.
    'more-counted': ['Tipp: Herz-Zehn', 'Sticht sicher, 31 Augen. Die kleinste, die sicher reicht.', 'Die KI allein hätte Gras-Unter gespielt. Durchgerechnet liegt Herz-Zehn vorn.', '*Herz-Zehn, Gras-Unter −9', 'costs there'],
    'more-counted-weighing': ['Tipp: Herz-Zehn', 'Sticht sicher, 31 Augen. Die kleinste, die sicher reicht.', 'Die KI allein hätte Gras-Unter gespielt. Durchgerechnet liegt Herz-Zehn vorn.', '*Herz-Zehn, Gras-Unter', 'costs asked'],
    'more-under': ['Tipp: Herz-Zehn', 'Die Herz-Sau ist noch draußen. Macht dich in Herz frei.', PLAIN, '*Herz-Zehn 99 %'],
    'more-adds': ['Tipp: Gras-Sau', 'Sticht nicht. 11 Augen dazu, Resi kann den Stich noch holen.', '*Gras-Sau 99 %, Schellen-Ober 1 %'],
    'more-ours': ['Tipp: Gras-Sau', 'Euer Stich, aber Resi kann noch drüber. Schmiert 11 Augen.', '*Gras-Sau 97 %, Gras-König 3 %'],
    'more-say': ['Tipp: Ich spiele', 'Am liebsten mit der Gras-Sau.', 'Warum: Das ist Trumpf genug für ein Rufspiel.', HAND],
    'more-pass': ['Tipp: Weiter', 'Warum: Für ein Spiel fehlen dir Trümpfe.', 'Dein Blatt: 3 Trümpfe.'],
    'more-higher': ['Tipp: Weiter', 'Möglich wäre nur ein Wenz oder ein Solo.', 'Dein Blatt: 3 Trümpfe, davon 1 Ober und 1 Unter, dazu 1 Sau, in Schellen frei.'],
    'more-name': ['Tipp: Mit der Gras-Sau', HAND],
    'more-kontra': ['Tipp: Kontra', 'Verdoppelt alles. Euch reichen weiter 60 Augen.', 'Warum: Deine hohen Trümpfe fehlen Resi.', HAND, '*Kontra 99 %'],
    'more-re': ['Tipp: Re', 'Verdoppelt noch einmal. Damit wissen alle, dass du die Gras-Sau hast.', HAND.replace(', in', ', dazu 1 Sau, in'), '*Re 71 %, Nein 29 %'],
    'more-tout': ['Tipp: Tout', 'Verdoppelt noch einmal. Dafür brauchst du alle Stiche.', 'Dein Blatt: 7 Trümpfe, davon 4 Ober und 1 Unter, dazu 1 Sau, in Eichel und Gras frei.', '*Tout 71 %, Nein 29 %'],
    'more-seeks': ['Tipp: Schellen-Zehn', 'Sucht die Schellen-Sau, sie muss kommen. Gibt 10 Augen mit.', 'Fast genauso gern: Schellen-König.',
      '*Schellen-Zehn 24 %, Schellen-König 21 %, Schellen-Neun 17 %, Eichel-Sau 13 %, Eichel-Zehn 11 %, Herz-Ober 6 %, Gras-Unter 5 %, Herz-Zehn 3 %'],
    'longest-more': ['Tipp: Eichel-Sau', 'Höchste Eichel, kann gestochen werden. Eichel wurde noch nicht angespielt.', 'Fast genauso gern: Schellen-König.',
      '*Eichel-Sau 23 %, Schellen-König 21 %, Schellen-Neun 17 %, Eichel-Zehn 13 %, Schellen-Sau 11 %, Herz-Ober 6 %, Gras-Unter 5 %, Schellen-Zehn 4 %'],
    'longest-why': ['Tipp: Schellen-Sau', 'Höchste Schellen, kann gestochen werden. Schellen wurden noch nicht angespielt.', PLAIN, 'Fast genauso gern: Schellen-Neun.',
      '*Schellen-Sau 26 %, Schellen-Neun 22 %, Eichel-Acht 17 %, Herz-Zehn 11 %, Schellen-Acht 9 %, Eichel-Sieben 7 %, Eichel-Ober 5 %, Gras-Neun 3 %'],
    'longest-draws': ['Tipp: Gras-Unter', '4 höhere sind noch draußen. Zieht Trumpf.', 'Warum Trumpf: Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen.', 'Fast genauso gern: Herz-Ober.',
      '*Gras-Unter 48 %, Herz-Ober 44 %, Eichel-Sau 2 %, Schellen-König 2 %, Schellen-Neun 1 %, Eichel-Zehn 1 %, Schellen-Sau 1 %, Schellen-Zehn 1 %'],
    'longest-weighed': ['Tipp: Gras-Unter', '2 höhere sind noch draußen. Zieht Trumpf.', 'Warum Trumpf: Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen.', 'Fast genauso gern: Herz-Ober.',
      '*Gras-Unter 48 %, Herz-Ober 44 % ≈, Eichel-Sau 3 % −120, Schellen-König 2 % −48, Eichel-Zehn 1 % −528, Schellen-Sau 1 % −36, Schellen-Zehn 1 % −7', 'costs there'],
    'longest-weighing': ['Tipp: Gras-Unter', '2 höhere sind noch draußen. Zieht Trumpf.', 'Warum Trumpf: Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen.', 'Fast genauso gern: Herz-Ober.',
      '*Gras-Unter 48 %, Herz-Ober 44 %, Eichel-Sau 3 %, Schellen-König 2 %, Eichel-Zehn 1 %, Schellen-Sau 1 %, Schellen-Zehn 1 %', 'costs asked'],
  });
});

test('of the same tips another place at the table, another game and another choice make another sheet', () => {
  /** This picture, with something else in its view or its tip. */
  const other = (name, { view = {}, ...tip }) => { const { state, held } = HELPED.MoreSheet[name]; return told({ state: { ...state, view: { ...state.view, ...view } }, held: { ...held, tip: { ...held.tip, ...tip } } }); };
  assert.equal(other('more-kontra', { view: { game: { kind: 'wenz', suit: null, tout: true } } })[1], 'Verdoppelt alles. Euch reicht weiter ein Stich.');
  // To say no brings nothing.
  const { advice } = HELPED.MoreSheet['more-re'].held.tip;
  assert.equal(other('more-re', { advice: { ...advice, move: NO, alone: NO } })[1], 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, dazu 1 Sau, in Eichel frei.');
});

/** Each picture as it was drawn before there was any help, in short. Whoever changes a word or a picture on purpose changes its number here. */
const BEFORE = {
  dealt: 'e7c71dcf', others: '59485db1', speak: '0e69754b', 'speak-no-call': '7c325056', name: '97a4dba1', 'name-first': '26ac2061', 'name-tout': 'f7cc3831', named: 'dc085f41',
  'named-solo': '8d36a0e6', 'named-wenz': '2e311ed9', first: 'c8af5360', kontra: '7687fe3e', turn: '3d3d12cb', lifted: 'f475fe0c',
  closed: '32b661ab', only: '0970a360', full: '282e32a3', last: 'f85d5ada', bill: '4df32346', 'bill-lost': '9749d2e8', 'bill-tout': '37c5b056',
  'bill-sie': '8c040144', tricks: '4df32346', thrown: 'f867d8a8', sie: 'dd79bd2f', said: '3d3d12cb', 'said-early': '0e69754b',
  'said-wenz': '89df83c7', settings: '3d3d12cb', 'settings-update': 'b02efc85', 'settings-unsaved': '3d3d12cb', 'settings-large': '3d3d12cb', 'settings-loading': '3d3d12cb',
  'settings-failed': '3d3d12cb', 'settings-given-up': '3d3d12cb', 'settings-simple': '3d3d12cb', elsewhere: '3d3d12cb', failed: '7e81b758', 'longest-say': '39230194',
  'longest-have': 'a29688a6', 'longest-play': 'a0de8348', 'longest-bill': 'f50f0f4c', 'longest-said': '7afacc2e',
};
test('while no help is on, every picture is what it was before there was any', () => {
  const sorted = (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1))) : value);
  const names = [...[...helped, ...looked].map(([name]) => name), ...Object.keys(REAL)], now = Object.entries(pictures).filter(([name]) => !names.includes(name)).map(([name, { picture: { help, flagged, ask, room, flags, tip, fields, warns, ...picture } }]) => {
    assert.deepEqual([help, flagged, ask, room, flags, tip, fields, warns], [false, false, null, null, {}, '', null, ''], name);
    return [name, createHash('sha256').update(JSON.stringify(picture, sorted)).digest('hex').slice(0, 8)];
  });
  assert.deepEqual(Object.fromEntries(now), BEFORE);
});

// ---- After a deal.

test('after every deal but a Sie there is a review, and of each kind of line one stands open in a bill', () => {
  const bills = Object.entries(pictures).filter(([, { state }]) => state.bill || state.stage === 'thrown');
  assert.deepEqual(bills.filter(([, { held }]) => !held.decided).map(([name]) => name), ['bill-sie']);
  assert.ok(Object.values(pictures).every(({ state, held }) => !held.decided || state.bill || state.stage === 'thrown'), 'and none before it is over');
  const open = Object.values(LOOKED_BACK.BillSheet).map(({ state: { bill, view }, held }) => { const { what, count } = bill.parts[held.part]; return `${partMeans(what, bill)}${what === 'laufende' ? view.trumps.slice(0, count).length : ''}`; });
  assert.deepEqual(open, ['Der Grundpreis.', 'Die Spieler haben keine 31 Augen.', 'Die höchsten Trümpfe ohne Lücke auf einer Seite:3', 'Die Gegenspieler haben keine 30 Augen und keinen Stich.', 'Die höchsten Trümpfe ohne Lücke auf einer Seite:14']);
});

/** Where the points come from that the card costs which is spoken of, and whether there is room for when yours would have been the better one, or that stands there. */
function oftenTold({ costs, often, only, room }, card) {
  if (room) return [`room for ${room}`];
  if (!costs?.[card]) return [];
  const [worse, better] = often[card];
  return [worse < 50 ? 'better in few' : worse < 950 ? 'better in some' : 'better in nearly all', better < 50 ? 'else the same' : 'worse in some', only ? `yours with ${only.card === null ? 'none of a suit' : 'a card'}` : ''];
}
test('every state of the review has a picture', () => {
  const kinds = backs.flatMap(([, { ki, held }]) => {
    const { review: { over, bill, steps, on, earlier, later }, asked, explains } = held, like = ({ like }) => like, step = steps[on], isCard = step?.kind === 'card';
    return [`KI ${ki.state}`, ki.size ? 'KI on offer' : ki.isAsked ? 'KI on its way as you wished' : '', explains ? 'its marks explained' : '', bill ? (bill.won === bill.side.includes(0) ? 'won' : 'lost') : 'thrown in', over.game?.tout ? 'a Tout' : '', asked === null ? '' : 'another card', earlier ? '' : 'the first', later ? '' : 'the last',
      ...(step ? [step.kind, `like ${step.like}`, step.advice ? `by ${step.advice.by}` : '', step.view.repeats ? 'asked again' : '', step.lies === null ? '' : 'after your own lead', step.asking ? 'asked' : '', isCard && step.counting ? 'being counted' : '', isCard && !step.counting && !step.reached ? 'not counted' : '',
        isUnjudged(step) && !step.asking ? 'being weighed' : '', step.costs && like(step) === 'far' ? 'it has cost something' : '', step.costs && like(step) === 'other' ? 'hardly a difference' : '', step.costs?.[asked] ? 'another card that costs something' : '', ...oftenTold(step, asked ?? step.move), !step.trick && isCard && like(step) === 'far' ? 'far off in the first trick' : ''] : ['not begun']),
      ...(steps.some(isUnjudged) ? ['no sum yet'] : [/nichts verschenkt$/, /Punkte verschenkt$/, /wie die KI$/].filter(words => words.test(pastOf(held.review, null, ki).count)).map(String))];
  });
  const wanted = [...['ready', 'loading', 'failed', 'off', 'on offer', 'on its way as you wished'].map(state => `KI ${state}`), 'its marks explained', 'asked again', 'after your own lead', 'won', 'lost', 'thrown in', 'a Tout', 'another card', 'the first', 'the last', 'not begun', 'say', 'name', 'kontra', 're', 'card',
    ...['same', 'other', 'far', 'passed', 'tout', 'null'].map(like => `like ${like}`), 'by ki', 'by counted', 'asked', 'being counted', 'not counted',
    'being weighed', 'it has cost something', 'hardly a difference', 'another card that costs something', 'better in few', 'better in some', 'better in nearly all', 'else the same', 'worse in some', 'room for costs', 'room for only', 'yours with a card', 'yours with none of a suit', 'far off in the first trick', 'no sum yet', '/nichts verschenkt$/', '/Punkte verschenkt$/', '/wie die KI$/'];
  assert.deepEqual(wanted.filter(kind => !kinds.includes(kind)), []);
  assert.ok(backs.some(([, { held: { review: { steps } } }]) => steps.some(({ kind, counts }) => kind === 'tout' && counts)), 'a column for the question whether it shall be a Tout');
  assert.ok(Math.max(...backs.map(([, { held: { review: { steps } } }]) => steps.filter(({ counts }) => counts).length)) === 14, 'and as many as fit into the strip');
});

test('every state of the list of earlier deals has a picture', () => {
  const kinds = Object.entries(LOOKED_BACK.EarlierSheet).flatMap(([, { held: { earlier }, costs }]) => {
    const { rows, line, none, only, isOn, press, room } = earlierOf(earlier, costs);
    assert.ok(line.length <= room.length, `${line} has the room of "${room}"`);
    return [none, only ? 'some of them' : 'all of them', isOn ? 'on' : press.faint ? 'done' : press.small ? 'to be loaded' : 'to be done', line.replaceAll('\u00a0', ' ').replace(/\d+/g, 'n'),
      ...rows.flatMap(({ cost, says, tipped, played, opens }) => [/^−/.test(cost) ? 'cost' : cost, says.replace(/\d+/g, 'n'), tipped ? 'with a tip' : '', played.split(', ').at(-1).replace('\u00ad', ''), opens ? '' : 'not to be opened'])];
  });
  const wanted = ['Noch kein Spiel zu Ende.', 'Bisher nichts verschenkt.', 'Noch nichts nachgerechnet.', 'some of them', 'all of them', 'on', 'done', 'to be loaded', 'to be done', 'Letzte n Spiele: im Schnitt n Punkte verschenkt, davor n.', 'Deinen Schnitt gibt es ab n nachgerechneten Spielen.', 'Für deinen Schnitt fehlen noch n Spiele.', 'Spiele mit Tipps zählen hier nicht.',
    'Spiel n von n …', 'Lädt noch: n %', 'Die KI ist nicht geladen.', 'cost', '0', '–', '…', 'n von n wie die KI', 'nichts zu entscheiden', 'with a tip', 'Gras-Sau', 'Wenz', 'Sie', 'Zusammengeworfen', 'Schellen-Solo-Tout', 'not to be opened'];
  assert.deepEqual(wanted.filter(kind => !kinds.includes(kind)), []);
});

test('the deals of the review are such as the engine gives, at every decision', () => {
  for (const [name, { kept, over, bill, steps }] of Object.entries(reviews)) {
    const { seat, cards, moves } = kept, asIt = (nth, place = 0) => Deal.restore(RULES, (seat + place) % 4, cards, moves.slice(0, nth)), end = asIt(moves.length);
    assert.deepEqual([over, bill, kept.paid], [end.view(), end.bill(), end.bill()?.paid[0] ?? 0], name);
    const choices = moves.map((_, nth) => nth).filter(nth => { const deal = asIt(nth); return deal.turn() === 0 && deal.question().mask.reduce((sum, can) => sum + can) > 1; });
    assert.deepEqual(steps.map(({ at }) => at), choices, name);
    for (const { at, kind, trick, move, view, open, facts, hands, points: had, after, hand, lies, like, advice, game, reason } of steps) {
      const deal = asIt(at), where = `${name}, move ${at}`, isCard = kind === 'card', before = bill?.all.slice(0, trick ?? 0) ?? [];
      assert.deepEqual([move, view, open], [moves[at], deal.view(), deal.choices().filter(open => isCard || open >= NO)], where);
      assert.deepEqual([kind, trick], isCard ? ['card', before.length] : [view.phase, null], where);
      assert.deepEqual(facts, Object.fromEntries((isCard ? open : []).map(card => [card, deal.facts(card)])), where);
      assert.deepEqual(hands, [0, 1, 2, 3].map(place => asIt(at, place).view().hand), where);
      assert.deepEqual([had, after], [[0, 1, 2, 3].map(place => before.reduce((sum, { best, points }) => sum + (best === place ? points : 0), 0)), isCard ? bill.all[trick] : null], where);
      assert.deepEqual(reason, advice && reasonFor(view, deal.question(), { advice, game }, like === 'same' ? null : move), `${where}: the reason is that of a tip, but for a rule that your own move keeps as well`);
      // Your own lead lies there as you are asked once more, and is still told of as one of your cards.
      assert.equal(lies, isCard ? null : view.trick?.cards[0] ?? null, where);
      assert.deepEqual(hand && hand.strength, isCard ? null : strengthOf([...view.hand, ...lies === null ? [] : [lies]], hand.game), where);
    }
  }
});

test('what the KI says there and what was counted fit together', () => {
  for (const [name, { state, held: { review: { steps } } }] of backs) for (const step of steps) {
    const { kind, move, open, asking, like, advice, game, reason, counts, tells, counting, reached, trick, weighing, costs, often, only, room } = step, part = of => advice.shares.find(share => share.move === of).part, isWord = kind !== 'card';
    // Where it has not learned to answer the KI says nothing.
    assert.deepEqual([Boolean(advice), asking && like !== null, counting && reached !== null], [like !== null && like !== 'passed', false, false], name);
    if (like === 'passed') assert.equal(kind, 'name', name);
    if (isWord) assert.deepEqual([counting, reached], [false, null], name);
    // Whoever plays needs 61, and the others 60. In a Tout only all tricks are enough.
    const isWon = ({ points, all }) => (state.view.game.tout ? all : points > (state.view.declarer === 0 ? 60 : 59));
    if (reached) assert.deepEqual([reached.map(({ card }) => card).toSorted((a, b) => a - b), reached.filter(({ paid }) => paid > 0)], [open.toSorted((a, b) => a - b), reached.filter(isWon)], name);
    if (!advice) { assert.equal(reason, null, name); continue; }
    assert.deepEqual(advice.shares.map(share => share.move).toSorted((a, b) => a - b), open.toSorted((a, b) => a - b), name);
    assert.ok(Math.abs(advice.shares.reduce((sum, share) => sum + share.part, 0) - 1) < .02, name);
    assert.deepEqual([advice.alone, advice.by === 'ki'], [advice.shares[0].move, advice.move === advice.alone], name);
    // Cards that are worth the same with open hands and are of one kind may be the same, and that they are the engine's counting has to say too.
    if (like === 'same' && move !== advice.move) assert.ok(!isWord && ['points', 'paid'].every(what => !reached || new Set([move, advice.move].map(card => reached.find(one => one.card === card)[what])).size === 1), name);
    else if (like === 'tout') assert.ok(kind === 'name' && gameOf(move - NAME).tout && part(move) < .01, name);
    else if (!weighing) assert.equal(like, move === advice.move ? 'same' : (trick ? costs[move] > 0 : part(move) < .05 && part(advice.move) >= .6) ? 'far' : 'other', name);
    // What the others cost beside the KI's card is known from the second trick on, or still to come.
    assert.deepEqual([costs && Object.keys(costs).map(Number), weighing && costs !== null], [trick && !weighing ? open.filter(card => card !== advice.move).toSorted((a, b) => a - b) : null, false], name);
    // And of each that costs something in how many deals it is worse, which it is in some, and better; and only of your own, where that costs something, when it would have been the better one.
    assert.deepEqual(Object.keys(often ?? {}), Object.keys(costs ?? {}).filter(card => costs[card]), name);
    assert.ok(Object.values(often ?? {}).every(([worse, better]) => worse > 0 && better >= 0 && worse + better <= 1000), name);
    if (only || room === 'only') assert.ok(like === 'far' && [1, 2, 3].includes(only?.place ?? 1), name);
    assert.deepEqual([counts, tells], Array(2).fill(!(move === NO && like === 'same' && part(NO) >= .99) || steps.length === 1), `${name}: only a word that nobody gets wrong is left out`);
    assert.equal(Boolean(game), advice.move === YES, name);
  }
});

/** What the page draws of this picture of a review. */
const past = ({ ki, held: { review, asked } }) => pastOf(review, asked, ki);
/** The words of it: top, strip, with a star at the step on show, and sentences, those in brackets that only stand in place of one; and behind one what came to it last, or in brackets that there is room for it. */
function saidBack(picture) {
  const { played, stake, count, columns, at, had, took, says } = past(picture);
  return [
    `${played}${stake && ` ${stake}`}`, count.replaceAll('\u00a0', ' '), columns.map(({ words, mark, less }, nth) => `${nth === at ? '*' : ''}${words || 'o'}${mark === 'asked' ? '…' : less ? costMark(less) : LIKES[mark] ?? ''}`).join(' '),
    ...(had ? [[had, took].filter(Boolean).join(', ')] : []), ...says.map(({ about, words, known, more, room, press }) => { const said = `${about} ${words}${more ? ` ${more.words}` : room && known ? ' ( )' : ''}`.trim().replaceAll('\u00a0', ' '); return `${known ? said : `(${said})`}${press ? ` [${press.words}]` : ''}`.trim().replaceAll('\u00a0', ' '); }),
  ];
}
test('the review says of every state what it is, in the words of the table', () => {
  const twelve = (strip, ...more) => ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71 · 6 Punkte verschenkt', strip, ...more], second = ['Ihr 17, sie 0 Augen, Stich für Sepp: 21', 'Gras-Zehn: sucht die Sau, gibt 10 Augen mit.'];
  const BEST = 'Mit offenen Karten brächte deine Karte das Meiste: 67 Augen, gewonnen.', six = 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, in Eichel frei.', one = 'Dein Blatt für einen Wenz: 1 Unter, dazu 3 Sauen.', solo = '6 Trümpfe, davon 2 Ober und 2 Unter, dazu 1 Sau, in Gras und Herz frei.';
  const lost = (strip, ...more) => ['Du spielst ein Schellen-Solo', 'Spiel 16 · verloren mit 50 · 113 Punkte verschenkt', strip, ...more], wenz = (strip, ...more) => ['Du spielst einen Wenz', 'Spiel 17 · gewonnen mit 68 · 4 von 8 wie die KI', strip, ...more], tout = (strip, ...more) => ['Du spielst ein Herz-Solo-Tout', 'Spiel 15 · verloren · 295 Punkte verschenkt', strip, ...more];
  assert.deepEqual(Object.fromEntries(backs.filter(([, { held: { review } }]) => review.on !== null).map(([name, picture]) => [name, saidBack(picture)])), {
    review: twelve('×2✓ 1.✓ *2.· 3.· 4.−6 5.✓ 6.✓ 7.✓', ...second, 'Herz-Acht: 5 höhere draußen, zieht Trumpf.', 'Die KI hätte Herz-Acht gespielt. Im Schnitt kaum ein Unterschied.', 'Mit offenen Karten wären es 67 statt 61 Augen: gewonnen so oder so.'),
    'review-other': twelve('×2✓ 1.✓ 2.· *3.· 4.−6 5.✓ 6.✓ 7.✓', 'Ihr 17, sie 21 Augen, Dein Stich: 17', 'Herz-Ober: Stich sicher.', 'Schellen-Unter: sticht, Resi kommt noch.', 'Die KI hätte Schellen-Unter gespielt. Im Schnitt kaum ein Unterschied.', 'Mit offenen Karten wären es 69 statt 66 Augen: gewonnen so oder so.'),
    'review-same': twelve('×2✓ *1.✓ 2.· 3.· 4.−6 5.✓ 6.✓ 7.✓', 'Ihr 0, sie 0 Augen, Dein Stich: 17', 'Eichel-Ober: Stich sicher.', 'Wie die KI. Warum: 14 Augen liegen schon da, und nach dir kommt keiner mehr.', BEST),
    'review-equal': twelve('×2✓ 1.✓ 2.· 3.· *4.−6 5.✓ 6.✓ 7.✓', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.', 'Die KI hätte Herz-Acht gespielt. Im Schnitt 6 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich.', 'Mit offenen Karten wären beide gleich: 69 Augen, gewonnen.'),
    // Whether your card would have been the better one in some case is looked for last of all, and has its room there by then. Mostly there is no such case.
    'review-seeking': twelve('×2✓ 1.✓ 2.· 3.· *4.−6 5.✓ 6.✓ 7.✓', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.', 'Die KI hätte Herz-Acht gespielt. Im Schnitt 6 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich. ( )',
      'Mit offenen Karten wären beide gleich: 69 Augen, gewonnen.'),
    'review-found': twelve('×2✓ 1.✓ 2.· 3.· *4.−6 5.✓ 6.✓ 7.✓', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.',
      'Die KI hätte Herz-Acht gespielt. Im Schnitt 6 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich. Deine nur, wenn Sepp die Gras-Sau hat.', 'Mit offenen Karten wären beide gleich: 69 Augen, gewonnen.'),
    // And where it was still being counted what the card costs as the step came on show, that room stays too.
    'review-weighed': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71 · nichts verschenkt', '×2✓ 1.✓ 2.· 3.· *4.· 5.✓ 6.✓ 7.✓', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.',
      'Die KI hätte Herz-Acht gespielt. Im Schnitt kaum ein Unterschied. ( )', 'Mit offenen Karten wären beide gleich: 69 Augen, gewonnen.'],
    // For a word the question stands where the Augen of both sides are, and its hand is told in the game that is named.
    'review-kontra': twelve('*×2✓ 1.✓ 2.· 3.· 4.−6 5.✓ 6.✓ 7.✓', 'Kontra?', six, 'Wie die KI. Warum: Deine hohen Trümpfe fehlen Resi.'),
    'review-card': twelve('×2✓ 1.✓ 2.· *3.· 4.−6 5.✓ 6.✓ 7.✓', 'Ihr 17, sie 21 Augen, Dein Stich: 17', 'Gras-Unter: sticht, Resi kommt noch. Schellen-Unter auch.', 'Die KI hätte Schellen-Unter gespielt. Im Schnitt kaum ein Unterschied.', 'Mit offenen Karten wären beide gleich: 66 Augen, gewonnen.'),
    // As long as the KI has not said something everything else stands there, and of all that a card comes to only what is best.
    'review-asked': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71', '×2✓ 1.✓ *2.… 3.… 4.… 5.… 6.… 7.…', ...second, '(KI …)', BEST],
    'review-counting': twelve('×2✓ 1.✓ *2.· 3.· 4.−6 5.✓ 6.✓ 7.✓', ...second, 'Herz-Acht: 5 höhere draußen, zieht Trumpf.', 'Die KI hätte Herz-Acht gespielt. Im Schnitt kaum ein Unterschied.', '(Mit offenen Karten …)'),
    'review-uncounted': twelve('×2✓ *1.✓ 2.· 3.· 4.−6 5.✓ 6.✓ 7.✓', 'Ihr 0, sie 0 Augen, Dein Stich: 17', 'Eichel-Ober: Stich sicher.', 'Wie die KI. Warum: 14 Augen liegen schon da, und nach dir kommt keiner mehr.'),
    // And as long as it is being counted what your card has cost, the sentence about the KI has begun, and there is no sum.
    'review-weighing': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71', '×2✓ 1.✓ 2.· 3.· *4.… 5.… 6.… 7.…', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.',
      '(Die KI hätte Herz-Acht gespielt. Im Schnitt …)', 'Mit offenen Karten wären beide gleich: 69 Augen, gewonnen.'],
    // Of a card in the first trick nobody knows what it has cost, and there it is told how clear the KI was.
    'review-first': ['Du spielst mit der Gras-Sau ×2', 'Spiel 23 · verloren mit 46 · 6 von 9 wie die KI', 'o✓ o✓ ×4✓ *1.≠ 1.×4✓ 2.· 3.✓ 4.· 6.✓', 'Ihr 0, sie 0 Augen, Dein Stich: 3', 'Gras-Ober: 1 höherer draußen.', 'Herz-König: 6 höhere draußen.', 'Die KI war klar für Herz-König.',
      'Mit offenen Karten wären es 63 statt 71 Augen: gewonnen so oder so.'],
    // That nothing was given away is said only where the words and the first card were the KI's own as well.
    'review-nothing': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71 · nichts verschenkt', '×2✓ 1.✓ 2.· 3.· *4.· 5.✓ 6.✓ 7.✓', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.',
      'Die KI hätte Herz-Acht gespielt. Im Schnitt kaum ein Unterschied.', 'Mit offenen Karten wären beide gleich: 69 Augen, gewonnen.'],
    // Where you played as the KI would have, another card that you ask about still has its number.
    'review-card-costs': twelve('×2✓ 1.✓ 2.· 3.· 4.−6 *5.✓ 6.✓ 7.✓', 'Ihr 34, sie 27 Augen, Stich für Resi: 13', 'Herz-Zehn: gibt Resi 10 Augen.', 'Herz-Acht: kostet am wenigsten Augen.',
      'Die KI hätte Herz-Acht gespielt. Warum: Der Stich ist den Gegnern sicher, also keine Augen dazu. Im Schnitt 37 Punkte mehr: besser in 5 von 10 Verteilungen, sonst gleich.', 'Mit offenen Karten wären es 63 statt 71 Augen: gewonnen so oder so.'),
    'review-loading': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71', 'o… ×2… 1.… *2.… 3.… 4.… 5.… 6.… 7.…', ...second, '(Lädt noch: 41 %) [Abbrechen]', BEST],
    'review-failed': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71', 'o ×2 1. *2. 3. 4. 5. 6. 7.', ...second, 'Ohne KI. [Nochmal versuchen]', BEST],
    'review-off': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · gewonnen mit 71', 'o ×2 1. *2. 3. 4. 5. 6. 7.', ...second, '[KI laden, 55 MB]', BEST],
    'review-say': wenz('*o≠ o 1.✓ 2.· 3.✓ 4.✓ 5.✓ 6.· 7.·', 'Spielst du?', one, 'Die KI war klar für „Weiter“.'),
    // Whoever has said yes against it all the same names his game alone: there is no mark, and nothing is counted.
    'review-passed': wenz('o≠ *o 1.✓ 2.· 3.✓ 4.✓ 5.✓ 6.· 7.·', 'Was spielst du?', one, 'Die KI hätte „Weiter“ gesagt und nennt darum kein Spiel.'),
    'review-name': lost('o✓ *o✓ 1.✓ 2.−31 3.−82 4.· 5.· 7.✓', 'Was spielst du?', `Dein Blatt für ein Schellen-Solo: ${solo}`, 'Wie die KI.'),
    'review-lost': lost('o✓ o✓ 1.✓ 2.−31 *3.−82 4.· 5.· 7.✓', 'Du 21, sie 17 Augen, Dein Stich: 13', 'Herz-Unter: die kleinste, die sicher reicht.', 'Die KI hätte Herz-Unter gespielt. Im Schnitt 82 Punkte mehr: besser in 5 von 10 Verteilungen, sonst gleich.', 'Mit offenen Karten hätte deine Karte das Spiel gekostet: 51 statt 77 Augen.'),
    'review-worse': lost('o✓ o✓ 1.✓ 2.−31 3.−82 *4.· 5.· 7.✓', 'Du 34, sie 17 Augen, Stich für Toni: 23', 'Eichel-Sau: höchste Eichel, neue Farbe.', 'Eichel-Unter: 2 höhere draußen, zieht Trumpf.', 'Die KI hätte Eichel-Unter gespielt. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen. Im Schnitt kaum ein Unterschied.',
      'Mit offenen Karten wären es 37 statt 51 Augen: verloren so oder so.'),
    // Another card of his, or a suit that somebody has no more: that is when yours would have been the better one.
    'review-only': ['Du spielst ein Schellen-Solo', 'Spiel 16 · verloren mit 50 · 134 Punkte verschenkt', 'o✓ o✓ 1.✓ 2.−31 3.−82 *4.−21 5.· 7.✓', 'Du 34, sie 17 Augen, Stich für Toni: 23', 'Eichel-Sau: höchste Eichel, neue Farbe.', 'Eichel-Unter: 2 höhere draußen, zieht Trumpf.',
      'Die KI hätte Eichel-Unter gespielt. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen. Im Schnitt 21 Punkte mehr: besser in 2 von 10 Verteilungen, schlechter in 1. Deine nur, wenn Toni den Gras-Ober hat.', 'Mit offenen Karten wären es 37 statt 51 Augen: verloren so oder so.'],
    'review-only-suit': ['Du spielst mit der Gras-Sau', 'Spiel 24 · verloren mit 54 · 5 Punkte verschenkt', 'o✓ o· 1.≠ 2.−3 3.· *4.−2 5.· 7.✓', 'Ihr 19, sie 11 Augen, Dein Stich: 10', 'Herz-Neun: sticht, Resi und Sepp kommen noch. Herz-Sau auch.',
      'Die KI hätte Herz-Sau gespielt. Im Schnitt 2 Punkte mehr: besser in 2 von 10 Verteilungen, sonst gleich. Deine nur, wenn Resi keine Schellen mehr hat.', 'Mit offenen Karten hätte deine Karte das Spiel gekostet: 54 statt 65 Augen.'],
    'review-both-ways': ['Du spielst mit der Gras-Sau', 'Spiel 24 · verloren mit 54 · 5 Punkte verschenkt', 'o✓ o· 1.≠ 2.−3 3.· 4.−2 *5.· 7.✓', 'Ihr 29, sie 11 Augen, Stich für Sepp: 13', 'Herz-Sau: 2 höhere draußen, zieht Trumpf.', 'Gras-König: die Sau muss kommen.',
      'Die KI hätte Gras-König gespielt. Im Schnitt 7 Punkte mehr: besser in 3 von 10 Verteilungen, schlechter in 1.', 'Mit offenen Karten wären es 29 statt 54 Augen: verloren, und mit Schneider.'],
    'review-few': lost('o✓ o✓ 1.✓ 2.−31 3.−82 4.· *5.· 7.✓', 'Du 34, sie 40 Augen, Stich für Resi: 21', 'Eichel-Acht: sticht nicht, kostet am wenigsten Augen, macht dich in Eichel frei.', 'Herz-Unter: sticht, Resi und Sepp kommen noch.',
      'Die KI hätte Herz-Unter gespielt. Im Schnitt 18 Punkte mehr: besser in wenigen Verteilungen, sonst gleich.', 'Mit offenen Karten wären beide gleich: 37 Augen, verloren.'),
    'review-nearly-all': wenz('o≠ o 1.✓ 2.· *3.✓ 4.✓ 5.✓ 6.· 7.·', 'Du 14, sie 14 Augen, Dein Stich: 8', 'Eichel-Neun: neue Farbe.', 'Eichel-Unter: kein Gegner kann drüber, zieht Trumpf.',
      'Die KI hätte Eichel-Unter gespielt. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen. Im Schnitt 76 Punkte mehr: besser in fast allen Verteilungen.', 'Mit offenen Karten hätte diese Karte das Spiel gekostet: 28 statt 69 Augen.'),
    'review-not-best': wenz('o≠ o 1.✓ 2.· *3.✓ 4.✓ 5.✓ 6.· 7.·', 'Du 14, sie 14 Augen, Dein Stich: 8', 'Eichel-Unter: kein Gegner kann drüber, zieht Trumpf.', 'Wie die KI. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen.', 'Mit offenen Karten brächte Eichel-Sau 71 statt 69 Augen: gewonnen so oder so.'),
    'review-saved': wenz('o≠ o 1.✓ *2.· 3.✓ 4.✓ 5.✓ 6.· 7.·', 'Du 0, sie 14 Augen, Dein Stich: 14', 'Schellen-Sau: Stich sicher.', 'Schellen-Sieben: sticht nicht, kostet am wenigsten Augen.', 'Die KI hätte Schellen-Sieben gespielt. Im Schnitt kaum ein Unterschied.',
      'Mit offenen Karten hätte deine Karte das Spiel gerettet: 71 statt 48 Augen.'),
    'review-counted': ['Du spielst mit der Gras-Sau', 'Spiel 14 · gewonnen mit 71 · 7 Punkte verschenkt', 'o✓ o✓ 1.· 2.✓ 4.· 5.✓ *6.−7 7.✓', 'Ihr 24, sie 49 Augen, Dein Stich: 24', 'Gras-Zehn: Resi hat kein Gras, macht dich in Gras frei.', 'Eichel-Unter: 1 höherer draußen, zieht Trumpf.',
      'Die KI hat durchgerechnet: Eichel-Unter. Im Schnitt 7 Punkte mehr: besser in 1 von 10 Verteilungen, sonst gleich.', 'Mit offenen Karten wären alle gleich: 71 Augen, gewonnen.'],
    // Of all four Ober in one hand it is the same which one goes.
    'review-alike': tout('o✓ o *1.✓ 2.−295 3.· 4.✓ 5.✓ 6.✓ 7.·', 'Du 0, sie 0 Stiche, Dein Stich', 'Eichel-Ober: kein Gegner kann drüber, zieht Trumpf.', 'Wie die KI: Schellen-Ober wäre hier dasselbe. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen.', 'Mit offenen Karten wäre es gewonnen.'),
    'review-tout': tout('o✓ o 1.✓ *2.−295 3.· 4.✓ 5.✓ 6.✓ 7.·', 'Du 1, sie 0 Stiche, Stich für Sepp', 'Schellen-Sau: höchste Schellen, neue Farbe.', 'Herz-Ober: kein Gegner kann drüber, zieht Trumpf.', 'Die KI hätte Herz-Ober gespielt. Warum Trumpf: Wer spielt, zieht ihn, sonst wird ihm die Farbe gestochen. Im Schnitt 295 Punkte mehr: besser in 4 von 10 Verteilungen, sonst gleich.', 'Mit offenen Karten hätte deine Karte das Spiel gekostet.'),
    'review-tout-named': tout('o✓ *o 1.✓ 2.−295 3.· 4.✓ 5.✓ 6.✓ 7.·', 'Was spielst du?', 'Dein Blatt für ein Herz-Solo-Tout: 6 Trümpfe, davon 4 Ober, dazu 1 Sau, in Eichel und Gras frei.', 'Die KI hätte „Herz-Solo“ gesagt, an einen Tout denkt sie nicht.', 'Mit offenen Karten wäre er gewonnen.'),
    'review-thrown': ['Zusammengeworfen', 'Spiel 13 · 0 von 1 wie die KI', '*o≠', 'Spielst du?', six, 'Die KI war klar für „Ich spiele“. Am liebsten mit der Gras-Sau. Warum: Das ist Trumpf genug für ein Rufspiel.'],
    'review-agreed': ['Zusammengeworfen', 'Spiel 21 · 1 von 1 wie die KI', '*o✓', 'Spielst du?', 'Dein Blatt: 4 Trümpfe, davon 1 Ober und 2 Unter, dazu 1 Sau.', 'Wie die KI.'],
    // Of two questions for the same the second has another head, as the first card lay by then.
    'review-re': ['Du spielst ein Schellen-Solo ×2', 'Spiel 20 · verloren mit 50 · 5 von 11 wie die KI', 'o✓ o✓ *×4≠ o✓ 1.×4≠ 1.✓ 2.· 3.· 4.· 5.· 7.✓', 'Re?', `Dein Blatt: ${solo}`, 'Die KI war klar für „Re“.'],
    'review-earlier': ['Sepp spielt ein Eichel-Solo ×2', 'Spiel 22 · gewonnen mit 65 · 5 von 10 wie die KI', 'o≠ ×2≠ *1.×2✓ 1.≠ 2.✓ 3.· 4.✓ 5.✓ 6.✓ 7.·', 'Doch Kontra?', 'Dein Blatt: 5 Trümpfe, 2 Ober und 3 Unter, in Schellen frei.', 'Wie die KI. Warum: Deine hohen Trümpfe fehlen Sepp.'],
    'review-led': ['Du spielst mit der Gras-Sau ×2', 'Spiel 23 · verloren mit 46 · 6 von 9 wie die KI', 'o✓ o✓ ×4✓ 1.≠ *1.×4✓ 2.· 3.✓ 4.· 6.✓', 'Doch Re?', 'Dein Blatt: 5 Trümpfe, davon 1 Ober und 2 Unter, dazu 1 Sau, in Eichel frei.', 'Wie die KI.'],
    'review-neither': ['Du spielst mit der Gras-Sau', 'Spiel 24 · verloren mit 54 · 5 Punkte verschenkt', 'o✓ o· 1.≠ *2.−3 3.· 4.−2 5.· 7.✓', 'Ihr 14, sie 0 Augen, Dein Stich: 5', 'Herz-Ober: 1 höherer draußen.', 'Herz-Neun: 7 höhere draußen.', 'Die KI hätte Herz-Neun gespielt. Im Schnitt 3 Punkte mehr: besser in 2 von 10 Verteilungen, sonst gleich.',
      'Mit offenen Karten wäre es mit beiden verloren: 54 und 60 Augen. Gewonnen hätte Gras-König: 73.'],
    'review-guide': twelve('×2✓ 1.✓ *2.· 3.· 4.−6 5.✓ 6.✓ 7.✓', ...second, 'Herz-Acht: 5 höhere draußen, zieht Trumpf.', 'Die KI hätte Herz-Acht gespielt. Im Schnitt kaum ein Unterschied.', 'Mit offenen Karten wären es 67 statt 61 Augen: gewonnen so oder so.'),
    'longest-review': ['Toni spielt ein Schellen-Solo ×4', 'Spiel 1.128 · verloren mit 50 · 1.128 Punkte verschenkt', 'o✓ o✓ o✓ o✓ o✓ ×4≠ o✓ 1.×4≠ 1.✓ 2.−528 3.−480 *4.−120 5.· 7.✓', 'Du 34, sie 17 Augen, Stich für Toni: 23',
      'Schellen-Ober: Resi, Sepp und Toni haben keine Schellen, macht dich in Schellen frei.', 'Eichel-Unter: Stich sicher, die kleinste, die sicher reicht.', 'Die KI hätte Eichel-Unter gespielt. Warum: 14 Augen liegen schon da, und nach dir kommt keiner mehr. Im Schnitt 120 Punkte mehr: besser in wenigen Verteilungen, schlechter in 1 von 10. Deine nur, wenn Sepp die Schellen-Sieben hat.', 'Mit offenen Karten hätte deine Karte das Spiel gerettet: 66 statt 58 Augen.'],
  });
});

test('the strip says of the step on show what was won there and what was lost', () => {
  const spoken = name => past(LOOKED_BACK.ReviewSheet[name]).spoken;
  assert.deepEqual(['review', 'review-other', 'review-lost', 'review-worse', 'review-passed', 'review-kontra', 'review-thrown', 'review-earlier', 'review-led', 'review-tout-named'].map(spoken), [
    '2. Stich, Gras-Zehn, die KI anders, zu gewinnen vorher und nachher, 3 von 8', '3. Stich, Herz-Ober, die KI anders, zu gewinnen vorher und nachher, 4 von 8', '3. Stich, Eichel-Ober, im Schnitt 82\u00a0Punkte weniger, zu gewinnen vorher, nachher nicht mehr, 5 von 8',
    '4. Stich, Eichel-Sau, die KI anders, nicht zu gewinnen, 6 von 8', 'Was spielst du? Wenz, die KI hätte gepasst, 2 von 9', 'Kontra? Kontra, wie die KI, 1 von 8', 'Spielst du? Weiter, die KI klar anders, 1 von 1',
    'Doch Kontra? Kontra, wie die KI, 3 von 10', 'Doch Re? Nein, wie die KI, 5 von 9', 'Was spielst du? Herz-Solo-Tout, die KI ohne Tout, 2 von 9']);
});
