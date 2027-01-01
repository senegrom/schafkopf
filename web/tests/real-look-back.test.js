/** The look back at the deals of the real table: it is that of the page's own table but for the names, and of a deal whose cards are not all known it tells nothing that hangs on them. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { render } from 'svelte/server';
import { DEALS_KEY, Deals, REAL_DEALS_KEY } from '../src/lib/deals.js';
import { pastOf } from '../src/lib/past.js';
import { REAL_KEY, toldOf } from '../src/lib/real.js';
import { TABLE_KEY } from '../src/lib/real-table.js';
import { Reviewer } from '../src/lib/review.js';
import { RULES } from '../src/lib/settings.js';
import { cardName, cardsOf, closedCards, NAMES, NAMES_THERE, THROWN } from '../src/lib/words.de.js';
import { Real } from '../src/wasm/schafkopf.js';
import { clockFor } from './fixtures/clock.js';
import { Deal, Review } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';
import { lookedBack } from './fixtures/looked-back.js';
import { deals, heardAt, movesOf, sitDownAt, tellAll } from './fixtures/real-game.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';
import { browser } from './fixtures/storage.js';

const NO = 32, NAME = 34, KONTRA = 57, READY = { state: 'ready', part: 1 };
const isCard = ({ move }) => move < NO, cardsIn = ({ entries }) => entries.filter(isCard).length, kindOf = ({ moves }) => moves.find(move => move >= NAME && move < KONTRA) ?? null, isSie = ({ entries }) => entries.at(-1)?.move === 59 || !entries.length;

/** A network that hangs on every number of what it is asked, and on nothing else: the same question has the same answer, and hardly any other one has. */
async function answer({ planes, mask }) {
  let sum = 2166136261;
  for (const number of [...planes, ...mask]) sum = Math.imul(sum ^ Math.round(number * 1000), 16777619) >>> 0;
  const random = chance(sum);
  return { ratings: Float32Array.from(mask, isOpen => (isOpen ? 6 * random() : -Infinity)), hands: null };
}
/** Counts as the page's worker does, but gives up on the first tricks, which take seconds: with open hands, and what a card has cost of the second. */
const counter = { ...reckonerInNode, async apart(position, order, hands) {
  return position.moves.filter(move => move < NO).length < 8 ? null : reckonerInNode.apart(position, order, hands);
}, async reached(kept, step) {
  const review = kept.entries ? Review.real(RULES, kept.seat, kept.hand, kept.entries) : Review.of(RULES, kept.seat, kept.cards, kept.moves);
  try { return review.reached(step, 20_000); } finally { review.free(); }
} };
const look = kept => lookedBack(kept, answer, counter);
/** The same deal as the page's own table keeps it. */
function keptOf({ seat, cards, moves }) {
  const deal = Deal.restore(RULES, seat, cards, moves), bill = deal.bill();
  deal.free();
  return { deal: 1, seat, cards, moves, paid: bill?.paid[0] ?? 0, tipped: false, found: null };
}
/** Told tap by tap at the real table, to its end or until so many cards lie there. */
async function entered(deal, until = Infinity, page = sitDownAt(browser().window())) {
  page.table.open(true);
  await tellAll(page, deal, ({ tricks }) => { if (tricks.flatMap(({ cards }) => cards.filter(Boolean)).length >= until) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
  return page;
}
const last = page => page.deals.all().at(-1) ?? null;
const renamed = words => NAMES.reduce((words, name, place) => words.replaceAll(name, NAMES_THERE[place]), words), wordsOf = past => JSON.stringify(past);
/** Every step as it is drawn, and with each card that one can ask about there. */
const allDrawn = review => review.steps.flatMap(({ facts }, on) => [null, ...Object.keys(facts).map(Number)].map(asked => pastOf({ ...review, on, earlier: false, later: false }, asked, READY)));

const face = await svelteModule('<script>let { card = null, suit = null } = $props();</script><u data-card={card} data-suit={suit}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`) });
const ReviewSheet = await load('ReviewSheet.svelte'), nothing = () => {}, on = { onlook: nothing, ongo: nothing, onask: nothing, onbring: nothing, onstop: nothing, onexplain: nothing, onclose: nothing };
const drawn = (past, four) => render(ReviewSheet, { props: { past, four, ...on } }).body, labelsIn = html => [...html.matchAll(/aria-label="([^"]*)"/g)].map(([, label]) => label);

/** Some of every kind, from every seat, the Sie among them. */
const EVERY = deals(120, 2000).filter(({ number, seat }) => number % 4 === seat || number % 40 === 39);

test('the same deal played at the page\'s own table and entered by hand at the real one gives the same look back, step for step, share for share and word for word but for the names', { timeout: 280_000 }, async () => {
  const seen = {}, count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  for (const deal of EVERY) {
    const where = `deal ${deal.number} from seat ${deal.seat}`, page = await entered(deal), kept = last(page);
    page.table.dispose();
    if (isSie(deal)) { assert.equal(kept, null, `${where}: a Sie leaves nothing`); count('sie'); continue; }
    const own = keptOf(deal), [here, there] = [await look(own), await look(kept)], { kept: _own, ...its } = here, { kept: _kept, ...real } = there;
    assert.deepEqual([kept.deal, kept.seat, kept.paid, kept.told, movesOf(deal.seat, kept.entries)], [1, own.seat, own.paid, null, own.moves], where);
    // The words are none of the kept ones: a deal that was thrown in ends without anything that could be known of the other hands.
    if (!here.bill) {
      assert.deepEqual([there.isOpen, there.bill, there.steps.map(({ like, advice, reason }) => [like, advice, reason])], [false, null, here.steps.map(({ like, advice, reason }) => [like, advice, reason])], where);
      count('thrown');
      continue;
    }
    assert.deepEqual(real, its, where);
    const [mine, theirs] = [allDrawn(here), allDrawn(there)];
    mine.forEach((past, nth) => assert.equal(wordsOf(theirs[nth]), renamed(wordsOf(past)), where));
    if (deal.number % 8 === 0) assert.equal(drawn(theirs[0], NAMES_THERE).replaceAll(' there', ''), renamed(drawn(mine[0])), `${where}, as it is drawn`);
    for (const { kind, like, advice, costs, move } of real.steps) { count(kind); count(like); if (advice) count(advice.by); if (costs?.[move]) count('has cost something'); }
    count(real.over.game.tout ? 'tout' : real.over.game.kind);
    if (real.steps.some(({ reached }) => reached)) count('open cards');
  }
  for (const [what, least] of [['sie', 4], ['thrown', 20], ['ruf', 30], ['solo', 8], ['wenz', 3], ['tout', 8], ['say', 60], ['name', 10], ['kontra', 40], ['re', 10], ['card', 300], ['same', 100], ['other', 100], ['far', 40], ['has cost something', 20], ['counted', 30], ['open cards', 50]]) assert.ok(seen[what] >= least, `${what}: ${JSON.stringify(seen)}`);
});

/** What those who have played it would tell of a deal in the end. */
function truthOf({ seat, cards, moves }) {
  const whole = Deal.restore(RULES, seat, cards, moves), told = toldOf(whole.bill(), whole.view().game);
  whole.free();
  return told;
}
/** With so many cards on the table all four hands are known, though there may be some to come. */
function knownFrom({ seat, hand, entries }) {
  const at = entries.findIndex((entry, at) => {
    if (!isCard(entry)) return false;
    const real = Real.restore(RULES, seat, hand, entries.slice(0, at + 1)), isKnown = real.record() !== null;
    real.free();
    return isKnown;
  });
  return entries.slice(0, at + 1).filter(isCard).length;
}
const PARTS = ['declarer', 'kind', 'partner', 'tout', 'points', 'schwarz', 'all', 'runs', 'kontra', 're'];
function endEarly(page, told) {
  page.table.early(true);
  for (const part of PARTS) if (part in told && page.evening.state.told[part] !== told[part]) page.evening.tell(part, told[part]);
  page.table.finish();
  return last(page);
}

test('of a deal that ends anywhere every word is so as the cards really lay, and what nobody has seen is neither shown, counted nor heard', { timeout: 280_000 }, async () => {
  const seen = {}, count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  const anywhere = EVERY.filter(deal => cardsIn(deal) > 20).map((deal, index) => [deal, 1 + index * 11 % 27]);
  const known = deals(150, 6000).filter(deal => cardsIn(deal) > 20).map(deal => [deal, knownFrom(deal)]).filter(([, until]) => until < 28).slice(0, 12);
  for (const [deal, until] of [...anywhere, ...known]) {
    const where = `deal ${deal.number} from seat ${deal.seat} until ${until}`, page = await entered(deal, until);
    if (page.state.stage !== 'asks') { page.table.dispose(); continue; }
    const told = truthOf(deal), kept = endEarly(page, told);
    page.table.dispose();
    assert.deepEqual(kept.told, told, where);
    const there = await look(kept), itself = await look(keptOf(deal)), moves = movesOf(deal.seat, kept.entries), end = Deal.restore(RULES, deal.seat, deal.cards, moves), view = end.view(), fallen = new Set(moves.filter(move => move < NO));
    end.free();
    assert.deepEqual(moves, deal.moves.slice(0, moves.length), where);
    // What the KI would have done, and why, and what your cards have cost beside its own, is what it would have said of the whole deal, for it hangs on nothing but what the player knew.
    const { steps } = there, asKnown = ({ at, kind, trick, move, view, open, facts, lies, like, advice, game, reason, points, hand, costs, weighing }) => ({ at, kind, trick, move, view, open, facts, lies, like, advice, game, reason, points, hand, costs, weighing });
    assert.ok(steps.length > 0 && steps.length === itself.steps.filter(({ at }) => at < moves.length).length, where);
    assert.deepEqual(steps.map(asKnown), itself.steps.slice(0, steps.length).map(asKnown), where);
    // How it ended is what the bill has.
    const { side, points } = itself.bill, isUncounted = told.tout || [60, 61].includes(told.points);
    assert.deepEqual([there.bill, there.over], [{ side, points: isUncounted ? null : points, paid: [kept.paid] }, { ...view, partner: itself.over.partner, stake: itself.over.stake }], where);
    count(there.isOpen ? 'open' : 'closed');
    if (steps.some(({ costs, like, move }) => like === 'far' && costs?.[move])) {
      count(`something that it has cost, ${there.isOpen ? 'open' : 'closed'}`);
      const from = pastOf({ ...there, steps: steps.filter(({ trick }) => trick !== 1) }, null, READY), sum = steps.reduce((sum, { like, costs, move }) => sum + (like === 'far' && costs ? costs[move] : 0), 0);
      assert.ok(from.count.endsWith(` ${sum}\u00a0Punkte verschenkt`), `${where}: ${from.count}`);
    }
    for (const [nth, step] of steps.entries()) {
      const { hands, closed, after, reached } = step, { hands: real, after: trick } = itself.steps[nth], past = pastOf({ ...there, on: nth }, null, READY), html = drawn(past, NAMES_THERE);
      const cards = trick?.cards.map(card => (fallen.has(card) ? card : null)) ?? null;
      assert.deepEqual(after?.cards ?? null, cards, `${where}, the trick of step ${nth}`);
      if (cards?.includes(null)) {
        assert.equal(past.took, '', `${where}: nobody has taken a trick that did not come to its end`);
        assert.ok(!past.others.some(({ takes }) => takes), where);
        count('a trick cut off');
      }
      if (there.isOpen) {
        assert.deepEqual([hands, closed, reached], [real, [0, 0, 0, 0], itself.steps[nth].reached], where);
        continue;
      }
      // Of the others only what has been played, and the backs of the rest.
      const open = real.map((hand, place) => hand.filter(card => place === 0 || fallen.has(card)));
      assert.deepEqual([hands, closed, reached], [open, real.map((hand, place) => hand.length - open[place].length), null], `${where}, step ${nth}`);
      assert.ok(!/offenen? Karten|gekostet|gerettet/i.test(wordsOf(past)) && past.columns.every(({ won }) => won === null), `${where}, step ${nth}: ${wordsOf(past)}`);
      // Heard of the three rows is every card that lies open there, and how many do not.
      for (const { place, hand, lies, closed } of past.others) {
        const row = html.slice(html.indexOf(`aria-label="${cardsOf(place, NAMES_THERE)}"`)).split('</ul>')[0], heard = labelsIn(row).slice(1);
        assert.deepEqual(heard.map(label => label.split(',')[0]), [...lies === null ? [] : [lies], ...hand].map(card => cardName(card)).concat(closed ? [closedCards(closed)] : []), `${where}, step ${nth}, place ${place}`);
        assert.equal(hand.length + Number(lies !== null) + closed, real[place].length + Number(lies !== null && !real[place].includes(lies)), where);
        if (closed) count('backs');
      }
      count(step.like);
    }
  }
  for (const [what, least] of [['open', 5], ['closed', 40], ['a trick cut off', 15], ['backs', 400], ['same', 20], ['other', 60], ['something that it has cost, closed', 10]]) assert.ok(seen[what] >= least, `${what}: ${JSON.stringify(seen)}`);
});

// ---- One deal, and what is told of it.
/** A Rufspiel in which the called Sau comes late, and you are not alone with whoever plays. */
const partnerFalls = ({ moves, seat, cards }) => {
  const { partner } = truthOf({ moves, seat, cards }), sau = [7, 15, 31][kindOf({ moves }) - NAME];
  return partner === null ? -1 : moves.filter(move => move < NO).indexOf(sau);
};
const RUFE = deals(80, 3000).filter(deal => cardsIn(deal) > 20 && truthOf(deal).kind === 'ruf' && truthOf(deal).declarer === 1 && partnerFalls(deal) > 12 && truthOf(deal).points % 60 > 1);
/** One in which nobody but the partner himself knows him after five cards, and one in which it is certain by then. */
async function thatIs(isCertain) {
  for (const deal of RUFE) {
    const page = await entered(deal, 5);
    page.table.early(true);
    const { partner } = page.evening.state.told;
    page.table.dispose();
    if ((partner !== null) === isCertain && truthOf(deal).partner !== 0) return deal;
  }
  return assert.fail('no such deal');
}
const RUF = await thatIs(false), CERTAIN = await thatIs(true);

test('what the bill tells of a deal that ended early is taken as it was told, but for what cannot be or what nobody has counted', async () => {
  const truth = truthOf(RUF), headOf = async (told, deal = RUF) => {
    const page = await entered(deal, 5), kept = endEarly(page, { ...truthOf(deal), ...told });
    page.table.dispose();
    assert.ok(kept.told, JSON.stringify(told));
    const review = await look(kept), { bill, over } = review, past = pastOf({ ...review, on: review.steps.length - 1 }, null, READY);
    return { side: bill.side, points: bill.points, partner: over.partner, count: past.count, had: past.had, tags: past.others.map(({ tag }) => tag) };
  };
  const { partner, points } = truth, side = [1, partner], itself = await headOf({});
  assert.deepEqual([itself.side, itself.points, itself.partner], [side, [points, 120 - points], partner]);
  assert.match(itself.count, new RegExp(` · ${points > 60 ? 'verloren' : 'gewonnen'} mit ${120 - points} · `));
  assert.match(itself.had, /^Ihr \d+, sie \d+ Augen$/);
  assert.ok(itself.tags.includes('spielt mit'));
  // That it was won, and nobody has counted: then there is no number.
  assert.match((await headOf({ points: 61 })).count, / · (gewonnen|verloren) · /);
  // Another game than the one that lies here: the bill holds, and who has won, but nothing of it is said of the cards.
  const other = await headOf({ kind: 'wenz', partner: null, runs: 0, points: 80 });
  assert.deepEqual([other.side, other.points, other.partner, other.had], [null, null, null, '']);
  assert.ok(!other.tags.includes('spielt mit'), `${other.tags}`);
  // Where the cards say who has played with him, no bill makes it another one, and what it counts for him is not said of the right one.
  const its = truthOf(CERTAIN).partner, wrong = await headOf({ partner: [2, 3].find(place => place !== its) }, CERTAIN);
  assert.deepEqual([wrong.side, wrong.points, wrong.partner], [[1, its], null, its]);
  assert.match(wrong.had, /^Ihr \d+, sie \d+ Augen$/);
});

test('kept is every deal that has ended there, once, and none that goes on, is left out or was a Sie; and they lie apart from those of the page\'s own table', async t => {
  clockFor(t);
  const storage = browser().window(), page = sitDownAt(storage), { table, evening } = page, names = () => page.deals.all().map(({ deal, name }) => [deal, name]), numbers = () => page.deals.all().map(({ deal }) => deal);
  const own = new Deals(storage);
  own.add(keptOf(RUF));
  /** Another deal for whoever deals there now. */
  const next = is => deals(200, 4000).find(deal => deal.seat === 3 - (table.state.dealer ?? 0) && is(deal)), isLong = deal => cardsIn(deal) > 20;
  await entered(next(isLong), Infinity, page);
  assert.deepEqual([page.state.stage, numbers()], ['over', [1]], 'as soon as the last card lies there, before the bill is written');
  table.next(false);
  assert.deepEqual([numbers(), evening.state.last], [[1], null], 'and also without it');
  // One that is left out, with some cards told.
  await entered(next(isLong), 9, page);
  table.next(false);
  assert.deepEqual(numbers(), [1]);
  // Nobody plays.
  await entered(next(deal => deal.moves.length === 4), Infinity, page);
  assert.deepEqual([page.state.deal, numbers()], [4, [1, 3]]);
  // A Sie.
  await entered(next(isSie), Infinity, page);
  assert.deepEqual([page.state.stage, table.kept(), numbers()], ['over', null, [1, 3]]);
  table.next(true);
  // Early.
  const early = next(isLong);
  await entered(early, 9, page);
  assert.equal(table.kept(), null);
  table.early(true);
  assert.deepEqual(numbers(), [1, 3], 'not before its bill is told');
  table.early(false);
  const kept = endEarly(page, truthOf(early));
  assert.deepEqual([numbers(), kept.told, kept.paid], [[1, 3, 5], truthOf(early), evening.state.last.paid[0]]);
  // Taken back it goes on, and is none that has ended until it ends again: then it stands in its own place, under its own name.
  const before = names();
  table.back();
  assert.deepEqual([page.state.stage, numbers()], ['asks', [1, 3]]);
  await tellAll({ ...page, table: { ...bound(table), tap: card => { if (!page.state.hand.includes(card) || page.state.stage !== 'hand') table.tap(card); }, deals() {}, get state() { return page.state; } }, get told() { return page.told; } }, { ...early, hand: [] });
  assert.deepEqual([page.state.stage, names()], ['over', before]);
  assert.equal(last(page).told, null);
  // A card that is put right at the bill changes the deal that is kept, and puts no other beside it.
  const { entries } = last(page), { tricks, view } = page.state;
  const swapped = tricks.flatMap(({ cards }) => [1, 2, 3].map(place => cards[place])).filter(({ at }) => at !== null).some(({ at }) => {
    table.change(at);
    for (const { move } of page.state.change.open) {
      table.tap(move);
      if (!page.state.change) return true;
    }
    table.back();
    return false;
  });
  assert.ok(swapped && view.phase === 'over');
  assert.deepEqual([page.state.stage, names()], ['over', before]);
  assert.notDeepEqual(last(page).entries, entries);
  // One card back, and the same again.
  table.back();
  assert.deepEqual(numbers(), [1, 3]);
  // The other table has its own, and nothing of this.
  assert.deepEqual([own.all().length, JSON.parse(storage.getItem(DEALS_KEY)).length, JSON.parse(storage.getItem(REAL_DEALS_KEY)).length], [1, 1, 2]);
  table.dispose();
});
/** The table with its methods, to be spread. */
const bound = table => Object.fromEntries(['tell', 'nobody', 'tap'].map(what => [what, (...given) => table[what](...given)]));

test('a deal is there after the page was loaded anew at its bill, also one that an older version has left there, and two windows have it once', async () => {
  const site = browser(), one = await entered(RUF, Infinity, sitDownAt(site.window())), two = sitDownAt(site.window()), kept = last(one);
  two.table.open(true);
  assert.deepEqual([last(two), two.deals.all().length, two.table.kept()], [last(one), 1, last(one)]);
  site.records.delete(REAL_DEALS_KEY);
  const record = JSON.parse(site.records.get(TABLE_KEY));
  delete record.dealt.name;
  site.records.set(TABLE_KEY, JSON.stringify(record));
  const three = sitDownAt(site.window());
  assert.equal(last(three), null);
  three.table.open(true);
  assert.deepEqual([three.deals.all().length, last(three).entries], [1, kept.entries]);
});

test('a deal in which a tip was shown is marked, however it ends, and the next one is not', async () => {
  const page = await entered(RUF, 9);
  page.table.tipped();
  const reloaded = sitDownAt(page.storage);
  reloaded.table.open(true);
  assert.equal(endEarly(reloaded, truthOf(RUF)).tipped, true);
  const thrown = deals(200, 4000).find(deal => deal.seat === 3 - reloaded.state.dealer && deal.moves.length === 4);
  await entered(thrown, Infinity, reloaded);
  assert.deepEqual(reloaded.deals.all().map(({ tipped }) => tipped), [true, false]);
});

test('one that was thrown in says so, shows your hand and the backs of all others, and what the KI would have said', async () => {
  const thrown = deals(200, 4000).find(deal => deal.moves.length === 4), page = await entered(thrown), review = await look(last(page)), past = pastOf(review, null, READY);
  assert.deepEqual([past.played, past.others.map(({ hand, closed, tag }) => [hand, closed, tag === 'gibt']), past.hand.length], [THROWN, [1, 2, 3].map(place => [[], 8, place === (7 - thrown.seat) % 4]), 8]);
  const html = drawn(past, NAMES_THERE);
  assert.equal(labelsIn(html).filter(label => label === closedCards(8)).length, 3);
  assert.equal(review.steps.length, 1);
  assert.match(past.says.map(({ words }) => words).join(' '), /KI/);
});

test('the bill of a deal that ended early may be put right by hand later, and the look back tells it as it stands then', async t => {
  clockFor(t);
  const page = await entered(RUF, 9), { evening, table } = page, truth = truthOf(RUF), first = endEarly(page, { ...truth, points: 40 });
  table.open(false);
  evening.back();
  evening.tell('points', 85);
  assert.ok(evening.write());
  const now = last(page);
  assert.deepEqual([now.name, now.told.points, now.paid, page.deals.all().length], [first.name, 85, evening.state.last.paid[0], 1]);
  assert.notEqual(now.paid, first.paid);
  // Of a deal that was told to its last card the cards say how it ended.
  const whole = await entered(RUF);
  whole.table.next(true);
  whole.table.open(false);
  whole.evening.back();
  whole.evening.tell('points', 99);
  whole.evening.write();
  assert.equal(last(whole).told, null);
});

/** The same deal where nobody tells the phone of a Re or a Tout, and of a Kontra only if `hasKontra`. */
function unsaid({ seat, cards, moves, ...deal }, hasKontra = false) {
  const [itself, again] = [0, 1].map(() => Deal.restore(RULES, seat, cards, [])), by = { say: [], name: [], play: [], kontra: [], re: [], tout: [] }, silent = [];
  for (const move of moves) { by[itself.view().phase].push(move); itself.play(move); }
  while (again.turn() >= 0) {
    const { phase } = again.view(), isTold = ['say', 'name', 'play'].includes(phase) || hasKontra && phase === 'kontra';
    silent.push(isTold ? by[phase].shift() : NO);
    again.play(silent.at(-1));
  }
  itself.free();
  again.free();
  return { ...deal, seat, cards, moves: silent, entries: heardAt(seat, { cards, moves: silent }) };
}

test('where the bill has a Kontra, a Re or a Tout that nobody has told here, nothing is said of what you answered to that question, nor counted; and all else is as it was', { timeout: 280_000 }, async t => {
  clockFor(t);
  const seen = {}, count = what => { seen[what] = (seen[what] ?? 0) + 1; }, wordOf = { kontra: 'kontra', re: 're', tout: 'tout', name: 'tout' };
  const doubled = deals(100, 9000).filter(deal => cardsIn(deal) > 20 && deal.moves.includes(KONTRA) && !truthOf(deal).tout).slice(0, 40);
  for (const [whole, hasKontra] of doubled.flatMap(deal => [[deal, false], [deal, true]])) {
    const truth = truthOf(whole), where = `deal ${whole.number} from seat ${whole.seat}, with${hasKontra ? '' : 'out'} Kontra`, page = await entered(unsaid(whole, hasKontra), 9);
    // As the phone knows it, and then with one word after another that is told on the sheet alone.
    const agreed = await look(endEarly(page, { ...truth, kontra: hasKontra, re: false }));
    page.table.open(false);
    for (const part of [...hasKontra ? [] : ['kontra'], 're', ...truth.kind === 'ruf' ? [] : ['tout']]) {
      page.evening.back();
      page.evening.tell(part, true);
      if (page.evening.state.priced.lacks) page.evening.tell('all', true);
      assert.ok(page.evening.write(), where);
      const kept = last(page), { told } = kept, isUnknown = kind => kind in wordOf && told[wordOf[kind]] && !(hasKontra && kind === 'kontra'), there = await look(kept);
      const left = agreed.steps.filter(({ kind }) => !isUnknown(kind)), judged = left.filter(({ like, tells }) => tells && ['same', 'other', 'far'].includes(like)), { count: words, stake } = pastOf({ ...there, on: 0 }, null, READY);
      assert.deepEqual([told[part], there.steps], [true, left], `${where}, ${part}`);
      // What your cards have cost is told in all only where each of them was counted that is not the KI's.
      const weighed = left.filter(({ trick }) => trick > 0), cost = weighed.reduce((sum, { like, costs, move }) => sum + (like === 'far' ? costs[move] : 0), 0), isCounted = weighed.length > 0 && weighed.every(({ like, costs }) => like === 'same' || costs) && (cost > 0 || left.every(({ trick, like }) => trick > 0 || like === 'same'));
      if (isCounted) count('counted');
      assert.equal(words.split(' · ')[2] ?? '', isCounted ? `${cost ? `${cost}\u00a0Punkte` : 'nichts'} verschenkt` : judged.length ? `${judged.filter(({ like }) => like === 'same').length} von ${judged.length} wie die KI` : '', where);
      assert.equal(stake, told.re ? '×4' : '×2', where);
      for (const kind of new Set(agreed.steps.map(({ kind }) => kind))) if (isUnknown(kind)) count(`${part}: ${kind}`);
    }
    page.table.dispose();
  }
  for (const [what, least] of [['kontra: kontra', 15], ['re: re', 5], ['tout: name', 2], ['tout: tout', 1], ['counted', 5]]) assert.ok(seen[what] >= least, `${what}: ${JSON.stringify(seen)}`);
});

test('what was found of the other steps stays theirs as the bill is put right, and only what was left out until then is asked anew', async t => {
  clockFor(t);
  const deal = deals(150, 9000).find(deal => cardsIn(deal) > 20 && deal.moves.includes(KONTRA) && !truthOf(deal).re && ![truthOf(deal).declarer, truthOf(deal).partner].includes(0)), page = await entered(unsaid(deal), 9), { evening, table, deals: kept } = page;
  const likes = ({ steps }) => steps.map(({ at, kind, like }) => [at, kind, like]), without = likes(await lookedBack(endEarly(page, truthOf(deal)), answer, counter, { deals: kept }));
  assert.ok(without.length > 1 && without.every(([, kind, like]) => like && kind !== 'kontra'));
  table.open(false);
  evening.back();
  evening.tell('kontra', false);
  assert.ok(evening.write());
  const found = likes(await lookedBack(last(page), answer, counter, { deals: kept, status: { state: 'off', part: 0 } }));
  assert.deepEqual(found.filter(([, kind]) => kind !== 'kontra'), without);
  assert.ok(found.some(([, kind, like]) => kind === 'kontra' && like === null) && found.every(([, kind, like]) => kind !== 'kontra' || like === null));
  const all = likes(await lookedBack(last(page), answer, counter, { deals: kept }));
  assert.deepEqual(all, likes(await look({ ...last(page), found: null })));
});

test('a deal that ended early has the cards that came by themselves after the last one that was told', async () => {
  let many = 0;
  for (const deal of deals(60, 9500).filter(deal => cardsIn(deal) > 20)) {
    const page = await entered(deal, 27), { told, state } = page, lie = state.tricks.flatMap(({ cards }) => cards.filter(Boolean)), own = lie.filter(({ at }) => at === null);
    if (state.stage === 'asks' && own.length) {
      const { entries } = endEarly(page, truthOf(deal));
      assert.ok(entries.length > told.length);
      assert.deepEqual(entries.filter(isCard).map(({ move }) => move), deal.entries.filter(isCard).slice(0, lie.length).map(({ move }) => move));
      many += 1;
    }
    page.table.dispose();
  }
  assert.ok(many > 5, `${many}`);
});

test('a deal that turns out to have been a Sie is none to look back at, also where the list still has it as it was before', async () => {
  const storage = browser().window(), page = await entered(RUF, Infinity, sitDownAt(storage)), before = storage.getItem(REAL_DEALS_KEY), { name } = last(page);
  while (page.state.hand.length) page.table.back();
  for (const card of [3, 4, 11, 12, 19, 20, 27, 28]) page.table.tap(card);
  assert.deepEqual([page.state.stage, page.state.view.game.kind, page.kept.dealt.name, page.deals.all()], ['over', 'sie', name, []]);
  storage.setItem(REAL_DEALS_KEY, before);
  const again = sitDownAt(storage);
  assert.equal(last(again).name, name);
  again.table.open(true);
  assert.deepEqual(again.deals.all(), []);
});

test('where the storage is full of deals a bill that is written on the sheet alone is kept, and they give way', async t => {
  clockFor(t);
  const site = browser(), storage = site.window(), page = await entered(RUF, 9, sitDownAt(storage)), one = endEarly(page, truthOf(RUF)), real = new Deals(storage, REAL_DEALS_KEY), { evening } = page;
  for (let n = 1; n <= 20; n += 1) real.add({ ...one, name: `${n}-x` });
  const before = evening.state.totals, bills = () => JSON.parse(storage.getItem(REAL_KEY)).bills.length;
  page.table.open(false);
  site.room = [...site.records].reduce((sum, [key, text]) => sum + key.length + text.length, 0);
  assert.deepEqual([bills(), real.all().length], [1, 21]);
  for (const [part, value] of Object.entries(truthOf(CERTAIN))) if (evening.state.told[part] !== value) evening.tell(part, value);
  assert.ok(evening.write());
  assert.deepEqual([evening.state.saved, bills()], [true, 2]);
  assert.notDeepEqual(evening.state.totals, before);
  assert.ok(real.all().length < 21 && real.all().at(-1).name === '20-x', `${real.all().length}`);
});

test('one pages through the deals of the real table alone, and what was found in them is kept with them', async t => {
  const clock = clockFor(t), storage = browser().window(), page = sitDownAt(storage), own = new Deals(storage);
  own.add(keptOf(RUF));
  for (const until of [Infinity, 9]) {
    const deal = deals(200, 5000).find(deal => deal.seat === 3 - (page.state.dealer ?? 0) && cardsIn(deal) > 20);
    await entered(deal, until, page);
    if (until === 9) endEarly(page, truthOf(deal)); else page.table.next(true);
  }
  let now = null;
  const reviewer = new Reviewer({ advise: () => new Promise(() => {}), status: () => ({ state: 'off', part: 0 }), net: 'x', needs() {}, reckoner: { reached: async () => null }, deals: page.deals, onChange: review => { now = review; } });
  reviewer.open(last(page));
  await clock.pass(1100);
  const shown = [];
  while (now.earlier) { shown.push(now.kept.deal); reviewer.go(-1); await clock.pass(1100); }
  shown.push(now.kept.deal);
  assert.deepEqual([[...new Set(shown)], now.kept.name], [[2, 1], page.deals.all()[0].name], 'back through the second into the first, and none of the other table');
  reviewer.close();
  assert.equal(now, null);
  assert.ok(page.deals.all()[0].found && !own.all()[0].found);
  // A deal that is put right loses what was found in it.
  const [first] = page.deals.all();
  page.deals.found({ ...first, entries: first.entries.slice(1) }, { net: 'y', steps: [] });
  assert.equal(page.deals.all()[0].found.net, first.found.net);
});
