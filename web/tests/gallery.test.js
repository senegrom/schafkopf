import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { HELPED, LOOKED_BACK, pictures } from '../gallery/pictures.js';
import * as reviews from '../gallery/reviews.js';
import { gameOf, moreOf, wordsOf } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { asTheKi, bothHad, cardsDo, column, kiSays, LIKES, openCards, partMeans, percent, plays, stepSpoken, tookIt, yourHand } from '../src/lib/words.de.js';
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
  const kinds = helped.flatMap(([, { held: { sheet, tip }, settings, network, state }]) => [
    `sheet ${sheet}`, `tips ${settings.tips}`, `shares ${settings.shares}`, settings.offered < 3 ? 'offer' : '',
    ...(sheet === 'help' ? [`network ${network.state}${network.part ? '' : ' at first'}`] : []),
    ...(tip ? [`${tip.state} ${tip.missing}`, ...(tip.advice ? [`${state.view.phase} ${tip.advice.by}`] : [])] : []),
  ]);
  const wanted = ['sheet help', 'sheet more', 'sheet guide', 'sheet settings', 'tips aus', 'tips wunsch', 'tips immer', 'shares true', 'shares false', 'offer',
    'network loading at first', 'network loading', 'network ready', 'network failed at first',
    ...['null', 'loading', 'failed', 'late', 'weak', 'single', 'turn'].map(missing => `none ${missing}`), 'asked null', 'there null',
    'say ki', 'say thin', 'name ki', 'kontra ki', 're ki', 'tout ki', 'play ki', 'play counted'];
  assert.deepEqual(wanted.filter(kind => !kinds.includes(kind)), []);
  assert.ok(tips.some(([, { state: { choices } }]) => choices.includes(KONTRA) && choices.some(move => move < NO)), 'a Kontra where a card could be played instead');
});

/** What the engine says of a hand in this game. */
function strengthOf(hand, { kind, suit }) {
  const own = kind === 'ruf' ? 2 : suit, isTrump = card => (card & 7) === 3 || (kind !== 'wenz' && ((card & 7) === 4 || card >> 3 === own));
  const trumps = hand.filter(isTrump), plain = hand.filter(card => !isTrump(card)), of = rank => trumps.filter(card => (card & 7) === rank).length;
  return { trumps: trumps.length, ober: of(4), unter: of(3), saus: plain.filter(card => (card & 7) === 7).length, free: [0, 1, 2, 3].filter(one => one !== own && !plain.some(card => card >> 3 === one)) };
}

test('the tips there are such as could be given: open moves, shares that make a whole, and the facts of card and hand', () => {
  for (const [name, { state, held }] of tips) {
    const { view, choices, at } = state, { advice, game, facts, hand } = held.tip, trick = view.trick?.cards ?? [null, null, null, null];
    // Where Kontra, Re or a Tout is asked for, a card is no answer.
    const open = choices.includes(NO) ? choices.filter(move => move >= NO) : choices, answers = [[advice, open], ...(game ? [[game, null]] : [])];
    assert.equal(held.tip.at, at, name);
    for (const [{ move, shares, by, alone }, moves] of answers) {
      const parts = shares.map(({ part }) => part), all = shares.map(share => share.move);
      assert.ok(Math.abs(parts.reduce((sum, part) => sum + part) - 1) < 1e-9, `${name}: ${parts}`);
      assert.deepEqual(parts, parts.toSorted((a, b) => b - a), name);
      if (moves) assert.deepEqual(all.toSorted((a, b) => a - b), moves.toSorted((a, b) => a - b), name);
      else assert.ok(all.every(one => one >= NAME && one < KONTRA), name);
      assert.deepEqual([new Set(all).size, alone, all.includes(move), by === 'ki'], [all.length, all[0], true, move === alone], name);
    }
    assert.deepEqual([Boolean(game), Boolean(facts), Boolean(hand)], [open.includes(YES), advice.move < NO, advice.move >= NO], name);
    if (hand) assert.deepEqual(hand, strengthOf(view.hand, view.game ?? gameOf((game ?? advice).move - NAME)), name);
    if (!facts) continue;
    assert.equal(facts.there, points(advice.move) + trick.reduce((sum, card) => sum + points(card), 0), name);
    assert.ok(facts.who.every(place => place > 0 && trick[place] === null) && facts.does.length < 3, name);
    const known = [...view.hand, ...trick, ...view.last?.cards ?? []];
    assert.equal(facts.count, facts.about === 'higher' ? view.trumps.slice(0, view.trumps.indexOf(advice.move)).filter(card => !known.includes(card)).length : 0, name);
  }
  assert.ok(tips.length > 20, `${tips.length} tips`);
});

