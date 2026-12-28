/** The real table: whatever is played at one can be told from every seat, with as few taps as it takes, taken back, put right, and found again. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { toldOf } from '../src/lib/real.js';
import { TABLE_KEY } from '../src/lib/real-table.js';
import { RULES } from '../src/lib/settings.js';
import { price, Real } from '../src/wasm/schafkopf.js';
import { card, cards } from './fixtures/cards.js';
import { clockFor } from './fixtures/clock.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { deals, sitDownAt, tellAll, tellRest } from './fixtures/real-game.js';
import { browser } from './fixtures/storage.js';

const NO = 32, YES = 33, RUF_GRAS = 35, WENZ = 37, KONTRA = 57;
/** A state without the number that is another one every time. */
const plain = ({ at: _, mine, ...state }) => ({ ...state, mine: mine.map(({ about, state: { at: _, ...rest } }) => ({ about, ...rest })) });
const sorted = list => list.toSorted((a, b) => a - b), isPlayed = ({ entries }) => entries.length > 6;

test('whatever is played can be told from each of the four seats, with the bill that the engine pays in the end', async () => {
  const seen = {}, count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  for (const deal of deals(160)) {
    const { number, seat, cards, moves, hand } = deal, page = sitDownAt(browser().window()), where = `deal ${number} from seat ${seat}`;
    await tellAll(page, deal, ({ view, asks, tricks }) => {
      count(asks.what);
      for (const { word } of asks.asides) count(`says ${word}`);
      // Before it is known who plays the table stands as it was told, and else as it does if nobody has said any more.
      if (asks.what !== 'plays') assert.equal(view.turn, asks.place, where);
      assert.deepEqual(sorted(view.hand), sorted(hand.filter(card => !tricks.some(({ cards }) => cards[0]?.card === card))), where);
    });
    const whole = Deal.restore(RULES, seat, cards, moves), bill = whole.bill(), { game } = whole.view();
    if (!bill) {
      assert.deepEqual([page.state.stage, page.state.deal, page.state.dealer, page.state.hand, page.state.news], ['hand', 2, (4 - seat) % 4, [], { what: 'thrown' }], where);
      count('thrown');
    } else {
      const { stage, bill: { paid, value }, view, tricks } = page.state;
      assert.deepEqual([stage, paid, value, view], ['over', bill.paid, bill.value, whole.view()], where);
      assert.deepEqual(tricks.map(({ cards, led, best }) => ({ cards: cards.map(one => one.card), led, best })), bill.all.map(({ cards, led, best }) => ({ cards, led, best })), where);
      const told = toldOf(bill, game);
      assert.deepEqual(price(RULES, told).price, { won: bill.won, parts: bill.parts, value: bill.value, paid: bill.paid }, `${where}: the evening counts the same`);
      count(game.kind);
      if (game.tout) count('as a Tout');
      page.table.next(true);
      assert.deepEqual([page.evening.state.totals, page.evening.state.last.told, page.state.stage, page.state.deal, page.state.dealer], [bill.paid, told, 'hand', 2, (4 - seat) % 4], where);
    }
    whole.free();
    page.table.dispose();
  }
  for (const [what, least] of [['plays', 600], ['game', 400], ['card', 9000], ['says sie', 50], ['says higher', 300], ['says kontra', 600], ['says re', 200], ['says tout', 20], ['thrown', 100], ['ruf', 200], ['wenz', 20], ['solo', 80], ['sie', 12],
    ['as a Tout', 20]]) assert.ok(seen[what] >= least, `${what}: ${JSON.stringify(seen)}`);
});

test('nobody is asked what can only have been one thing, nor what is nearly always the same, and no answer takes a tap more than it has to', async t => {
  const sums = { hand: 0, words: 0, own: 0, others: 0 }, most = { words: 0, own: 0, others: 0 }, played = deals(100).filter(isPlayed);
  let single = 0;
  for (const deal of played) {
    const { seat, entries, hand } = deal, page = sitDownAt(browser().window());
    const taps = { hand: 8, ...await tellAll(page, deal, ({ asks }) => { if (asks.what !== 'plays') assert.ok(asks.open.length > 1, 'there is something to choose'); }) };
    // What nobody had to tell was a card that could be no other.
    const real = Real.begin(RULES, seat, hand), forced = { own: 0, others: 0 };
    for (const entry of entries) {
      if (entry.move < NO && real.open().length === 1) forced[entry.place === 0 ? 'own' : 'others'] += 1;
      assert.equal(real.play(entry), null);
    }
    real.free();
    assert.deepEqual([taps.own + forced.own, taps.others + forced.others], [8, 24]);
    single += forced.own + forced.others;
    // Of the words two are told in any case, who plays and what; and any other takes a second tap at most, for who has said it.
    const loud = entries.filter(({ move }) => move > NO).length;
    assert.ok(taps.words >= loud && taps.words <= 2 * loud - 2, `${taps.words} taps for ${loud} words`);
    for (const part of Object.keys(sums)) sums[part] += taps[part];
    for (const part of Object.keys(most)) most[part] = Math.max(most[part], taps[part]);
    page.table.dispose();
  }
  const mean = Object.fromEntries(Object.entries(sums).map(([part, sum]) => [part, (sum / played.length).toFixed(1)]));
  t.diagnostic(`${played.length} deals, taps in each on average: ${JSON.stringify(mean)}, at most ${JSON.stringify(most)}; ${(single / played.length).toFixed(1)} cards came by themselves`);
  assert.ok(single / played.length > 3);
});

