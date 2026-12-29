/** What you can keep count of, as the table and the sheet tell it: every word held to all four hands as they lie, and to other hands that would fit as well. The engine's own tests go through
 * every deal that fits (tally.rs); here the words are read as somebody at the table would read them. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { COUNTED, counts } from '../gallery/counts.js';
import { fieldsOf, guessesOf, newsOf, outOf } from '../src/lib/counting.js';
import { show } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { cardName, HAS, liftedDoes, NAMES, newsOut, SUITS } from '../src/lib/words.de.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { cards } from './fixtures/cards.js';

const AUGEN = [0, 0, 0, 2, 3, 4, 10, 11], OTHERS = [1, 2, 3], NO = 32, KONTRA = 57, SAU = 7, loose = said => said.replaceAll('\u00a0', ' ');
const augen = all => all.reduce((sum, card) => sum + (card === null ? 0 : AUGEN[card & 7]), 0), sum = numbers => numbers.reduce((sum, number) => sum + number, 0);

/** What each place still holds, if the cards lie so. */
const handsOf = (dealt, seat, moves) => [0, 1, 2, 3].map(place => dealt.slice(8 * ((seat + place) % 4), 8 * ((seat + place) % 4) + 8).filter(card => !moves.includes(card)));

/** Whole deals, played by the engine's own player and in part by chance, with Kontra now and then: shown after every move. `taken` are the Augen of each place, added up trick by trick. */
function* played(count, from = 0) {
  for (let number = from; number < from + count; number += 1) {
    const seat = number % 4, deal = Deal.fresh(RULES, seat, number, 31), random = chance(number + 1), taken = [0, 0, 0, 0];
    let tricks = 0;
    while (deal.turn() >= 0) {
      const { mask } = deal.question(), open = [...mask.keys()].filter(move => mask[move]), isWord = !deal.view().game;
      deal.play(!isWord && (number % 3 === 0 || mask[KONTRA]) ? open[Math.floor(random() * open.length * .999)] : deal.plain(random()));
      const view = deal.view(), all = sum(view.won);
      if (all > tricks) { tricks = all; taken[view.last.best] += augen(view.last.cards); }
      yield { number, seat, deal, view, taken };
    }
    deal.free();
  }
}

/** The hidden cards dealt anew, if everybody could have done then what he did; null if not. */
function dealtAnew({ cards: dealt, moves }, seat, random) {
  const hidden = [...dealt.keys()].filter(at => at >> 3 !== seat && !moves.includes(dealt[at])), left = hidden.map(at => dealt[at]), anew = [...dealt];
  for (const at of hidden) anew[at] = left.splice(Math.floor(random() * left.length * .999), 1)[0];
  return fits(anew, seat, moves) ? anew : null;
}
function fits(dealt, seat, moves) {
  try { Deal.restore(RULES, seat, dealt, moves).free(); return true; } catch { return false; }
}