/** What the sheet behind a tip says, a paragraph in each line, and then its shares, with a star at the tip's. */
function told({ state, held }) {
  const { title, says, rows } = moreOf(state, held.tip), isAsShown = rows.every(({ move, card }) => card === (move < NO ? move : null));
  assert.ok(isAsShown, title);
  return [title, ...says, ...(rows.length ? [rows.map(({ words, part, isTip }) => `${isTip ? '*' : ''}${words} ${percent(part)}`).join(', ')] : [])];
}
test('the sheet behind a tip says what the card does or the word brings, how strong the hand is, and why it is no other', () => {
  const HAND = 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, in Eichel frei.';
  assert.deepEqual(Object.fromEntries(Object.entries(HELPED.MoreSheet).map(([name, picture]) => [name, told(picture)])), {
    more: ['Tipp: Gras-Unter', 'Sticht, Resi kann noch drüber, 16 Augen.', '*Gras-Unter 57 %, Herz-Zehn 35 %, Schellen-Unter 7 %'],
    'more-usual': ['Tipp: Herz-Acht', '5 höhere sind noch draußen. Zieht Trumpf. Üblich ist: Nichtspieler suchen die Sau.', '*Herz-Acht 99 %'],
    'more-nearly': ['Tipp: Herz-Acht', 'Sticht nicht. Gibt am wenigsten her.', 'Fast genauso gern: Schellen-Unter.', '*Herz-Acht 45 %, Schellen-Unter 40 %, Gras-Unter 14 %'],
    'more-counted': ['Tipp: Schellen-Unter', 'Sticht nicht. Gibt am wenigsten her.', 'Ausgezählt über mögliche Verteilungen: besser als Gras-Unter.', 'Gras-Unter 61 %, *Schellen-Unter 38 %'],
    'more-last': ['Tipp: Herz-Acht', 'Sticht nicht. Gibt am wenigsten her.', 'Als Letzter verschenkt man keine Augen: besser als Herz-Zehn.', 'Herz-Zehn 52 %, *Herz-Acht 30 %, Schellen-Unter 12 %, Gras-Unter 6 %'],
    'more-say': ['Tipp: Ich spiele', 'Am liebsten mit der Gras-Sau.', HAND],
    'more-pass': ['Tipp: Weiter', 'Für ein Rufspiel zu wenig Trumpf.', 'Dein Blatt: 3 Trümpfe.'],
    'more-name': ['Tipp: Mit der Gras-Sau', HAND],
    'more-kontra': ['Tipp: Kontra', 'Verdoppelt alles. Euch reichen weiter 60 Augen.', HAND, '*Kontra 99 %'],
    'more-re': ['Tipp: Re', 'Verdoppelt noch einmal. Damit wissen alle, dass du die Gras-Sau hast.', HAND.replace(', in', ', 1 Sau, in'), '*Re 71 %, Nein 29 %'],
    'more-tout': ['Tipp: Tout', 'Verdoppelt noch einmal. Dafür brauchst du alle Stiche.', 'Dein Blatt: 7 Trümpfe, davon 4 Ober und 1 Unter, 1 Sau, in Eichel und Gras frei.', '*Tout 71 %, Nein 29 %'],
    'more-seeks': ['Tipp: Schellen-Zehn', 'Sucht die Schellen-Sau, sie muss kommen. Gibt 10 Augen mit. Üblich ist: Man sucht mit einer kleinen Karte.', 'Fast genauso gern: Schellen-König.',
      '*Schellen-Zehn 24 %, Schellen-König 21 %, Schellen-Neun 17 %, Eichel-Sau 13 %, Eichel-Zehn 11 %, Herz-Ober 6 %, Gras-Unter 5 %, Herz-Zehn 3 %'],
    'longest-more': ['Tipp: Eichel-Sau', 'Höchste Eichel, kann gestochen werden. Eichel wurde noch nicht angespielt. Üblich ist: Mit vier Karten der gerufenen Farbe läuft man davon.', 'Fast genauso gern: Schellen-König.',
      '*Eichel-Sau 23 %, Schellen-König 21 %, Schellen-Neun 17 %, Eichel-Zehn 13 %, Schellen-Sau 11 %, Herz-Ober 6 %, Gras-Unter 5 %, Schellen-Zehn 4 %'],
  });
});