test('"Zurück" takes back one answer after another, to the first card of the hand, and a page that is loaded again goes on from any of them', async () => {
  let answers = 0;
  for (const deal of deals(40, 200).filter(({ number, seat }) => number % 4 === seat)) {
    const storage = browser().window(), page = sitDownAt(storage), states = [], where = `deal ${deal.number}`;
    page.table.deals(3 - deal.seat);
    const keep = state => { states.push(plain(state)); };
    keep(page.state);
    for (const card of deal.hand) { page.table.tap(card); keep(page.state); }
    states.pop();
    await tellRest(page, deal, keep);
    // In the end there is the bill, or after a deal that was thrown in the next one, from which one comes back to the question who plays.
    if (page.state.stage === 'over') keep(page.state);
    else page.table.back();
    answers += states.length;
    for (let at = states.length - 1; at >= 0; at--) {
      const again = sitDownAt(storage);
      assert.deepEqual([plain(page.state), plain(again.state)], [states[at], states[at]], `${where}, answer ${at}`);
      again.table.dispose();
      page.table.back();
    }
    assert.deepEqual([page.state.stage, page.state.hand, page.state.canGoBack], ['hand', [], false], 'and there is nothing before that');
    page.table.dispose();
  }
  assert.ok(answers > 1000, `${answers} answers`);
});