/** Holds every word to these hands. */
function assertTrue({ tally, view, taken }, hands, how) {
  const fields = fieldsOf(tally, view), out = outOf(tally, view), { game, trumps, declarer } = view, isTrump = card => trumps.includes(card), others = OTHERS.flatMap(place => hands[place]);
  const of = suit => card => (suit === null ? isTrump(card) : card >> 3 === suit && !isTrump(card)), placeOf = name => NAMES.indexOf(name), nameOf = suit => (suit === null ? 'Trumpf' : SUITS[suit]);
  // Left the trumps, each in its place, and right the plain suits.
  assert.equal(fields.trumps, `Trumpf ${others.filter(isTrump).length}`, how);
  assert.deepEqual(fields.rows.flatMap(({ slots }) => slots.map(({ card }) => card)).toSorted((a, b) => a - b), trumps.toSorted((a, b) => a - b), how);
  for (const { slots } of [...fields.rows, ...fields.suits]) for (const { card, isOut } of slots) assert.equal(isOut, others.includes(card), `${card}, ${how}`);
  for (const { suit, out, slots } of fields.suits) assert.deepEqual([out, slots.map(({ card }) => card)], [others.filter(of(suit)).length, [7, 6, 5].map(rank => suit * 8 + rank)], how);
  // The sheet has all of it, and names who has a card for certain, and who has none or one of a suit.
  assert.deepEqual(out.rows.flatMap(({ cards }) => cards.map(({ card }) => card)).toSorted((a, b) => a - b), others.toSorted((a, b) => a - b), how);
  for (const { suit, words, spoken, cards } of out.rows) {
    assert.equal(words, `${nameOf(suit)} ${others.filter(of(suit)).length}`, how);
    assert.ok(cards.every(({ card }) => of(suit)(card) && spoken.includes(cardName(card))), how);
    for (const { card, with: name } of cards) if (name) assert.ok(hands[placeOf(name)].includes(card), `${name} has ${card}, ${how}`);
  }
  assert.deepEqual(out.names, ['Resi', 'Sepp', 'Toni']);
  for (const { suit, words, has } of out.who) {
    assert.equal(words, nameOf(suit));
    has.forEach((one, at) => { if (one !== 'may') assert.equal(hands[at + 1].some(of(suit)), one === 'has', `${NAMES[at + 1]} ${HAS[one]} ${words}, ${how}`); });
  }
  for (const place of OTHERS) for (const suit of tally.free[place]) assert.ok(!hands[place].some(of(suit)), `${place} is free of ${suit}, ${how}`);
  // The called Sau, and the Augen of both sides.
  const sau = game.kind === 'ruf' ? game.suit * 8 + SAU : null, holder = hands.findIndex(hand => hand.includes(sau)), whose = fields.sau?.[1] ?? null;
  assert.equal(whose !== null, holder > 0, how);
  if (whose) assert.ok(whose === 'noch offen' || whose.replace('hat ', '').split(' oder ').includes(NAMES[holder]), `${whose}, ${how}`);
  if (whose) assert.equal(out.sau, `${fields.sau[0]} ${whose}`);
  if (game.tout) return assert.deepEqual([fields.augen, fields.brief, out.augen], [[], '', []], how);
  const plays = sau === null ? [declarer] : [declarer, holder >= 0 ? holder : view.partner], ours = [0, 1, 2, 3].filter(place => plays.includes(place) === plays.includes(0));
  if (!tally.sides) return assert.deepEqual(fields.augen, [`Du ${taken[0]}, Resi ${taken[1]}`, `Sepp ${taken[2]}, Toni ${taken[3]}`], how);
  const both = [ours, [0, 1, 2, 3].filter(place => !ours.includes(place))], had = both.map(places => sum(places.map(place => taken[place]))), goal = both.map(places => (places.includes(declarer) ? 61 : 60)), won = had.map((points, at) => points >= goal[at]);
  assert.deepEqual(fields.augen, both.map((places, at) => {
    const lacks = goal[at] - (won[1 - at] ? 30 : 0) - had[at], name = places.length === 1 ? NAMES[places[0]] : at ? 'sie' : 'Ihr';
    return `${name} ${had[at]}${won[at] ? ' ✓' : lacks > 0 ? `, fehlen ${lacks}` : ''}`;
  }), how);
  assert.deepEqual(out.augen, fields.augen);
}

test('every word of it is so by the hands as they lie, and by others that would fit as well', () => {
  let told = 0, worlds = 0, partners = 0;
  for (const { number, seat, deal, view, taken } of played(240)) {
    const tally = deal.tally(), isThere = view.game !== null && view.game.kind !== 'sie' && view.trick !== null | view.last !== null && ['play', 'over'].includes(view.phase);
    assert.equal(tally !== null, Boolean(isThere), `deal ${number} in ${view.phase}`);
    if (!tally) continue;
    const { cards: dealt, moves } = deal.record(), how = `seat ${seat} of deal ${number} after ${moves}`, random = chance(moves.length);
    assertTrue({ tally, view, taken }, handsOf(dealt, seat, moves), how);
    told += 1;
    for (let tries = 0; tries < 3; tries += 1) {
      const anew = dealtAnew({ cards: dealt, moves }, seat, random);
      if (!anew) continue;
      const other = Deal.restore(RULES, seat, anew, moves);
      assert.deepEqual(other.tally(), tally, how);
      other.free();
      assertTrue({ tally, view, taken }, handsOf(anew, seat, moves), `${how}, dealt anew`);
      worlds += 1;
      partners += Number(view.game.kind === 'ruf' && anew.indexOf(view.game.suit * 8 + SAU) >> 3 !== dealt.indexOf(view.game.suit * 8 + SAU) >> 3);
    }
  }
  assert.ok(told > 5000 && worlds > 4000 && partners > 300, `${told} times, ${worlds} other deals, ${partners} of them with another partner`);
});