test('of the same tips another place at the table, another game and another choice make another sheet', () => {
  /** This picture, with something else in its view or its tip. */
  const other = (name, { view = {}, ...tip }) => { const { state, held } = HELPED.MoreSheet[name]; return told({ state: { ...state, view: { ...state.view, ...view } }, held: { ...held, tip: { ...held.tip, ...tip } } }); };
  assert.equal(other('more-usual', { breaks: [] })[1], '5 höhere sind noch draußen. Zieht Trumpf.', 'whoever plays, and whoever plays with him, breaks no custom by that');
  assert.equal(other('more-kontra', { view: { game: { kind: 'wenz', suit: null, tout: true } } })[1], 'Verdoppelt alles. Euch reicht weiter ein Stich.');
  // To say no brings nothing, and a tip that the engine has put in place of a share below one in a hundred has its row all the same.
  const { advice } = HELPED.MoreSheet['more-re'].held.tip, { advice: counted } = HELPED.MoreSheet['more-counted'].held.tip;
  assert.equal(other('more-re', { advice: { ...advice, move: NO, alone: NO } })[1], 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, 1 Sau, in Eichel frei.');
  const HZ = counted.shares.at(-1).move;
  assert.equal(other('more-counted', { advice: { ...counted, move: HZ } }).at(-1), 'Gras-Unter 61 %, Schellen-Unter 38 %, *Herz-Zehn 1 %');
});

/** Each picture as it was drawn before there was any help, in short. Whoever changes a word or a picture on purpose changes its number here. */
const BEFORE = {
  dealt: 'e7c71dcf', others: '59485db1', speak: '0e69754b', 'speak-no-call': '7c325056', name: '97a4dba1', 'name-first': '26ac2061', 'name-tout': 'f7cc3831', named: 'dc085f41',
  'named-solo': '8d36a0e6', 'named-wenz': '2e311ed9', first: 'c8af5360', kontra: '7687fe3e', turn: '3d3d12cb', lifted: 'f475fe0c',
  closed: '32b661ab', only: '0970a360', full: '282e32a3', last: 'f85d5ada', bill: '4df32346', 'bill-lost': '9749d2e8', 'bill-tout': '37c5b056',
  'bill-sie': '8c040144', tricks: '4df32346', thrown: '18b04c04', sie: 'dd79bd2f', said: '3d3d12cb', 'said-early': '0e69754b',
  'said-wenz': '89df83c7', settings: '3d3d12cb', 'settings-update': 'b02efc85', 'settings-unsaved': '3d3d12cb', 'settings-large': '3d3d12cb', 'settings-loading': '3d3d12cb',
  'settings-failed': '3d3d12cb', 'settings-simple': '3d3d12cb', elsewhere: '3d3d12cb', failed: '7e81b758', 'longest-say': '39230194',
  'longest-have': 'a29688a6', 'longest-play': 'a0de8348', 'longest-bill': 'f50f0f4c', 'longest-said': '7afacc2e',
};
test('while no help is on, every picture is what it was before there was any', () => {
  const sorted = (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1))) : value);
  const names = [...helped, ...looked].map(([name]) => name), now = Object.entries(pictures).filter(([name]) => !names.includes(name)).map(([name, { picture: { help, ask, flags, tip, ...picture } }]) => {
    assert.deepEqual([help, ask, flags, tip], [false, null, {}, ''], name);
    return [name, createHash('sha256').update(JSON.stringify(picture, sorted)).digest('hex').slice(0, 8)];
  });
  assert.deepEqual(Object.fromEntries(now), BEFORE);
});