test('a card that was told wrongly is put right wherever it lies, with all that came after it, and says so if two have changed places', async () => {
  const seen = { changed: 0, swapped: 0, refused: 0 }, random = chance(5), pick = list => list[Math.floor(random() * list.length)];
  for (const deal of deals(80, 300).filter(isPlayed)) {
    const page = sitDownAt(browser().window()), where = `deal ${deal.number} from seat ${deal.seat}`;
    let left = 3 + Math.floor(random() * 25);
    // Somewhere in the middle of it, or at its end.
    await tellAll(page, deal, () => { if (!left--) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
    const right = plain(page.state), before = page.kept.dealt, told = page.told.flatMap(({ place, move }, at) => (move < NO ? [{ place, at, was: move }] : []));
    for (let tries = 0; tries < 6 && told.length; tries++) {
      const { place, at, was } = pick(told);
      page.table.change(at);
      const { change } = page.state;
      assert.deepEqual([change.at, change.place, change.was, change.about, change.open.some(({ move }) => move === was)], [at, place, was, 'card', false], where);
      // What is dark cannot be it, however it is tried.
      const dark = pick(Array.from({ length: NO }, (_, move) => move).filter(card => card !== was && !change.open.some(({ move }) => move === card)));
      if (dark !== undefined) { page.table.tap(dark); assert.deepEqual([page.state.news?.what, page.state.change], ['refused', change], `${where}: ${dark} for ${was} at ${at}`); }
      if (!change.open.length) { page.table.back(); continue; }
      const { move: other } = pick(change.open);
      page.table.tap(other);
      const { news } = page.state;
      seen[news.what] += 1;
      if (news.what === 'refused') {
        // Nothing has changed, and another card can be tried.
        assert.deepEqual([page.kept.dealt, page.state.change], [before, change], where);
        page.table.back();
        assert.deepEqual(plain(page.state), right, where);
        continue;
      }
      assert.deepEqual([news.what === 'swapped', page.state.change], [told.some(one => one.was === other), null], where);
      if (news.what === 'swapped') assert.deepEqual(news.cards, [was, other]);
      assert.equal(page.told[at].move, other, where);
      page.table.change(at);
      page.table.tap(was);
      assert.deepEqual([plain({ ...page.state, news: null }), page.kept.dealt], [right, before], where);
    }
    page.table.dispose();
  }
  for (const what of Object.keys(seen)) assert.ok(seen[what] > 40, JSON.stringify(seen));
});

test('a wrong card in your own hand is put right at any time, with what was played of it, and so is the game', async () => {
  const seen = { changed: 0, swapped: 0, refused: 0 }, random = chance(9), pick = list => list[Math.floor(random() * list.length)];
  let games = 0;
  for (const deal of deals(80, 400).filter(isPlayed)) {
    const page = sitDownAt(browser().window()), where = `deal ${deal.number} from seat ${deal.seat}`;
    let left = Math.floor(random() * 28);
    await tellAll(page, deal, () => { if (!left--) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
    const right = plain(page.state), before = page.kept.dealt;
    for (let tries = 0; tries < 6; tries++) {
      const was = pick(deal.hand);
      page.table.changeOwn(was);
      const { change } = page.state;
      assert.deepEqual([change.at, change.was, change.open], [null, was, Array.from({ length: 32 }, (_, move) => ({ place: 0, move })).filter(({ move }) => !deal.hand.includes(move))]);
      const { move: other } = pick(change.open);
      page.table.tap(other);
      const { news } = page.state;
      seen[news.what] += 1;
      if (news.what === 'refused') { page.table.back(); assert.deepEqual([plain(page.state), page.kept.dealt], [right, before], where); continue; }
      assert.deepEqual(sorted(page.kept.dealt.hand), sorted([...deal.hand.filter(one => one !== was), other]), where);
      assert.ok(!page.told.some(({ place, move }) => place === 0 && move === was || place !== 0 && move === other), where);
      page.table.changeOwn(other);
      page.table.tap(was);
      assert.deepEqual([plain({ ...page.state, news: null }), page.kept.dealt], [right, before], where);
    }
    // The game that was named, if it can have been another one with these cards.
    if (right.game !== null) {
      page.table.change(right.game);
      const { change: { open, was, place } } = page.state;
      if (open.length) {
        const { move: other } = pick(open);
        page.table.tell({ place, move: other });
        if (page.state.news.what === 'changed') {
          assert.equal(page.told[right.game].move, other, where);
          page.table.change(page.state.game);
          page.table.tell({ place, move: was });
          games += 1;
        } else page.table.back();
      } else page.table.back();
      assert.deepEqual([plain({ ...page.state, news: null }), page.kept.dealt], [right, before], where);
    }
    page.table.dispose();
  }
  for (const what of Object.keys(seen)) assert.ok(seen[what] > 40, JSON.stringify(seen));
  assert.ok(games > 10, `${games} other games`);
});

test('of two cards that were told the wrong way round the right one is light from either of them', async () => {
  let count = 0;
  for (const deal of deals(20, 700).filter(isPlayed)) {
    const page = sitDownAt(browser().window());
    await tellAll(page, deal);
    const right = page.kept.dealt, told = page.told.flatMap(({ place, move }, at) => (move < NO && place ? [{ at, move }] : []));
    for (const [index, one] of told.slice(0, -1).entries()) {
      const other = told[index + 1];
      page.table.change(one.at);
      page.table.tap(other.move);
      if (page.state.news.what !== 'swapped') { page.table.back(); continue; }
      page.table.change(other.at);
      assert.ok(page.state.change.open.some(({ move }) => move === other.move), `deal ${deal.number} from seat ${deal.seat}, entry ${other.at}`);
      page.table.tap(other.move);
      assert.deepEqual(page.kept.dealt, right);
      count += 1;
    }
    page.table.dispose();
  }
  assert.ok(count > 100, `${count}`);
});

test('whoever was taken to play by mistake is put right with the game he named, and no card has to be told again', async () => {
  const seen = { changed: 0, refused: 0 };
  let yours = 0, among = 0;
  for (const deal of deals(80, 800).filter(isPlayed)) {
    const page = sitDownAt(browser().window()), where = `deal ${deal.number} from seat ${deal.seat}`;
    let left = 3 + deal.number % 25;
    await tellAll(page, deal, () => { if (!left--) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
    const { plays, game } = page.state;
    if (!plays) { page.table.dispose(); continue; }
    const right = plain(page.state), before = page.kept.dealt, heard = entries => entries.filter(({ move }) => move !== NO), rest = heard(page.told.slice(game + 1)), named = page.told[game].move;
    const isAlone = page.told.slice(0, game).filter(({ move }) => move === YES).length === 1;
    assert.deepEqual([page.told[plays.at], plays.place], [{ place: right.view.declarer, move: YES }, right.view.declarer], where);
    for (const place of [0, 1, 2, 3].filter(place => place !== plays.place)) {
      page.table.change(plays.at);
      assert.deepEqual([page.state.change.about, page.state.change.open.map(({ place }) => place)], ['plays', [0, 1, 2, 3].filter(place => place !== plays.place)]);
      page.table.tell({ place, move: YES });
      const { news } = page.state;
      seen[news.what] += 1;
      if (news.what === 'refused') { page.table.back(); assert.deepEqual([plain(page.state), page.kept.dealt], [right, before], where); continue; }
      const now = page.state;
      assert.deepEqual([now.plays.place, now.view.declarer, page.told[now.game], heard(page.told.slice(now.game + 1))], [place, place, { place, move: named }, rest], where);
      yours += place === 0;
      among += !isAlone;
      // It is a deal like any other, also for a page that is loaded again, and back again it is the first one.
      assert.deepEqual(plain(sitDownAt(page.storage).state), plain({ ...now, news: null }), where);
      page.table.change(now.plays.at);
      page.table.tell({ place: plays.place, move: YES });
      assert.deepEqual([page.state.news.what, page.state.view.declarer, heard(page.told.slice(page.state.game + 1))], ['changed', plays.place, rest], where);
      if (isAlone) assert.deepEqual([plain({ ...page.state, news: null }), page.kept.dealt], [right, before], where);
      else page.table.dispose();
      if (!isAlone) break;
    }
    page.table.dispose();
  }
  assert.ok(seen.changed > 60 && seen.refused > 60 && yours > 5 && among > 0, JSON.stringify([seen, yours, among]));
});

test('of another player who cannot have named this game it is said why, and in which trick he shows it', () => {
  const page = told(browser().window(), 0, HAND, ...LINKS, 'GO', 'H7', 'HA', 'EO', 'G10', 'G8', 'GA', 'G9'), { at } = page.state.plays;
  page.table.change(at);
  // The one opposite has laid the Gras-Sau himself, and nobody calls his own.
  page.table.tell({ place: 2, move: YES });
  assert.deepEqual([page.state.news, page.state.change.about], [{ what: 'refused', refused: { at: 13, place: 2, reason: 'own', suit: 1 }, trick: 2, isNaming: false }, 'plays']);
  page.table.tell({ place: 3, move: YES });
  assert.deepEqual([page.state.news, page.state.view.declarer, page.state.tricks[0].cards.map(one => one.card)], [{ what: 'changed' }, 3, cards('EO GO H7 HA')]);
  // You without a card of her suit could not have called her, and it is said of the naming, though a game stands there.
  const other = told(browser().window(), 0, cards('EO HO GU SU H10 H8 E10 S9'), ...LINKS, 'GO');
  other.table.change(other.state.plays.at);
  other.table.tell({ place: 0, move: YES });
  assert.deepEqual([other.state.news.refused.reason, other.state.news.trick, other.state.news.isNaming, other.state.view.declarer], ['missing', null, true, 1]);
});

test('a card of yours that the page has played by itself is another one if your hand is', () => {
  // You have tapped the Eichel-Sau in place of the Herz-Sau: Eichel is led, and she lies there at once.
  const page = told(browser().window(), 0, cards('EO HO GU SU H8 G10 S9 EA'), ...LINKS, 'E9', 'E8', 'E7'), before = page.told, { cards: lying } = page.state.tricks[0];
  assert.deepEqual([lying[0], asked(page).slice(0, 3)], [{ card: card('EA'), at: null }, ['asks', 'card', 0]]);
  page.table.change(lying[0].at, lying[0].card);
  assert.deepEqual([page.state.change.at, page.state.change.was], [null, card('EA')]);
  page.table.tap(card('HA'));
  // All that the others have laid stays, and it is your turn.
  assert.deepEqual([page.state.news, page.told, asked(page).slice(0, 3), page.state.tricks.length, page.state.view.hand.includes(card('HA'))], [{ what: 'changed' }, before, ['asks', 'card', 0], 1, true]);
  assert.equal(page.state.tricks[0].cards[0], null);
});

test('Kontra and Re are put right as cards are, also where nobody was to have said them, and no card has to be told again', async () => {
  const seen = { changed: 0, refused: 0 }, words = { kontra: 0, re: 0, nobody: 0 }, random = chance(13), pick = list => list[Math.floor(random() * list.length)];
  for (const deal of deals(60, 500).filter(isPlayed)) {
    const page = sitDownAt(browser().window()), where = `deal ${deal.number} from seat ${deal.seat}`, cardsOf = () => page.told.filter(({ move }) => move < NO);
    let left = 6 + Math.floor(random() * 22);
    await tellAll(page, deal, () => { if (!left--) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
    const right = plain(page.state), before = page.kept.dealt, cards = cardsOf(), stake = right.view.stake;
    for (const about of random() < .5 ? ['kontra', 're'] : ['re', 'kontra']) {
      const word = page.state[about];
      if (!word) continue;
      page.table.change(word.at);
      const { change } = page.state;
      assert.deepEqual([change.about, change.place, change.open.some(({ place }) => place === word.place)], [about, word.place, false], where);
      if (!change.open.length) { page.table.back(); continue; }
      const other = pick(change.open);
      page.table.tell(other);
      const { news } = page.state;
      seen[news.what] += 1;
      if (news.what === 'refused') { page.table.back(); assert.deepEqual([plain(page.state), page.kept.dealt], [right, before], where); continue; }
      words[other.place === null ? 'nobody' : about] += 1;
      assert.deepEqual([page.state[about].place, cardsOf(), page.state.view.stake], [other.place, cards, word.place === null ? 2 * stake : other.place === null ? stake / 2 : stake], where);
      page.table.change(page.state[about].at);
      page.table.tell({ place: word.place, move: word.place === null ? NO : KONTRA });
      // With a Kontra goes who said Re to it, unless that is the one which was put right.
      if (page.state.news.what === 'changed') assert.deepEqual([cardsOf(), page.state.view.stake, page.kept.dealt.answers.length], [cards, stake, before.answers.length], where);
      break;
    }
    page.table.dispose();
  }
  for (const [what, least] of [[seen.changed, 60], [words.kontra, 20], [words.re, 5], [words.nobody, 5]]) assert.ok(what >= least, JSON.stringify([seen, words]));
});

/** You deal and have this hand. The one on the left plays with the Gras-Sau and leads her suit's trumps. */
const HAND = cards('EO HO GU SU H10 H8 G10 S9'), by = (place, name) => ({ place, move: card(name) });
/** A table at which this has been told, tap by tap: words as entries, and cards by their names. */
function told(storage, dealer, hand, ...taps) {
  const page = sitDownAt(storage);
  if (dealer !== null) page.table.deals(dealer);
  for (const card of hand) page.table.tap(card);
  for (const tap of taps) if (typeof tap === 'string') page.table.tap(card(tap)); else page.table.tell(tap);
  return page;
}
const LINKS = [{ place: 1, move: YES }, { place: 1, move: RUF_GRAS }];
const asked = ({ state: { stage, asks } }) => [stage, asks?.what, asks?.place, asks?.asides.map(({ word, open }) => `${word} ${open.map(({ place }) => place)}`)];

test('what is nearly always the same is taken to be so, and the word that says otherwise can be told beside the next question', () => {
  const page = told(browser().window(), 0, HAND);
  // Who plays is one question to all four, and what comes before is that nobody else did.
  assert.deepEqual([asked(page), page.state.asks.open], [['asks', 'plays', null, []], [1, 2, 3, 0].map(place => ({ place, move: YES }))]);
  page.table.tell({ place: 2, move: YES });
  assert.deepEqual([page.told, asked(page)], [[{ place: 1, move: NO }, { place: 2, move: YES }], ['asks', 'game', 2, ['higher 3,0']]]);
  // You play over him, and he gives way.
  page.table.tell({ place: 0, move: YES });
  assert.deepEqual([asked(page), page.state.asks.open.every(({ move }) => move >= WENZ)], [['asks', 'game', 0, ['higher 2']], true]);
  page.table.back();
  page.table.tell({ place: 2, move: RUF_GRAS });
  assert.deepEqual([asked(page), page.told.slice(2)], [['asks', 'card', 1, ['kontra 1,3,0']], [{ place: 3, move: NO }, { place: 0, move: NO }, { place: 2, move: RUF_GRAS }]]);
  page.table.tap(card('GO'));
  assert.deepEqual([asked(page), page.told.slice(5)], [['asks', 'card', 2, ['kontra 1,3,0']], [{ place: null, move: NO }, by(1, 'GO')]], 'and once more until the second card lies');
  page.table.tell({ place: 0, move: KONTRA });
  assert.deepEqual([asked(page), page.state.view.stake], [['asks', 'card', 2, ['re 1,2,3']], 2]);
  page.table.tap(card('H7'));
  assert.deepEqual([asked(page), page.state.view.stake], [['asks', 'card', 3, []], 2]);
  // Your own Solo, against which Kontra was said before the lead, may still become a Tout.
  const solo = told(browser().window(), 0, cards('EO GO HO SO EU H10 HK EA'), { place: 0, move: YES }, { place: 0, move: 45 }, { place: 3, move: KONTRA });
  assert.deepEqual([asked(solo), solo.state.mine.map(({ about }) => about)], [['asks', 'card', 1, ['re 0', 'tout 0']], ['re', 'tout']]);
  solo.table.tell({ place: 0, move: 55 });
  assert.deepEqual([asked(solo), solo.state.view.game.tout, solo.told.at(-2)], [['asks', 'card', 1, []], true, { place: null, move: NO }], 'and then nobody has said Re');
});

test('what is asked of you stands there with the deal as it is then: your word, your game and your card, and beside another question Kontra', () => {
  const mine = page => page.state.mine.map(({ about, state: { at, view: { phase }, choices } }) => [about, phase, choices.length, page.table.peek(at, seen => seen.question().mask.reduce((sum, is) => sum + is, 0))]);
  const page = told(browser().window(), 0, HAND);
  // You speak last, and whoever speaks before you is taken to have passed.
  assert.deepEqual([mine(page), page.state.mine[0].state.view.said.map(({ word }) => word)], [[['plays', 'say', 2, 2]], ['weiter', 'weiter', 'weiter']]);
  page.table.tell({ place: 0, move: YES });
  assert.deepEqual(mine(page), [['game', 'name', 10, 10]]);
  page.table.back();
  page.table.tell(LINKS[0]);
  assert.deepEqual([mine(page), page.state.mine[0].state.view.yes.word], [[['higher', 'say', 2, 2]], 'auch']);
  page.table.tell(LINKS[1]);
  assert.deepEqual(mine(page), [['kontra', 'kontra', 2, 2]]);
  for (const name of ['GO', 'H7', 'HA']) page.table.tap(card(name));
  assert.deepEqual([mine(page), asked(page)], [[['card', 'play', 6, 6]], ['asks', 'card', 0, []]]);
  const { at } = page.state.mine[0].state;
  page.table.tap(card('EO'));
  // You have the trick and lead to the next one.
  assert.deepEqual([mine(page), page.table.peek(at, () => 'there')], [[['card', 'play', 7, 7]], null], 'and of a question that is over nothing can be read');
  // As you lead, both are asked at once, your card first.
  const lead = told(null, 3, cards('EO HO GU SU H10 H8 G10 S9'), { place: 2, move: YES }, { place: 2, move: RUF_GRAS });
  assert.deepEqual(mine(lead), [['card', 'play', 8, 8], ['kontra', 'kontra', 10, 2]]);
});

test('a card that he cannot have is refused with the reason, and nothing changes', t => {
  const clock = clockFor(t), page = told(browser().window(), 0, HAND, ...LINKS, 'GO', 'H7', 'HA', 'EO', 'G10', 'G8', 'SK'), { at } = page.state, before = page.kept;
  // Nobody but the one on the right can have the called Sau, and so she lies there already; and he leads.
  assert.deepEqual([asked(page), page.state.tricks[1].cards.map(one => one && [one.card, one.at])], [['asks', 'card', 3, []], [[card('G10'), 11], [card('G8'), 12], [card('SK'), 13], [card('GA'), null]]]);
  for (const [name, reason] of [['HO', 'yours'], ['H7', 'fallen'], ['GA', 'fallen']]) {
    page.table.tap(card(name));
    assert.deepEqual([page.state.news, page.state.at], [{ what: 'refused', refused: { at: 15, place: 3, reason, suit: null }, trick: null }, at], name);
  }
  clock.pass(2999);
  assert.ok(page.state.news);
  clock.pass(1);
  assert.deepEqual([page.state.news, page.kept, clock.timers], [null, before, 0]);
  // One that lies there because it could be no other has been told by nobody, and so there is nothing to put right.
  page.table.change(page.state.tricks[1].cards[3].at);
  assert.deepEqual([page.state.news, page.state.change], [{ what: 'only' }, null]);
  // Another card may be what cannot have been then, and it is said in which trick that lies: he trumps in the second one, and is to have had no trump in the first.
  page.table.change(13);
  page.table.tap(card('H9'));
  page.table.change(8);
  page.table.tap(card('S7'));
  assert.deepEqual(page.state.news, { what: 'refused', refused: { at: 13, place: 2, reason: 'shown', suit: null }, trick: 2, isNaming: false });
});

test('a Sie is told with one word before the first one, your own by itself, and nobody plays it out', () => {
  const page = told(browser().window(), 2, cards('HA H10 HK EA E9 GK G7 SA')), sie = page.state.asks.asides.find(({ word }) => word === 'sie');
  assert.deepEqual(sorted(sie.open.map(({ place }) => place)), [1, 2, 3]);
  page.table.tell(sie.open[0]);
  const { stage, view, bill, tricks } = page.state, { place } = sie.open[0];
  assert.deepEqual([stage, view.declarer, bill.value, tricks], ['over', place, 520, []]);
  page.table.next(true);
  assert.deepEqual([page.evening.state.last.told.kind, page.evening.state.totals[place]], ['sie', 1560]);
  const own = told(browser().window(), 2, cards('EO GO HO SO EU GU HU SU'));
  assert.deepEqual([own.state.stage, own.state.bill.paid], ['over', [1560, -520, -520, -520]]);
  own.table.back();
  assert.deepEqual([own.state.stage, own.state.hand.length], ['hand', 7], 'and a wrong eighth card can be taken back there as well');
});

test('the eight cards go into the hand and out of it again, whoever deals can be told before or after them, and is another one in the next deal', () => {
  const page = told(browser().window(), null, HAND.slice(0, 7));
  page.table.tap(HAND[2]);
  assert.deepEqual([page.state.stage, page.state.hand], ['hand', [...HAND.slice(0, 2), ...HAND.slice(3, 7)]]);
  page.table.tap(HAND[2]);
  page.table.tap(HAND[7]);
  assert.deepEqual([page.state.stage, page.state.dealer, page.state.hand.length], ['hand', null, 8], 'nobody knows yet who deals');
  page.table.tap(card('E7'));
  assert.deepEqual([page.state.news, page.state.hand.length], [{ what: 'eight' }, 8]);
  page.table.deals(2);
  assert.deepEqual([page.state.stage, page.state.view.dealer], ['asks', 2]);
  // As long as nobody has said anything he can be another one.
  page.table.deals(3);
  assert.deepEqual([page.state.view.dealer, page.state.hand.length, page.state.news], [3, 8, { what: 'deals', place: 3 }]);
  page.table.nobody();
  assert.deepEqual([page.state.stage, page.state.deal, page.state.dealer], ['hand', 2, 0]);
  page.table.deals(1);
  assert.equal(page.state.dealer, 1);
});

/** A deal up to its bill. */
const WHOLE = deals(1, 200).find(({ seat }) => seat === 0);
async function untilOver(storage) {
  const page = sitDownAt(storage);
  await tellAll(page, WHOLE);
  assert.equal(page.state.stage, 'over');
  return page;
}

test('the bill goes into the evening once, and comes off it again with the way back', async t => {
  clockFor(t);
  const storage = browser().window(), page = await untilOver(storage), { bill: { paid } } = page.state, nought = [0, 0, 0, 0];
  page.table.next(true);
  assert.deepEqual([page.evening.state.totals, page.state.stage, page.state.canGoBack], [paid, 'hand', true]);
  page.table.back();
  assert.deepEqual([page.evening.state.totals, page.state.stage, page.state.news], [nought, 'over', { what: 'back' }]);
  // Loaded again in between it is the same.
  page.table.next(true);
  const again = sitDownAt(storage);
  again.table.back();
  assert.deepEqual([again.evening.state.totals, again.state.stage], [nought, 'over']);
  // Without being written down it touches no total, neither on nor back.
  again.table.next(false);
  assert.deepEqual([again.evening.state.totals, again.state.dealer, again.state.stage], [nought, (4 - WHOLE.seat) % 4, 'hand']);
  again.table.back();
  assert.deepEqual([again.evening.state.totals, again.state.stage, again.state.news], [nought, 'over', null]);
  // Somebody has taken the bill off on its own sheet meanwhile: then it can be written here anew, and the money of this deal is not lost.
  again.table.next(true);
  for (const takeOff of [() => again.evening.back(), () => again.evening.restart()]) {
    takeOff();
    again.table.back();
    assert.deepEqual([again.evening.state.totals, again.state.stage, again.state.news], [nought, 'over', null]);
    again.table.next(true);
    assert.deepEqual(again.evening.state.totals, paid);
  }
});

test('a game that is being told on the sheet of the bill stays there as another one is written down', async t => {
  clockFor(t);
  const page = await untilOver(browser().window());
  page.evening.tell('declarer', 2);
  page.evening.tell('kind', 'wenz');
  page.table.next(true);
  assert.deepEqual([page.evening.state.told.kind, page.evening.state.begun, page.evening.state.last.told], ['wenz', true, toldOf({ ...page.shown.findLast(({ bill }) => bill).bill }, page.shown.findLast(({ bill }) => bill).view.game)]);
  page.table.back();
  assert.deepEqual([page.evening.state.told.kind, page.evening.state.last], ['wenz', null]);
});

test('of two windows the one that is behind follows, and a tap that was meant for the older picture does nothing', () => {
  for (const isSlow of [false, true]) {
    const site = browser({ isSlow }), here = told(site.window(), 0, HAND, ...LINKS, 'GO'), there = sitDownAt(site.window());
    assert.deepEqual(plain(there.state), plain(here.state));
    there.table.tap(card('H7'));
    if (isSlow) {
      // It has not heard of that yet, and its tap would tell the same card twice, or another one in its place.
      here.table.tap(card('H9'));
      assert.deepEqual([here.told.at(-1), plain(here.state)], [by(2, 'H7'), plain(there.state)]);
    }
    site.deliver();
    assert.deepEqual(plain(here.state), plain(there.state), `slow: ${isSlow}`);
    here.table.tap(card('HA'));
    site.deliver();
    assert.deepEqual([there.told.at(-1), plain(there.state)], [by(3, 'HA'), plain(here.state)]);
  }
});

test('a store that is refused, taken away or full costs nobody the game on the screen, and it is kept again as soon as it can be', () => {
  const refuse = () => { throw new DOMException('refused', 'SecurityError'); };
  for (const storage of [null, { getItem: refuse, setItem: refuse }]) {
    const page = told(storage, 0, HAND, ...LINKS, 'GO', 'H7');
    assert.deepEqual([asked(page), page.state.isKept], [['asks', 'card', 3, []], false]);
    page.table.back();
    assert.deepEqual(asked(page), ['asks', 'card', 2, ['kontra 2,3,0']]);
  }
  const site = browser(), storage = site.window(), { getItem, setItem } = storage, page = told(storage, 0, HAND, ...LINKS);
  assert.equal(page.state.isKept, true);
  storage.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  page.table.tap(card('GO'));
  page.table.tap(card('H7'));
  assert.deepEqual([page.state.isKept, page.told.length, asked(page)], [false, 5, ['asks', 'card', 3, []]]);
  storage.getItem = refuse;
  page.table.tap(card('HA'));
  assert.deepEqual(asked(page), ['asks', 'card', 0, []]);
  Object.assign(storage, { getItem, setItem });
  page.table.tap(card('EO'));
  assert.deepEqual([page.state.isKept, plain(sitDownAt(storage).state)], [true, plain(page.state)]);
  // Whoever deletes what the browser has kept deletes no game that is being played.
  site.clear();
  assert.deepEqual(asked(page).slice(0, 3), ['asks', 'card', 0]);
  page.table.tap(card('G10'));
  assert.deepEqual(plain(sitDownAt(storage).state), plain(page.state));
});

test('of a broken record there is as much again as can have been, and the next tap mends it', () => {
  const site = browser(), storage = site.window(), whole = told(storage, 0, HAND, ...LINKS, 'GO', 'H7', 'HA').kept, open = record => {
    storage.setItem(TABLE_KEY, typeof record === 'string' ? record : JSON.stringify(record));
    return sitDownAt(storage);
  };
  const { dealt } = whole, first = plain(sitDownAt(browser().window()).state);
  for (const record of ['', '{', 'null', '7', '"x"', '[]', '{}', { ...whole, format: 0 }, { ...whole, format: '1' }, { ...whole, dealt: null }, ...[{ deal: 0 }, { deal: 1.5 }, { dealer: 4 }, { dealer: undefined }, { hand: null }, { hand: [...HAND, 0] }, { hand: [0, 0] }, { hand: [32] }, { hand: ['0'] }]
    .map(part => ({ ...whole, dealt: { ...dealt, ...part } }))]) {
    const page = open(record), what = JSON.stringify(record);
    assert.deepEqual(plain(page.state), first, what);
    page.table.deals(2);
    assert.deepEqual([page.state.isKept, page.kept.dealt.dealer], [true, 2], what);
  }
  // Of the answers all count that come before the first one that cannot have been.
  const good = dealt.answers.length;
  for (const [answers, left] of [[undefined, 0], ['none', 0], [[[]], 0], [[null, ...dealt.answers], 0], [[...dealt.answers.slice(0, 3), [{ place: 7, move: 3 }]], 3], [[...dealt.answers, [by(0, 'E7')]], good], [[...dealt.answers.slice(0, 2), [by(1, 'EO')], ...dealt.answers.slice(3)], 2],
    [[...dealt.answers, [{ place: 0, move: 99 }]], good], [[...dealt.answers, [{ move: 4 }]], good]]) {
    const page = open({ ...whole, dealt: { ...dealt, answers } });
    page.table.back();
    page.table.deals(0);
    assert.equal(page.kept.dealt.answers.length, Math.max(0, left - 1), JSON.stringify(answers));
  }
  // The deal before it costs only itself.
  const page = open({ ...whole, last: { ...dealt, hand: 'none' } });
  assert.deepEqual([asked(page), page.state.canGoBack], [['asks', 'card', 0, []], true]);
});

test('what a newer version has written is left alone, and the game goes on beside it', () => {
  const site = browser(), storage = site.window(), newer = JSON.stringify({ format: 2, table: 'in another way' });
  storage.setItem(TABLE_KEY, newer);
  const page = told(storage, 0, HAND, ...LINKS, 'GO');
  assert.deepEqual([asked(page).slice(0, 3), page.state.isKept, page.state.newer, storage.getItem(TABLE_KEY)], [['asks', 'card', 2], false, true, newer]);
  // It may be written while this page is open.
  const other = browser(), here = told(other.window(), 0, HAND, ...LINKS);
  assert.equal(here.state.newer, false);
  other.window().setItem(TABLE_KEY, newer);
  here.table.tap(card('GO'));
  assert.deepEqual([asked(here).slice(0, 3), here.state.newer, here.state.isKept, other.records.get(TABLE_KEY)], [['asks', 'card', 2], true, false, newer]);
});

test('whoever was at this table is there again as the page is opened anew, but not on another day', () => {
  const site = browser(), time = { now: 1e12 }, storage = site.window(), at = () => sitDownAt(storage, { time }).table.wasOpen;
  const page = sitDownAt(storage, { time });
  assert.deepEqual([page.table.wasOpen, site.records.size], [false, 0]);
  page.table.open(true);
  assert.equal(at(), true);
  page.table.deals(1);
  time.now += 11 * 3600_000;
  assert.equal(at(), true);
  time.now += 2 * 3600_000;
  assert.equal(at(), false);
  page.table.tap(3);
  assert.equal(at(), true, 'it counts from the last tap');
  page.table.open(false);
  assert.equal(at(), false);
  // Gone or not, the game is there.
  assert.deepEqual(sitDownAt(storage, { time }).state.hand, [3]);
});

test('after the page is gone nothing is shown any more', t => {
  const clock = clockFor(t), page = told(null, 0, HAND, ...LINKS, 'EO'), { length } = page.shown;
  assert.ok(page.state.news);
  page.table.dispose();
  assert.deepEqual([clock.timers, clock.pass(9000), page.shown.length], [0, 0, length]);
});