test('nothing certain is missing: in the last tricks what is told is all that every deal has in common', () => {
  let positions = 0, sure = 0;
  /** Every way to share these out. */
  const ways = (left, sizes) => {
    if (!left.length) return [[[], [], []]];
    const [card, ...others] = left;
    return sizes.flatMap((size, at) => (size ? ways(others, sizes.map((other, nth) => other - Number(nth === at))).map(way => way.map((hand, nth) => (nth === at ? [card, ...hand] : hand))) : []));
  };
  for (const { number, seat, deal, view } of played(160, 1000)) {
    const tally = deal.tally();
    if (!tally || tally.out.length > 6 || !tally.out.length) continue;
    const { cards: dealt, moves } = deal.record(), hands = handsOf(dealt, seat, moves), how = `deal ${number} after ${moves}`;
    const worlds = ways(tally.out, OTHERS.map(place => hands[place].length)).filter(way => {
      const anew = [...dealt], left = way.map(hand => [...hand]);
      for (const at of dealt.keys()) { const place = ((at >> 3) - seat + 4) % 4; if (place && !moves.includes(dealt[at])) anew[at] = left[place - 1].pop(); }
      return fits(anew, seat, moves);
    });
    const { rows, who, sau } = outOf(tally, view), isTrump = card => view.trumps.includes(card);
    for (const { card, with: name } of rows.flatMap(({ cards }) => cards)) {
      const holders = OTHERS.filter(place => worlds.some(way => way[place - 1].includes(card)));
      assert.equal(name, holders.length === 1 ? NAMES[holders[0]] : '', `${cardName(card)}, ${how}`);
      sure += Number(name !== '');
    }
    for (const { suit, has } of who) assert.deepEqual(has, OTHERS.map(place => {
      const times = worlds.filter(way => way[place - 1].some(card => (suit === null ? isTrump(card) : card >> 3 === suit && !isTrump(card)))).length;
      return times === 0 ? 'free' : times === worlds.length ? 'has' : 'may';
    }), `${suit}, ${how}`);
    if (sau) { const holders = OTHERS.filter(place => worlds.some(way => way[place - 1].includes(view.game.suit * 8 + SAU))); assert.deepEqual(tally.sau, holders, how); }
    positions += 1;
  }
  assert.ok(positions > 800 && sure > 500, `${positions} positions, ${sure} cards`);
});