// ---- After a deal.

test('after every deal but a Sie there is a review, and of each kind of line one stands open in a bill', () => {
  const bills = Object.entries(pictures).filter(([, { state }]) => state.bill || state.stage === 'thrown');
  assert.deepEqual(bills.filter(([, { held }]) => !held.decided).map(([name]) => name), ['bill-sie']);
  assert.ok(Object.values(pictures).every(({ state, held }) => !held.decided || state.bill || state.stage === 'thrown'), 'and none before it is over');
  const open = Object.values(LOOKED_BACK.BillSheet).map(({ state: { bill, view }, held }) => { const { what, count } = bill.parts[held.price]; return `${partMeans(what, bill)}${what === 'laufende' ? view.trumps.slice(0, count).length : ''}`; });
  assert.deepEqual(open, ['Der Grundpreis.', 'Die Spieler haben keine 31 Augen.', 'Die höchsten Trümpfe ohne Lücke auf einer Seite:3', 'Die Gegenspieler haben keine 30 Augen und keinen Stich.', 'Die höchsten Trümpfe ohne Lücke auf einer Seite:14']);
});

test('every state of the review has a picture', () => {
  const kinds = backs.flatMap(([, { network, held: { review: { over, bill, steps, on, earlier, later }, asked } }]) => {
    const step = steps[on], isCard = step?.kind === 'card';
    return [`network ${network.state}`, bill ? (bill.won === bill.side.includes(0) ? 'won' : 'lost') : 'thrown in', over.game?.tout ? 'a Tout' : '', asked === null ? '' : 'another card', earlier ? '' : 'the first', later ? '' : 'the last',
      ...(step ? [step.kind, `like ${step.like}`, step.advice ? `by ${step.advice.by}` : '', step.asking ? 'asked' : '', isCard && step.counting ? 'being counted' : '', isCard && !step.counting && !step.reached ? 'not counted' : ''] : ['not begun'])];
  });
  const wanted = [...['ready', 'loading', 'failed', 'off'].map(state => `network ${state}`), 'won', 'lost', 'thrown in', 'a Tout', 'another card', 'the first', 'the last', 'not begun', 'say', 'name', 'kontra', 're', 'card',
    ...['same', 'other', 'far', 'weak', 'null'].map(like => `like ${like}`), 'by ki', 'by thin', 'by counted', 'asked', 'being counted', 'not counted'];
  assert.deepEqual(wanted.filter(kind => !kinds.includes(kind)), []);
  assert.ok(backs.some(([, { held: { review: { steps } } }]) => steps.some(({ kind, counts }) => kind === 'tout' && counts)), 'a column for the question whether it shall be a Tout');
  assert.ok(Math.max(...backs.map(([, { held: { review: { steps } } }]) => steps.filter(({ counts }) => counts).length)) === 14, 'and as many as fit into the strip');
});

test('the deals of the review are such as the engine gives, at every decision', () => {
  for (const [name, { kept, over, bill, steps }] of Object.entries(reviews)) {
    const { seat, cards, moves } = kept, asIt = (nth, place = 0) => Deal.restore(RULES, (seat + place) % 4, cards, moves.slice(0, nth)), end = asIt(moves.length);
    assert.deepEqual([over, bill, kept.paid], [end.view(), end.bill(), end.bill()?.paid[0] ?? 0], name);
    const choices = moves.map((_, nth) => nth).filter(nth => { const deal = asIt(nth); return deal.turn() === 0 && deal.question().mask.reduce((sum, can) => sum + can) > 1; });
    assert.deepEqual(steps.map(({ at }) => at), choices, name);
    for (const { at, kind, trick, move, view, open, facts, hands, points: had, after, hand } of steps) {
      const deal = asIt(at), where = `${name}, move ${at}`, isCard = kind === 'card', before = bill?.all.slice(0, trick ?? 0) ?? [];
      assert.deepEqual([move, view, open], [moves[at], deal.view(), deal.choices().filter(open => isCard || open >= NO)], where);
      assert.deepEqual([kind, trick], isCard ? ['card', before.length] : [view.phase, null], where);
      assert.deepEqual(facts, Object.fromEntries((isCard ? open : []).map(card => [card, deal.facts(card)])), where);
      assert.deepEqual(hands, [0, 1, 2, 3].map(place => asIt(at, place).view().hand), where);
      assert.deepEqual([had, after], [[0, 1, 2, 3].map(place => before.reduce((sum, { best, points }) => sum + (best === place ? points : 0), 0)), isCard ? bill.all[trick] : null], where);
      assert.deepEqual(hand && hand.strength, isCard ? null : strengthOf(view.hand, hand.game), where);
    }
  }
});

