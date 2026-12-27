import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { HELPED, pictures } from '../gallery/pictures.js';
import { gameOf } from '../src/lib/screen.js';
import { cardDoes, usually } from '../src/lib/words.de.js';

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

test('every state of help has a picture', () => {
  const kinds = helped.flatMap(([, { held: { sheet, tip }, settings, network, state }]) => [
    `sheet ${sheet}`, `tips ${settings.tips}`, `shares ${settings.shares}`, settings.offered < 3 ? 'offer' : '',
    ...(sheet === 'help' ? [`network ${network.state}${network.part ? '' : ' at first'}`] : []),
    ...(tip ? [`${tip.state} ${tip.missing}`, ...(tip.advice ? [`${state.view.phase} ${tip.advice.by}`] : [])] : []),
  ]);
  const wanted = ['sheet help', 'sheet more', 'sheet guide', 'sheet settings', 'tips aus', 'tips wunsch', 'tips immer', 'shares true', 'shares false', 'offer',
    'network loading at first', 'network loading', 'network ready', 'network failed at first',
    ...['null', 'loading', 'failed', 'late', 'single', 'turn'].map(missing => `none ${missing}`), 'asked null', 'there null',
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

test('the sheet behind a tip on a card has something to say', () => {
  const says = name => { const { state: { view }, held: { tip: { advice, facts } } } = HELPED.MoreSheet[name]; return [...cardDoes(facts, advice.move), usually(facts, view.declarer !== 0 && view.partner !== 0)].filter(Boolean).join(' '); };
  assert.deepEqual(['more', 'more-usual', 'more-nearly', 'longest-more'].map(says), [
    'Sticht, Resi kann noch drüber, 16 Augen.',
    '5 höhere sind noch draußen. Zieht Trumpf. Üblich ist: Nichtspieler spielen Farbe.',
    'Sticht nicht. Gibt am wenigsten her.',
    'Sucht die Schellen-Sau, sie muss kommen. Gibt 10 Augen mit. Üblich ist: Man sucht mit einer kleinen Karte.',
  ]);
});

/** Each picture as it was drawn before there was any help, in short. Whoever changes a word or a picture on purpose changes its number here. */
const BEFORE = {
  dealt: 'e7c71dcf', others: '59485db1', speak: '0e69754b', 'speak-no-call': '7c325056', name: '97a4dba1', 'name-first': '26ac2061', 'name-tout': 'f7cc3831', named: 'dc085f41',
  'named-solo': '8d36a0e6', 'named-wenz': '2e311ed9', first: 'c8af5360', kontra: '7687fe3e', turn: '3d3d12cb', lifted: 'f475fe0c',
  closed: '32b661ab', only: '0970a360', full: '282e32a3', last: 'f85d5ada', bill: '4df32346', 'bill-lost': '9749d2e8', 'bill-tout': '37c5b056',
  'bill-sie': '8c040144', tricks: '4df32346', thrown: '18b04c04', sie: 'dd79bd2f', said: '3d3d12cb', 'said-early': '0e69754b',
  'said-wenz': '89df83c7', settings: '3d3d12cb', 'settings-update': 'b02efc85', 'settings-unsaved': '3d3d12cb', 'settings-loading': '3d3d12cb',
  'settings-failed': '3d3d12cb', 'settings-simple': '3d3d12cb', elsewhere: '3d3d12cb', failed: '7e81b758', 'longest-say': '39230194',
  'longest-have': 'a29688a6', 'longest-play': 'a0de8348', 'longest-bill': 'f50f0f4c', 'longest-said': '7afacc2e',
};
test('while no help is on, every picture is what it was before there was any', () => {
  const sorted = (_, value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1))) : value);
  const names = helped.map(([name]) => name), now = Object.entries(pictures).filter(([name]) => !names.includes(name)).map(([name, { picture: { help, ask, flags, tip, ...picture } }]) => {
    assert.deepEqual([help, ask, flags, tip], [false, null, {}, ''], name);
    return [name, createHash('sha256').update(JSON.stringify(picture, sorted)).digest('hex').slice(0, 8)];
  });
  assert.deepEqual(Object.fromEntries(now), BEFORE);
});