test('what the line says of a lifted card is so however the trick goes on, in the deal as it is and in others', () => {
  /** Every way in which the trick can end, as who takes it by place and with which cards. */
  function ends(dealt, seat, moves, tricks) {
    const deal = Deal.restore(RULES, seat, dealt, moves);
    try {
      const view = deal.view();
      if (sum(view.won) > tricks) return [view.last];
      const { mask } = deal.question(), open = view.phase === 'play' ? [...mask.keys()].filter(move => mask[move]) : [NO];
      return open.flatMap(move => ends(dealt, seat, [...moves, move], tricks));
    } finally { deal.free(); }
  }
  const said = {}, abouts = {};
  for (const { number, seat, deal, view } of played(260, 3000)) {
    const choices = deal.choices(), tricks = sum(view.won);
    if (!deal.tally() || !choices.length || tricks < 3 && number % 8 || tricks === 0) continue;
    const { cards: dealt, moves } = deal.record(), random = chance(moves.length + number), worlds = [dealt, dealtAnew({ cards: dealt, moves }, seat, random)].filter(Boolean);
    for (const card of choices) {
      const facts = deal.facts(card, true), words = liftedDoes(card, facts), what = words.split(': ')[1], { trumps, game, declarer, trick } = view;
      said[what.replace(/Resi|Sepp|Toni/, 'X').replace(/\d/, 'n')] = (said[what.replace(/Resi|Sepp|Toni/, 'X').replace(/\d/, 'n')] ?? 0) + 1;
      const kind = `${facts.about}${facts.who.length === 1 ? ' one' : facts.who.length ? ' some' : ''}`;
      abouts[kind] = (abouts[kind] ?? 0) + 1;
      for (const world of worlds) {
        const hands = handsOf(world, seat, moves), sau = game.kind === 'ruf' ? game.suit * 8 + SAU : null, partner = sau === null ? null : ((world.indexOf(sau) >> 3) - seat + 4) % 4;
        const isMine = place => [declarer, partner].includes(place) === [declarer, partner].includes(0), all = ends(world, seat, [...moves, card], tricks), how = `${words}, deal ${number} after ${moves}`;
        const higher = other => trumps.includes(other) && (!trumps.includes(card) || trumps.indexOf(other) < trumps.indexOf(card)), [, name] = /^(\w+) kann/.exec(what) ?? [];
        if (['Stich sicher', 'gehört euch'].includes(what)) assert.ok(all.every(({ best }) => isMine(best)), how);
        else if (what === 'sticht nicht') assert.ok(all.every(({ best }) => best !== 0), how);
        else if (/kann drüber/.test(what)) assert.ok(all.every(({ best }) => isMine(best) || best === NAMES.indexOf(name)), how);
        else if (name && facts.about === 'top') assert.ok(all.every(({ best }) => isMine(best) || best === NAMES.indexOf(name)), how);
        else if (name && /kann stechen/.test(what)) assert.ok(!hands[NAMES.indexOf(name)].some(other => other >> 3 === card >> 3 && !trumps.includes(other)), how);
        else if (/höhere/.test(what)) assert.equal(Number(what.split(' ')[0]), hands.slice(1).flat().filter(higher).length, how);
        else if (/^(Sau|Zehn|König|Ober) noch draußen/.test(what)) assert.ok(hands.slice(1).flat().some(other => other >> 3 === card >> 3 && cardName(other).endsWith(what.split(' ')[0]) && other > card), how);
        else if (/Sau/.test(what)) assert.ok(all.every(({ best, cards }) => cards.includes(sau) && (!trick || best !== 0 && !isMine(cards.indexOf(sau)))), how);
        else if (what === 'schon euer Stich') assert.ok(trick !== null && isMine(trick.best) && all.every(({ best }) => isMine(best)), how);
      }
    }
  }
  // Whoever goes over his own partner while somebody can still go over that is not told that the trick is his.
  for (const [kind, least] of Object.entries({ robs: 20, 'robs one': 5, 'robs some': 5, 'top one': 5, comes: 5 })) assert.ok(abouts[kind] >= least, `${kind}: ${JSON.stringify(abouts)}`);
  for (const what of ['Stich sicher', 'gehört euch', 'sticht nicht', 'X kann drüber', 'noch nicht sicher', 'n höhere draußen', 'schon euer Stich', 'Sau noch draußen', 'X kann stechen']) assert.ok(said[what] >= 3, `${what}: ${JSON.stringify(said)}`);
});

test('what becomes certain is told once, as it does, and all of it stands at the names from then on', () => {
  const told = {};
  let before = null, last = -1, known = [];
  for (const { number, seat, deal, view } of played(450, 5000)) {
    const tally = deal.tally(), { cards: dealt, moves } = deal.record(), hands = handsOf(dealt, seat, moves), how = `deal ${number} after ${moves}`;
    if (number !== last) { before = null; known = []; last = number; }
    const news = newsOf(before, tally, view), of = suit => card => (suit === null ? view.trumps.includes(card) : card >> 3 === suit && !view.trumps.includes(card));
    for (const one of news) {
      const words = newsOut(one);
      assert.ok(!known.includes(words), `${words} once more, ${how}`);
      known.push(words);
      told[one.what] = (told[one.what] ?? 0) + 1;
      if (one.what === 'sau') assert.ok(hands[one.place].includes(one.suit * 8 + SAU), `${words}, ${how}`);
      else assert.ok((one.what === 'gone' ? OTHERS : one.places).every(place => !hands[place].some(of(one.suit))), `${words}, ${how}`);
    }
    if (tally) for (const place of OTHERS) {
      // Nobody has more signs than there are suits without the one that he follows last, and none that was there goes again.
      assert.ok(tally.free[place].length <= tally.sorts.length - 1 && (before?.free[place] ?? []).every(suit => tally.free[place].includes(suit)), how);
      const isNew = before && tally.left[0] > 1 && tally.free[place].some(suit => !before.free[place].includes(suit) && tally.sorts.find(sort => sort.suit === suit).out.length);
      if (isNew) assert.ok(news.some(one => one.what === 'free' && one.places.includes(place)), how);
    }
    // With a single card left there is nothing to be decided, and nothing is told.
    if (tally?.left[0] === 1) assert.deepEqual(news, []);
    before = tally;
  }
  assert.ok(told.free > 700 && told.gone > 300 && told.sau > 15, JSON.stringify(told));
});