test('what the KI says there and what was counted fit together', () => {
  for (const [name, { state, held: { review: { steps } } }] of backs) for (const { kind, move, open, asking, like, advice, game, counts, counting, reached } of steps) {
    const part = of => advice.shares.find(share => share.move === of).part, isWord = kind !== 'card';
    // Of a place where the KI errs too often nothing of what it says is there to be shown.
    assert.deepEqual([Boolean(advice), asking && like !== null, counting && reached !== null], [like !== null && like !== 'weak', false, false], name);
    if (isWord) assert.deepEqual([counting, reached], [false, null], name);
    // Whoever plays needs 61, and the others 60. In a Tout only all tricks are enough.
    const isWon = ({ points, all }) => (state.view.game.tout ? all : points > (state.view.declarer === 0 ? 60 : 59));
    if (reached) assert.deepEqual([reached.map(({ card }) => card).toSorted((a, b) => a - b), reached.filter(({ paid }) => paid > 0)], [open.toSorted((a, b) => a - b), reached.filter(isWon)], name);
    if (!advice) continue;
    assert.deepEqual(advice.shares.map(share => share.move).toSorted((a, b) => a - b), open.toSorted((a, b) => a - b), name);
    assert.ok(Math.abs(advice.shares.reduce((sum, share) => sum + share.part, 0) - 1) < .02, name);
    assert.equal(advice.alone, advice.shares[0].move, name);
    assert.equal(like, move === advice.move ? 'same' : advice.by === 'ki' && part(move) < .05 && part(advice.move) >= .6 ? 'far' : 'other', name);
    assert.equal(counts, !(move === NO && like === 'same' && part(NO) >= .99) || steps.length === 1, `${name}: only a word that nobody gets wrong is left out`);
    assert.equal(Boolean(game), kind === 'say', name);
  }
});

/** What the review says of the step on show, top, strip and sentences, by the words that there are for it. */
function saidBack({ state, held: { review: { kept, over, bill, steps, on }, asked } }) {
  const shown = steps.filter(({ counts }) => counts), judged = shown.filter(({ like }) => like && like !== 'weak'), step = steps[on], { kind, view, move, facts, points: had, after, like, advice, hand, reached } = step;
  const card = asked ?? move, isCard = kind === 'card', other = advice && advice.move !== card ? advice.move : null, of = one => reached.find(({ card }) => card === one), isTout = Boolean(over.game?.tout);
  const best = reached?.reduce((best, one) => (one.paid > best.paid || one.paid === best.paid && one.points > best.points ? one : best));
  const sides = bill && [bill.side.includes(0), !bill.side.includes(0)].map(isTheirs => [0, 1, 2, 3].filter(place => bill.side.includes(place) === isTheirs)), sum = places => places.reduce((sum, place) => sum + (isTout ? view.won : had)[place], 0);
  return [
    `${over.game ? plays(over.declarer, over.game) : 'Zusammengeworfen'}${over.stake > 1 ? ` ×${over.stake}` : ''}`, asTheKi(kept.deal, judged.filter(({ like }) => like === 'same').length, judged.length),
    shown.map(one => `${one === step ? '*' : ''}${column(one) || 'o'}${one.asking ? '…' : LIKES[one.like] ?? ''}`).join(' '),
    ...(isCard ? [`${bothHad(sides, sides.map(sum), isTout)}, ${tookIt(after.best, isTout ? null : after.points)}`] : []),
    ...(isCard ? cardsDo({ card, facts: facts[card] }, other === null ? null : { card: other, facts: facts[other] }) : [yourHand(hand.strength, hand.game)]),
    ...(like ? [kiSays(asked !== null && like !== 'weak' ? 'other' : like, advice?.by ?? 'ki', wordsOf(advice?.move ?? move, { ...state, view }), isCard)] : []),
    ...(reached ? [openCards(of(card), other === null ? null : of(other), best, { isTout, isPlayed: asked === null })] : []),
  ];
}
test('the review says of every state what it is, in the words of the table', () => {
  const twelve = (strip, ...more) => ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · 5 von 8 wie die KI', strip, ...more], second = ['Ihr 17, sie 0 Augen, Stich für Sepp: 21', 'Gras-Zehn: sucht die Sau, gibt 10 Augen mit.'];
  const alone = [...second, 'Mit offenen Karten die beste: 67 Augen, gewonnen.'], solo = 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, 1 Sau, in Gras und Herz frei.', six = 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, in Eichel frei.';
  const lost = (strip, ...more) => ['Du spielst ein Schellen-Solo', 'Spiel 16 · 5 von 8 wie die KI', strip, ...more], wenz = (strip, ...more) => ['Du spielst einen Wenz', 'Spiel 17 · 7 von 9 wie die KI', strip, ...more];
  const errs = (strip, ...more) => ['Du spielst mit der Gras-Sau', 'Spiel 14 · 4 von 6 wie die KI', strip, ...more];
  assert.deepEqual(Object.fromEntries(backs.filter(([, { held: { review } }]) => review.on !== null).map(([name, picture]) => [name, saidBack(picture)])), {
    review: twelve('×2✓ 1.✓ *2.≠ 3.· 4.≠ 5.✓ 6.✓ 7.✓', ...second, 'Herz-Acht: 5 höhere draußen, zieht Trumpf.', 'Die KI war klar für Herz-Acht.', 'Mit offenen Karten 67 statt 61 Augen, gewonnen so oder so.'),
    'review-other': twelve('×2✓ 1.✓ 2.≠ *3.· 4.≠ 5.✓ 6.✓ 7.✓', 'Ihr 17, sie 21 Augen, Dein Stich: 17', 'Herz-Ober: Stich sicher.', 'Gras-Unter: Resi kann drüber.', 'Die KI hätte Gras-Unter gespielt.', 'Mit offenen Karten 69 statt 66 Augen, gewonnen so oder so.'),
    'review-same': twelve('×2✓ *1.✓ 2.≠ 3.· 4.≠ 5.✓ 6.✓ 7.✓', 'Ihr 0, sie 0 Augen, Dein Stich: 17', 'Eichel-Ober: Stich sicher.', 'Wie die KI.', 'Mit offenen Karten die beste: 67 Augen, gewonnen.'),
    'review-equal': twelve('×2✓ 1.✓ 2.≠ 3.· *4.≠ 5.✓ 6.✓ 7.✓', 'Ihr 34, sie 21 Augen, Stich für Resi: 6', 'Schellen-Neun: macht dich in Schellen frei.', 'Herz-Acht: 3 höhere draußen, zieht Trumpf.', 'Die KI war klar für Herz-Acht.', 'Mit offenen Karten gleich: 69 Augen, gewonnen.'),
    'review-kontra': twelve('*×2✓ 1.✓ 2.≠ 3.· 4.≠ 5.✓ 6.✓ 7.✓', six, 'Wie die KI.'),
    'review-card': twelve('×2✓ 1.✓ 2.≠ *3.· 4.≠ 5.✓ 6.✓ 7.✓', 'Ihr 17, sie 21 Augen, Dein Stich: 17', 'Beide: Resi kann drüber.', 'Die KI hätte Gras-Unter gespielt.', 'Mit offenen Karten gleich: 66 Augen, gewonnen.'),
    // As long as the KI has not said something everything else stands there, and of all that a card comes to only what is best.
    'review-asked': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12 · 2 von 2 wie die KI', '×2✓ 1.✓ *2.… 3.… 4.… 5.… 6.… 7.…', ...alone],
    'review-counting': twelve('×2✓ 1.✓ *2.≠ 3.· 4.≠ 5.✓ 6.✓ 7.✓', ...second, 'Herz-Acht: 5 höhere draußen, zieht Trumpf.', 'Die KI war klar für Herz-Acht.'),
    'review-uncounted': twelve('×2✓ *1.✓ 2.≠ 3.· 4.≠ 5.✓ 6.✓ 7.✓', 'Ihr 0, sie 0 Augen, Dein Stich: 17', 'Eichel-Ober: Stich sicher.', 'Wie die KI.'),
    'review-loading': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12', 'o… ×2… 1.… *2.… 3.… 4.… 5.… 6.… 7.…', ...alone],
    'review-failed': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12', 'o ×2 1. *2. 3. 4. 5. 6. 7.', ...alone],
    'review-off': ['Resi spielt mit der Gras-Sau ×2', 'Spiel 12', 'o ×2 1. *2. 3. 4. 5. 6. 7.', ...alone],
    'review-say': wenz('*o✓ o✓ 1.✓ 2.≠ 3.✓ 4.✓ 5.✓ 6.✓ 7.≠', 'Dein Blatt: 1 Unter, 3 Sauen.', 'Wie die KI.'),
    'review-name': lost('o✓ *o✓ 1.✓ 2.≠ 3.≠ 4.≠ 5.✓ 7.✓', solo, 'Wie die KI.'),
    'review-lost': lost('o✓ o✓ 1.✓ 2.≠ *3.≠ 4.≠ 5.✓ 7.✓', 'Du 21, sie 17 Augen, Dein Stich: 13', 'Beide: Stich sicher.', 'Die KI war klar für Eichel-Unter.', 'Mit offenen Karten war das das Spiel: 51 statt 77 Augen.'),
    'review-worse': lost('o✓ o✓ 1.✓ 2.≠ 3.≠ *4.≠ 5.✓ 7.✓', 'Du 34, sie 17 Augen, Stich für Toni: 23', 'Eichel-Sau: noch nicht sicher, Eichel wurde noch nicht angespielt.', 'Eichel-Unter: 2 höhere draußen, zieht Trumpf.', 'Die KI war klar für Eichel-Unter.',
      'Mit offenen Karten 37 statt 51 Augen, verloren so oder so.'),
    'review-not-best': lost('o✓ o✓ 1.✓ 2.≠ 3.≠ 4.≠ *5.✓ 7.✓', 'Du 34, sie 40 Augen, Stich für Resi: 21', 'Schellen-Ober: noch nicht sicher.', 'Wie die KI.', 'Mit offenen Karten waren 37 Augen drin, so sind es 36: verloren so oder so.'),
    'review-saved': wenz('o✓ o✓ 1.✓ *2.≠ 3.✓ 4.✓ 5.✓ 6.✓ 7.≠', 'Du 0, sie 14 Augen, Dein Stich: 14', 'Schellen-Sau: Stich sicher.', 'Schellen-Sieben: sticht nicht, gibt am wenigsten her.', 'Die KI war klar für Schellen-Sieben.',
      'Mit offenen Karten hat das das Spiel gerettet: 71 statt 48 Augen.'),
    // Where the KI errs too often there is no mark, nothing is counted, and it is not said what the KI would have done.
    'review-weak': errs('o✓ o 1.· 2.✓ *4. 5.✓ 6.· 7.✓', 'Ihr 0, sie 49 Augen, Stich für Toni: 15', 'Schellen-Unter: gehört euch, gibt am wenigsten her.', 'Da irrt die KI zu oft.', 'Mit offenen Karten die beste: 71 Augen, gewonnen.'),
    'review-weak-name': errs('o✓ *o 1.· 2.✓ 4. 5.✓ 6.· 7.✓', 'Dein Blatt: 5 Trümpfe, davon 1 Ober und 2 Unter, in Eichel frei.', 'Da irrt die KI zu oft.'),
    'review-counted': errs('o✓ o 1.· 2.✓ 4. 5.✓ *6.· 7.✓', 'Ihr 24, sie 49 Augen, Dein Stich: 24', 'Gras-Zehn: Resi kann stechen, macht dich in Gras frei.', 'Eichel-Unter: 1 höherer draußen, zieht Trumpf.', 'Ausgezählt: Eichel-Unter.', 'Mit offenen Karten gleich: 71 Augen, gewonnen.'),
    'review-tout': ['Du spielst ein Herz-Solo-Tout', 'Spiel 15 · 2 von 9 wie die KI', 'o✓ o≠ 1.· *2.≠ 3.· 4.≠ 5.≠ 6.✓ 7.≠', 'Du 1, sie 0 Stiche, Stich für Sepp', 'Schellen-Sau: noch nicht sicher, Schellen wurden noch nicht angespielt.',
      'Herz-Ober: kein Gegner kann drüber, zieht Trumpf.', 'Die KI war klar für Herz-Ober.', 'Mit offenen Karten war das das Spiel.'],
    'review-thrown': ['Zusammengeworfen', 'Spiel 13 · 0 von 1 wie die KI', '*o≠', six, 'Die KI war klar für „Ich spiele“.'],
    'review-thin': ['Zusammengeworfen', 'Spiel 21 · 1 von 1 wie die KI', '*o✓', 'Dein Blatt: 4 Trümpfe, davon 1 Unter, in Eichel frei.', 'Wie die KI.'],
    'review-re': ['Du spielst ein Schellen-Solo ×2', 'Spiel 20 · 7 von 11 wie die KI', 'o✓ o✓ *×4≠ o✓ ×4✓ 1.✓ 2.≠ 3.≠ 4.≠ 5.✓ 7.✓', solo, 'Die KI war klar für „Re“.'],
    'longest-review': ['Toni spielt ein Schellen-Solo ×4', 'Spiel 1.128 · 10 von 14 wie die KI', 'o✓ o✓ o✓ o✓ o✓ ×4≠ o✓ ×4✓ 1.✓ 2.≠ 3.≠ *4.· 5.✓ 7.✓', 'Du 34, sie 17 Augen, Stich für Toni: 23',
      'Schellen-Ober: Resi und Sepp können stechen, macht dich in Schellen frei.', 'Eichel-Unter: Stich sicher, die kleinste, die sicher reicht.', 'Die KI hätte Eichel-Unter gespielt.', 'Mit offenen Karten hat das das Spiel gerettet: 66 statt 58 Augen.'],
  });
});