const picture = name => counts(name, { Deal }), at = name => { const { picture: { fields, line, seats } } = picture(name); return { fields, line, free: seats.map(({ free }) => free?.suits ?? []) }; };
test('the fields say of each kind of game what one counts there, and of the called Sau who can have her', () => {
  const rows = ({ rows }) => rows.map(({ slots }) => slots.map(({ card, isOut }) => (isOut ? card : '·')));
  const third = at('tally');
  assert.deepEqual([third.fields.trumps, third.fields.augen, third.fields.brief, third.fields.sau], ['Trumpf 4', ['Ihr 17, fehlen 43', 'sie 21, fehlen 40'], 'Ihr 17 : 21', null]);
  assert.deepEqual(rows(third.fields), [['·', '·', '·', 28], [3, '·', 19, '·'], ['·', '·', '·', 18, '·', '·']], 'the Schellen-Ober is the last one, and so on, in the order of their strength');
  assert.deepEqual(third.fields.suits.map(({ out }) => out), [6, 2, 4]);
  assert.deepEqual(third.free, [[], [], [], [null]], 'Toni has thrown a Zehn on trump');
  assert.deepEqual([at('tally-unknown').fields.augen, at('tally-unknown').fields.sau, at('tally-unknown').fields.brief], [['Du 5, Resi 0', 'Sepp 18, Toni 0'], ['Schellen-Sau:', 'Resi oder Toni'], 'Du 5']);
  assert.deepEqual([at('tally-sau').fields.sau, at('tally-sau').fields.augen], [['Eichel-Sau:', 'hat Resi'], ['Ihr 0, fehlen 60', 'sie 0, fehlen 61']], 'once nobody else can have her the sides are known');
  assert.deepEqual([at('tally-solo').fields.augen, at('tally-solo').fields.suits.map(({ suit }) => suit), at('tally-solo').fields.rows.length], [['Ihr 0, fehlen 60', 'Resi 21, fehlen 40'], [0, 1, 2], 3]);
  assert.deepEqual([at('tally-yours').fields.augen, at('tally-yours').fields.sau], [['Du 24, fehlen 37', 'sie 0, fehlen 60'], null]);
  // In a Wenz the four Unter are all the trumps there are, and there are four plain suits.
  assert.deepEqual([rows(at('tally-wenz').fields), at('tally-wenz').fields.suits.length], [[['·', 11, '·', 27]], 4]);
  assert.deepEqual(at('tally-won').fields.augen, ['Ihr 18, fehlen 12', 'Sepp 63 ✓'], 'once it is won there is Schneider to be counted to');
  assert.equal(at('tally-news').line, 'Toni hat keinen Trumpf mehr');
  assert.deepEqual([at('tally-lifted').line, at('tally-open').line, at('tally-comes').line], ['Herz-Ober: Stich sicher', 'Gras-Unter: Resi kann drüber', 'Eichel-Sieben: die Sau muss kommen'], 'Resi has to bring the Eichel-Sau, though the trick is still yours');
  // A Tout is about tricks alone.
  const tout = Deal.restore(RULES, 0, [...cards('EO GO HO SO EU GU HU HA'), ...cards('SU H10 HK H9 E7 E8 E9 G7'), ...cards('H8 H7 EK E10 EA G8 G9 GK'), ...cards('G10 GA S7 S8 S9 SK S10 SA')], [33, NO, NO, NO, 55, NO, NO, NO, NO, ...cards('EO'), NO, NO, NO, NO, ...cards('SU H8 G10 GO')]);
  const { augen, brief, trumps } = fieldsOf(tout.tally(), tout.view());
  assert.deepEqual([augen, brief, trumps, outOf(tout.tally(), tout.view()).augen], [[], '', 'Trumpf 4', []]);
});

test('the fields are there from the first card on whenever nothing is asked, and not a trace of them while you do not count', () => {
  let there = 0, asked = 0;
  for (const { deal, view } of played(60, 7000)) {
    const choices = deal.choices(), tally = deal.tally(), stage = view.phase === 'over' ? 'full' : view.game ? 'play' : 'say';
    const state = { stage, view, choices, bill: null, deal: 1, totals: [0, 0, 0, 0], window: null, stands: false, anew: false, at: 1 };
    const held = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false, tally, news: null, does: null, guess: null };
    const on = show(state, held, { tips: 'aus', shares: false, tally: true, offered: 3, offeredIn: null }), off = show(state, held, { tips: 'aus', shares: false, tally: false, offered: 3, offeredIn: null });
    assert.equal(on.fields !== null, tally !== null && stage !== 'say');
    if (choices.includes(KONTRA)) { assert.equal(on.fields, null); asked += 1; }
    there += Number(on.fields !== null);
    // Whatever is known, nothing of it is shown to whoever has not chosen it.
    assert.deepEqual(off, show(state, { ...held, tally: null }, { tips: 'aus', shares: false, tally: false, offered: 3, offeredIn: null }));
    assert.ok(off.fields === null && !off.help && off.seats.every(seat => !('free' in seat)));
    // And whoever has sees nothing else change but the fields, what stands at the names, and the word under the menu.
    const { fields: _, help, seats, ...more } = on, { fields: __, help: ___, seats: before, ...less } = off;
    assert.deepEqual([help, more, seats.map(({ free: _, ...seat }) => seat)], [true, less, before]);
  }
  assert.ok(there > 1000 && asked > 20, `${there} there, ${asked} asked`);
});

test('the KI is told of what is open alone: the called Sau first, then trumps, Sauen, Zehner and Könige, and no more than six', () => {
  const { state: { view }, held: { tally } } = picture('tally-unknown'), even = [0, 1, 2].map(() => Array(32).fill(1 / 3)), sure = [0, 1, 2].map(row => Array(32).fill(row === 1 ? .8 : .1));
  assert.deepEqual(guessesOf(even, tally, view), [], 'that anybody may have a card is no guess');
  assert.deepEqual(guessesOf(sure, tally, view).map(({ card }) => cardName(card)), ['Schellen-Sau', 'Gras-Unter', 'Schellen-Unter', 'Herz-Sau', 'Herz-König', 'Eichel-Sau']);
  // What is certain is not asked about.
  const late = picture('tally-late');
  assert.deepEqual(guessesOf(sure, late.held.tally, late.state.view), []);
  const known = picture('tally-sau');
  assert.ok(!guessesOf(sure, known.held.tally, known.state.view).some(({ card }) => card === 7), 'everybody knows who has the Eichel-Sau');
});

test('every state has a picture', () => {
  const all = Object.values(COUNTED), missing = new Set(all.map(({ held: { guess } }) => guess?.missing).filter(Boolean));
  assert.deepEqual([...missing].toSorted(), ['failed', 'loading', 'turn']);
  assert.deepEqual([...new Set(all.map(({ held: { guess } }) => guess?.state).filter(Boolean))].toSorted(), ['asked', 'none', 'there']);
  const kinds = Object.keys(COUNTED).map(name => picture(name)).filter(({ held }) => !held.sheet).map(({ picture: { fields }, state: { view, stage } }) => [view.game.kind, stage, fields.sau?.[1].split(' ').length ?? 0]);
  for (const [at, wanted] of [['ruf', 'wenz', 'solo'], ['play', 'full'], [0, 2, 3]].entries()) for (const one of wanted) assert.ok(kinds.some(kind => kind[at] === one), String(one));
  assert.ok(loose(picture('tally').picture.fields.spoken[0]).startsWith('Noch draußen: 4 Trümpfe: Schellen-Ober'));
});