test('the strip says of the step on show what was won there and what was lost', () => {
  const spoken = name => {
    const { state, held: { review: { steps, on } } } = LOOKED_BACK.ReviewSheet[name], { view, move, reached, ...step } = steps[on], shown = steps.filter(({ counts }) => counts);
    const isWon = one => one.paid > 0, [before, after] = reached ? [reached.some(isWon), isWon(reached.find(({ card }) => card === move))] : [null, null];
    return stepSpoken({ ...step, move: wordsOf(move, { ...state, view }), before, after, nth: shown.indexOf(steps[on]) + 1, steps: shown.length });
  };
  assert.deepEqual(['review', 'review-other', 'review-lost', 'review-worse', 'review-weak', 'review-kontra', 'review-thrown'].map(spoken), [
    '2. Stich, Gras-Zehn, die KI klar anders, zu gewinnen vorher und nachher, 3 von 8', '3. Stich, Herz-Ober, die KI anders, zu gewinnen vorher und nachher, 4 von 8', '3. Stich, Eichel-Ober, die KI klar anders, zu gewinnen vorher, nachher nicht mehr, 5 von 8',
    '4. Stich, Eichel-Sau, die KI klar anders, nicht zu gewinnen, 6 von 8', '4. Stich, Schellen-Unter, da irrt die KI zu oft, zu gewinnen vorher und nachher, 5 von 8', 'Kontra? Kontra, wie die KI, 1 von 8', 'Spielst du? Weiter, die KI klar anders, 1 von 1']);
});
