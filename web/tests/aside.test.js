/** The side table (aside.js, watcher.js, side-screen.js): what the KI plays at your seat, a deal once more from any of your decisions on, and that nothing of it stays. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { upTo } from '../src/lib/aside.js';
import { strong } from '../src/lib/players.js';
import { moreOf } from '../src/lib/screen.js';
import { askedBy, controlsOf, goesOn, pictureOf } from '../src/lib/side-screen.js';
import { RULES } from '../src/lib/settings.js';
import { clockFor, settled } from './fixtures/clock.js';
import { Deal, Review } from './fixtures/engine.js';
import { chance, sitDown } from './fixtures/evening.js';
import { atSide, byChance, READY, SET, until } from './fixtures/side-table.js';

const NO = 32, YES = 33, NAME = 34, KONTRA = 57;
/** The KI's move is on the table, or the only one that there is. */
const waits = ({ now, held: { tip } }) => now.choices.length > 0 && tip?.at === now.at && (tip.state === 'there' || tip.missing === 'single');
const isBill = ({ held }) => held.sheet === 'bill';

test('what the KI plays at your seat is move for move what the strong opponent would play there, over whole deals of every kind, move by move and by itself', async t => {
  const { signal } = new AbortController(), kinds = {};
  let checked = 0;
  for (let seed = 1; seed <= 12; seed++) {
    // Whoever plays by chance alone names a Tout or a Solo most of the time, and half of the evenings are to have others too.
    const clock = clockFor(t), page = atSide({ seed, network: byChance(move => (seed % 2 && move >= NAME && move < KONTRA ? (move < 37 ? 3 : move === 37 ? 2 : -2) : 0)), settings: { pace: 'flott' } });
    if (seed % 3 === 0) page.side.auto(true);
    for (let deal = 0; deal < 6; deal++) {
      await until(clock, page, state => {
        if (!state.watch.isAuto && waits(state)) page.side.nextMove();
        return isBill(state);
      });
      page.side.nextDeal();
      await settled();
    }
    for (const { over } of page.deals) {
      if (!over) continue;
      const seat = page.deals.findIndex(one => one.over === over) % 4, deal = Deal.restore(RULES, (4 - seat) % 4, over.cards, []);
      for (const move of over.moves) {
        const open = deal.turn() === 0 ? [...deal.question().mask.keys()].filter(one => deal.question().mask[one]) : [];
        if (open.length > 1) {
          assert.equal(move, await strong(page.advise)(deal, signal), `evening ${seed}, move ${deal.record().moves.length} of ${over.moves}`);
          checked++;
          const { phase } = deal.view();
          kinds[phase] = (kinds[phase] ?? 0) + 1;
        }
        deal.play(move);
      }
      const { game, stake } = deal.view(), kind = game ? `${game.kind}${game.tout ? ' tout' : ''}` : 'thrown';
      kinds[kind] = (kinds[kind] ?? 0) + 1;
      kinds[`x ${stake}`] = (kinds[`x ${stake}`] ?? 0) + 1;
      deal.free();
    }
    page.side.dispose();
    assert.equal(clock.timers, 0);
    t.mock.restoreAll();
  }
  t.diagnostic(`${checked} moves: ${JSON.stringify(kinds)}`);
  assert.ok(checked > 400 && ['say', 'name', 'kontra', 're', 'play', 'ruf', 'wenz', 'solo', 'solo tout', 'x 1', 'x 2', 'x 4'].every(kind => kinds[kind] > 0), JSON.stringify(kinds));
});

test('it stops before each of your moves, for Kontra too, for as long as you like, and shows it with its shares', async t => {
  const clock = clockFor(t), page = atSide({ seed: 5 }), seen = new Set();
  for (let stop = 0; stop < 60; stop++) {
    await until(clock, page, state => waits(state) || isBill(state));
    if (isBill(page.state)) { page.side.nextDeal(); continue; }
    const { now, held } = page.state, { moves } = page.record;
    for (let second = 0; second < 40; second++) { clock.pass(1000); await settled(); }
    assert.deepEqual([page.record.moves, page.state.now.at, page.state.now.window], [moves, now.at, null]);
    const picture = pictureOf(page.state, page.settings), { advice } = held.tip;
    seen.add(now.view.phase);
    if (advice) {
      const on = now.view.phase === 'name' && advice.move >= 47 && advice.move < KONTRA ? advice.move - 10 : advice.move;
      assert.equal(picture.flags[on].kind, 'tip');
      if (advice.by === 'ki') assert.match(picture.flags[on].words, /\d+ %$/, 'though shares are off at your own table');
    }
    assert.deepEqual([picture.ask, controlsOf(page.state)], [null, { isAuto: false, canRun: true, canStep: true, hasMore: held.tip.state === 'there', isLost: false }]);
    page.side.nextMove();
    if (advice) assert.equal(page.record.moves[moves.length], advice.move);
  }
  assert.ok(['say', 'name', 'kontra', 'play'].every(phase => seen.has(phase)), [...seen].join());
  page.side.dispose();
});

test('by itself it goes on by the pace that is set, waits under a sheet, stops at every bill and at a press, and goes on after that', async t => {
  for (const [pace, ms] of [['flott', 700], ['normal', 1400], ['ruhig', 3000]]) {
    const clock = clockFor(t), page = atSide({ seed: 8, settings: { pace } });
    const isTurn = state => waits(state) && state.now.stage === 'play' && state.now.choices.length > 1;
    await until(clock, page, state => { if (waits(state) && !isTurn(state)) page.side.nextMove(); return isTurn(state); });
    const { length } = page.record.moves, count = () => page.record.moves.length - length;
    page.side.auto(true);
    clock.pass(ms - 1);
    assert.equal(count(), 0, pace);
    assert.equal(goesOn(page.state), true);
    page.side.sheet('more');
    assert.equal(goesOn(page.state), false, 'here the phone may go dark');
    clock.pass(20_000);
    assert.equal(count(), 0, 'whoever reads on has his time');
    page.side.sheet(null);
    clock.pass(ms - 1);
    assert.equal(count(), 0);
    clock.pass(1);
    assert.ok(count() > 0, pace);
    page.side.auto(false);
    assert.equal(goesOn(page.state), false);
    await until(clock, page, state => waits(state) || isBill(state));
    const before = page.record.moves;
    clock.pass(20_000);
    await settled();
    assert.deepEqual(page.record.moves, before);
    page.side.auto(true);
    await until(clock, page, state => { assert.equal(goesOn(state), !isBill(state), 'without a break until the bill'); return isBill(state); });
    const { deal } = page.state.now;
    for (let second = 0; second < 30; second++) { clock.pass(1000); await settled(); }
    assert.deepEqual([page.state.now.deal, isBill(page.state), page.state.watch.isAuto], [deal, true, true]);
    page.side.nextDeal();
    await until(clock, page, state => state.now.deal > deal && isBill(state));
    page.side.dispose();
    assert.equal(clock.timers, 0);
    t.mock.restoreAll();
  }
});

test('another card can be played instead, and whoever lifts one stops what goes by itself', async t => {
  const clock = clockFor(t), page = atSide({ seed: 3 });
  page.side.auto(true);
  await until(clock, page, state => waits(state) && state.now.stage === 'play' && state.now.view.phase === 'play' && state.now.choices.length > 1);
  const { now, held } = page.state, other = now.choices.find(card => card !== held.tip.advice.move), { moves } = page.record;
  page.side.lift(other);
  assert.deepEqual([page.state.watch.isAuto, page.state.held.lifted], [false, other]);
  assert.match(pictureOf(page.state, page.settings).line, /^Nochmal tippen/);
  clock.pass(10_000);
  assert.deepEqual(page.record.moves, moves);
  page.side.play(other);
  assert.equal(page.record.moves[moves.length], other);
  await until(clock, page, state => waits(state) || isBill(state));
  page.side.dispose();
});

test('a card that is lifted while the others play stops what goes by itself too, and one that was lifted before goes down as it begins', async t => {
  const clock = clockFor(t), page = atSide({ seed: 3 }), isCard = move => move < NO;
  const isTheirs = ({ now }) => !now.choices.length && now.stage === 'play' && now.view.phase === 'play' && now.view.turn > 0 && now.view.hand.length > 3;
  const isMine = state => waits(state) && state.now.view.phase === 'play' && state.now.choices.length > 1;
  let stood = 0;
  for (let turn = 0; turn < 200 && stood < 5; turn++) {
    page.side.auto(true);
    await until(clock, page, state => isTheirs(state) || isBill(state));
    if (isBill(page.state)) { page.side.nextDeal(); continue; }
    const [card] = page.state.now.view.hand.filter(isCard);
    page.side.lift(card);
    assert.deepEqual([page.state.watch.isAuto, page.state.held.lifted], [false, card]);
    // Begun again with that card still up, it is the KI's move that is seen, and not your card.
    if (turn % 2) { page.side.auto(true); assert.equal(page.state.held.lifted, null); }
    await until(clock, page, state => isMine(state) || state.now.choices.length === 1 || isBill(state));
    if (!isMine(page.state) || turn % 2 || page.state.held.lifted !== card || page.state.held.tip.advice?.move === card) continue;
    const { moves } = page.record;
    clock.pass(10_000);
    assert.deepEqual([page.record.moves, page.state.held.lifted, controlsOf(page.state).canStep], [moves, card, false], 'yours is still to be played');
    stood++;
  }
  assert.ok(stood > 1, `${stood}`);
  page.side.dispose();
});

test('at a second question for Kontra the only card that may go is lifted by the game, and the next move is that of the KI all the same', async t => {
  let met = 0;
  for (const seed of [5, 10, 15]) {
    const clock = clockFor(t), page = atSide({ seed, settings: { pace: 'flott' }, network: byChance(move => ({ [YES]: 2, [KONTRA]: -2 })[move] ?? (move >= 37 ? -9 : 0)) });
    // You lead in the first deal, and so have nothing to follow before the fourth.
    while (page.deals.length < 5) {
      await until(clock, page, state => waits(state) || isBill(state));
      if (isBill(page.state)) { page.side.nextDeal(); continue; }
      const { now, held } = page.state, { moves } = page.record, open = now.choices.filter(move => move < NO);
      if (now.choices.includes(KONTRA) && open.length === 1) {
        met++;
        assert.deepEqual([held.lifted, controlsOf(page.state).canStep], [open[0], true]);
        // It is no card of yours, so neither a tap on the table nor going on by itself puts it down.
        for (const go of [() => page.side.hurry(), () => page.side.auto(true), () => page.side.auto(false)]) { go(); assert.deepEqual([page.state.held.lifted, page.record.moves], [open[0], moves]); }
      }
      page.side.nextMove();
      if (held.tip.advice) assert.equal(page.record.moves[moves.length], held.tip.advice.move);
    }
    page.side.dispose();
    t.mock.restoreAll();
  }
  assert.ok(met > 1, `${met}`);
});

test('where the last answer came too late, going on by itself asks for it once more', async t => {
  const clock = clockFor(t), network = byChance(), page = atSide({ network, seed: 4 });
  network.fails = 'late';
  await until(clock, page, ({ held }) => held.tip?.missing === 'late');
  const { moves } = page.record;
  assert.deepEqual([controlsOf(page.state).isLost, controlsOf(page.state).canRun], [true, true]);
  page.side.auto(true);
  await until(clock, page, ({ held }) => held.tip?.missing === 'late');
  assert.equal(goesOn(page.state), false);
  page.side.auto(false);
  network.fails = null;
  page.side.auto(true);
  await until(clock, page, () => page.record.moves.length > moves.length, 10_000);
  assert.deepEqual([page.state.watch.isAuto, goesOn(page.state)], [true, true]);
  page.side.dispose();
});

test('while another card is lifted, or another game picked, the next move is not that of the KI; a tap on the table puts it down again', async t => {
  const clock = clockFor(t), page = atSide({ seed: 3, network: byChance(move => (move >= 47 && move < KONTRA ? -9 : 0)) }), seen = new Set(), OWN = { lift: ({ choices }, its) => choices.find(card => card < NO && card !== its), pick: ({ choices }, its) => choices.find(move => move >= NAME && move < 47 && move !== its) };
  for (let stop = 0; stop < 300 && seen.size < 2; stop++) {
    await until(clock, page, state => waits(state) || isBill(state));
    if (isBill(page.state)) { page.side.nextDeal(); continue; }
    const { now, held: { tip } } = page.state, { moves } = page.record, what = now.view.phase === 'play' ? 'lift' : 'pick', own = tip.state === 'there' ? OWN[what](now, tip.advice.move) : undefined;
    if (own !== undefined && (what === 'lift' || now.view.phase === 'name')) {
      const take = move => (what === 'lift' ? page.side.lift(move) : page.side.pick(move - NAME));
      for (const down of [() => page.side.hurry(), () => { page.side.auto(true); page.side.auto(false); }]) {
        take(own);
        assert.deepEqual([controlsOf(page.state).canStep, controlsOf(page.state).canRun], [false, true]);
        page.side.nextMove();
        clock.pass(10_000);
        assert.deepEqual([page.record.moves, what === 'lift' ? page.state.held.lifted : page.state.held.picked + NAME], [moves, own], 'neither is played, nor yours lost');
        down();
        assert.deepEqual([page.state.held.lifted, page.state.held.picked, controlsOf(page.state).canStep, page.record.moves], [null, null, true, moves]);
      }
      if (tip.advice.move < 47) { take(tip.advice.move); assert.equal(controlsOf(page.state).canStep, true, 'its own is no other'); }
      seen.add(what);
    }
    if (!now.choices.some(move => move < NO)) { page.side.lift(now.view.hand[0]); assert.equal(controlsOf(page.state).canStep, true, 'a card is no answer there'); page.side.hurry(); }
    page.side.nextMove();
    if (tip.advice) assert.equal(page.record.moves[moves.length], tip.advice.move);
  }
  assert.deepEqual([...seen].toSorted(), ['lift', 'pick']);
  page.side.dispose();
});

test('over the last trick nothing that would do nothing can be pressed, but it can still be stopped', async t => {
  const clock = clockFor(t), page = atSide({ seed: 3 }), can = () => { const { isAuto, canRun, canStep, hasMore } = controlsOf(page.state); return [isAuto, canRun, canStep, hasMore]; };
  await until(clock, page, state => { const isThere = waits(state) && state.now.view.last && state.now.choices.length > 1; if (waits(state) && !isThere) page.side.nextMove(); return isThere; });
  const { moves } = page.record;
  page.side.press('last');
  page.side.nextMove();
  page.side.auto(true);
  assert.deepEqual([can(), page.record.moves], [[false, false, false, false], moves]);
  page.side.press('back');
  assert.deepEqual(can(), [false, true, true, true]);
  page.side.auto(true);
  page.side.press('last');
  clock.pass(60_000);
  assert.deepEqual([can(), page.record.moves], [[true, true, false, false], moves]);
  page.side.auto(false);
  page.side.press('back');
  clock.pass(60_000);
  assert.deepEqual([can(), page.record.moves], [[false, true, true, true], moves]);
  page.side.dispose();
});

test('the others too stand still under a sheet and over the last trick, while you watch and in an exercise, and go on after that', async t => {
  const [{ kept }] = deals(1, 6), at = kept.moves.findIndex(move => move < NO), isTheirs = ({ now }) => now.stage === 'play' && now.view.phase === 'play' && now.view.turn > 0 && now.view.last !== null;
  for (const from of [null, { kept, at, isThrown: false, points: 71 }]) for (const [cover, uncover] of [[side => side.sheet('said'), side => side.sheet(null)], [side => side.press('last'), side => side.press('back')]]) {
    const clock = clockFor(t), page = atSide({ from, seed: 5 });
    await until(clock, page, state => {
      if (from && state.now.choices.length) page.side.play(state.now.choices[0]);
      if (!from && waits(state) && !isTheirs(state)) page.side.nextMove();
      return isTheirs(page.state);
    });
    const { moves } = page.record;
    cover(page.side);
    for (let second = 0; second < 60; second++) { clock.pass(1000); page.side.hurry(); await settled(); }
    assert.deepEqual(page.record.moves, moves);
    uncover(page.side);
    await until(clock, page, () => page.record.moves.length > moves.length);
    page.side.dispose();
    assert.equal(clock.timers, 0);
    t.mock.restoreAll();
  }
});

test('until the KI is there nobody moves and the line says how far it is; where it fails, it says so and can be tried again, and no move of anybody else passes for one of its own', async t => {
  const clock = clockFor(t), network = byChance(), stands = (state, part) => { network.status = { state, part }; page.side.look(); };
  network.status = { state: 'loading', part: .41 };
  const page = atSide({ network, seed: 4 }), line = () => pictureOf(page.state, page.settings).line.replaceAll('\u00a0', ' ');
  page.side.auto(true);
  for (let second = 0; second < 60; second++) { clock.pass(1000); page.side.nextMove(); page.side.hurry(); await settled(); }
  assert.deepEqual([page.record.moves, network.asked, line(), controlsOf(page.state).canStep, controlsOf(page.state).canRun], [[], 0, 'Lädt noch: 41 %', false, false]);
  stands('failed', 0);
  assert.deepEqual([line(), controlsOf(page.state).isLost], ['Die KI ist nicht geladen', true]);
  page.side.retry();
  assert.equal(page.brought, 1);
  stands('loading', 0);
  stands('ready', 1);
  page.side.auto(false);
  await until(clock, page, waits);
  assert.notEqual(line(), 'Die KI ist nicht geladen');
  // One answer too late, in the middle of a deal.
  network.fails = 'late';
  page.side.nextMove();
  await until(clock, page, ({ now, held }) => now.choices.length > 1 && held.tip?.missing === 'late' || now.view.phase === 'over');
  assert.deepEqual([line(), controlsOf(page.state).isLost], ['Die KI braucht zu lange', true]);
  const { moves } = page.record;
  page.side.auto(true);
  for (let second = 0; second < 20; second++) { clock.pass(1000); page.side.nextMove(); await settled(); }
  assert.deepEqual(page.record.moves, moves);
  network.fails = null;
  page.side.auto(false);
  page.side.retry();
  await until(clock, page, waits);
  assert.equal(page.brought, 1, 'it is there, and is only asked again');
  page.side.dispose();
});

test('whoever says that he plays where the KI was sure to pass names his game himself', async t => {
  const clock = clockFor(t), network = byChance(move => (move === NO ? 9 : 0)), page = atSide({ network, seed: 9 });
  await until(clock, page, state => waits(state) && state.now.choices.includes(YES));
  page.side.auto(true);
  page.side.press('yes');
  assert.equal(page.state.watch.isAuto, false, 'a word of your own stops what goes by itself');
  page.side.auto(true);
  await until(clock, page, ({ now, held }) => now.view.phase === 'name' && now.choices.length > 0 && held.tip?.missing === 'passed');
  assert.equal(pictureOf(page.state, page.settings).line, 'Die KI hätte gepasst. Dein Spiel?');
  const { moves } = page.record, [game] = page.state.now.choices, faint = { isAuto: false, canRun: false, canStep: false, hasMore: false, isLost: false };
  for (const go of [() => {}, () => page.side.nextMove(), () => page.side.auto(true), () => page.side.pick(game - NAME), () => page.side.auto(true)]) {
    go();
    clock.pass(10_000);
    assert.deepEqual([controlsOf(page.state), page.record.moves], [faint, moves], 'nothing that would do nothing looks as if it did');
  }
  page.side.press('name');
  assert.equal(page.record.moves[moves.length], game);
  await until(clock, page, waits);
  assert.deepEqual([controlsOf(page.state).canRun, controlsOf(page.state).canStep], [true, true]);
  page.side.dispose();
});

/** Whether nothing can be said there but Kontra or no. */
function isTimed({ seat, cards, moves }, at) {
  const deal = Deal.restore(RULES, seat, cards, moves.slice(0, at)), choices = [...deal.choices()];
  deal.free();
  return choices.includes(KONTRA) && choices.every(move => move >= NO);
}
/** Whole deals as they are kept, played by chance, but not as Touts alone. */
function deals(count, seed) {
  const random = chance(seed), word = () => Math.floor(random() * 2 ** 32);
  return Array.from({ length: count }, (_, n) => {
    const seat = n % 4, deal = Deal.fresh(RULES, seat, word(), word());
    while (deal.turn() >= 0) deal.play(deal.question().mask[KONTRA] && random() < .4 ? KONTRA : deal.plain(random()));
    const kept = { deal: n + 1, seat, ...deal.record(), paid: deal.bill()?.paid[0] ?? 0 }, bill = deal.bill();
    deal.free();
    return { kept, bill };
  });
}
const stepsOf = ({ seat, cards, moves }) => { const review = Review.of(RULES, seat, cards, moves), steps = review.steps(); review.free(); return steps; };

test('a deal played on from any of your decisions with the moves of then ends as it ended then, as often as you like', async t => {
  let begun = 0, thrown = 0;
  const kinds = new Set();
  for (const { kept, bill } of deals(40, 6)) for (const [nth, step] of stepsOf(kept).entries()) {
    const clock = clockFor(t), opponent = deal => kept.moves[deal.record().moves.length], page = atSide({ from: { kept, at: step.at, isThrown: !bill, points: null }, opponent, settings: { pace: 'flott' } });
    /** You do what you did then, and your silence would say no as well. */
    const over = () => until(clock, page, ({ now }) => {
      if (now.choices.length) page.side.play(kept.moves[page.record.moves.length]);
      return page.state.now.stage === 'thrown' || isBill(page.state);
    });
    assert.deepEqual([page.record.moves, page.record.cards], [kept.moves.slice(0, step.at), kept.cards], 'it begins before that move');
    for (const _ of [1, 2]) {
      await over();
      const { now, then } = page.state;
      assert.deepEqual([page.record.moves, now.bill?.paid ?? null, now.bill?.points ?? null, then.paid], [kept.moves, bill?.paid ?? null, bill?.points ?? null, kept.paid], `deal ${kept.deal}, step ${nth}`);
      clock.pass(60_000);
      assert.deepEqual([page.state.now.deal, page.record.moves.length], [kept.deal, kept.moves.length], 'and no other deal comes after it');
      page.side.press('again');
      assert.deepEqual([page.record.moves, page.state.held.sheet], [kept.moves.slice(0, step.at), null]);
    }
    page.side.dispose();
    assert.equal(clock.timers, 0);
    t.mock.restoreAll();
    begun++;
    kinds.add(step.kind);
    if (!bill) thrown++;
  }
  assert.ok(begun > 200 && thrown > 0 && ['say', 'name', 'kontra', 'card'].every(kind => kinds.has(kind)), `${begun} ${thrown} ${[...kinds]}`);
});

test('the opponents that are set move there, your Kontra has all the time, and there are tips as they are set', async t => {
  // One of those who do not lead, for only they had but a moment to answer when it counted.
  const [{ kept }, step] = deals(40, 6).flatMap(one => stepsOf(one.kept).filter(({ kind, at }) => kind === 'kontra' && isTimed(one.kept, at)).map(step => [one, step]))[0];
  const clock = clockFor(t), page = atSide({ from: { kept, at: step.at, isThrown: false, points: 71 }, settings: { tips: 'wunsch' } });
  clock.pass(0);
  await until(clock, page, ({ now }) => now.choices.includes(KONTRA));
  const { at } = page.state.now;
  for (let second = 0; second < 60; second++) { clock.pass(1000); await settled(); }
  assert.deepEqual([page.state.now.at, page.state.now.window, page.state.now.choices.includes(KONTRA)], [at, null, true], 'it is the very decision that one has come for');
  assert.equal(askedBy(page.state, page.settings), 'tip');
  page.side.press('tip');
  await until(clock, page, ({ held }) => held.tip?.state === 'there');
  assert.equal(askedBy(page.state, page.settings), 'more');
  page.side.press('no');
  const { signal } = new AbortController(), length = page.record.moves.length;
  await until(clock, page, state => { if (state.now.choices.length) page.side.play(state.now.choices[0]); return isBill(state); });
  const { moves } = page.deals[0].over, deal = Deal.restore(RULES, kept.seat, kept.cards, []);
  for (const [nth, move] of moves.entries()) {
    if (nth >= length && deal.turn() > 0) assert.equal(move, await strong(page.advise)(deal, signal));
    deal.play(move);
  }
  page.side.dispose();
});

test('there too you are warned of a card that you lift, and behind a tip it is counted what each card costs; and the others play the same with any help', async t => {
  const [{ kept }, step] = deals(40, 6).flatMap(one => stepsOf(one.kept).filter(({ kind }) => kind === 'card').map(step => [one, step]))[0], isKnown = ({ held: { tip } }) => tip && tip.state !== 'none' && tip.state !== 'asked' && !tip.weighing, played = [];
  const seen = { warned: 0, quiet: 0, rows: 0 };
  // Of each card that may go another one of those that lie there is played.
  for (const nth of [0, 1, 2, 3]) for (const tips of ['aus', 'warnen', 'immer']) {
    const clock = clockFor(t), page = atSide({ from: { kept, at: step.at, isThrown: false, points: 71 }, settings: { tips, pace: 'flott' } }), { side } = page, picture = () => pictureOf(page.state, page.settings);
    while (!isBill(page.state)) {
      await until(clock, page, state => isBill(state) || state.now.choices.some(move => move < NO) && state.now.view.phase === 'play');
      const { now } = page.state, { choices } = now;
      if (isBill(page.state)) break;
      if (choices.length > 1 && tips !== 'aus') {
        await until(clock, page, isKnown);
        if (tips === 'immer') {
          side.press('more');
          await until(clock, page, isKnown);
          const { costs, rows } = moreOf(page.state.now, page.state.held.tip), isLate = now.view.won.some(Boolean);
          assert.deepEqual([costs, !isLate || rows.length === choices.length], [isLate ? 'there' : null, true]);
          seen.rows += rows.filter(({ less }) => less).length;
          side.sheet(null);
        } else for (const card of choices) {
          side.lift(card);
          const { line, ask } = picture(), { costs, against } = page.state.held.tip, isWarned = Boolean(costs?.[card]) || against.includes(card);
          assert.equal(/^(Kostet im Schnitt|Die KI rät ab)/.test(line), isWarned, line);
          if (isWarned) { assert.equal(ask.words, 'Tipp'); seen.warned += 1; } else seen.quiet += 1;
        }
      }
      side.play(choices[(now.at + nth) % choices.length]);
      await settled();
    }
    played.push(page.deals[0].over.moves);
    side.dispose();
    t.mock.restoreAll();
  }
  for (let nth = 0; nth < played.length; nth += 3) assert.deepEqual([played[nth + 1], played[nth + 2]], [played[nth], played[nth]]);
  assert.ok(seen.warned > 3 && seen.quiet > 3 && seen.rows > 3, JSON.stringify(seen));
});

test('a deal that is thrown in this time has its ways on at the table, and says what it was then', async t => {
  const [{ kept }, step] = deals(80, 6).flatMap(one => stepsOf(one.kept).filter(({ kind, move }) => kind === 'say' && move === YES && one.bill).map(step => [one, step]))[0];
  const clock = clockFor(t), page = atSide({ from: { kept, at: step.at, isThrown: false, points: 71 }, opponent: () => NO }), all = upTo(kept, step.at, RULES);
  assert.deepEqual([all.moves, all.totals], [kept.moves.slice(0, step.at), [0, 0, 0, 0]]);
  await until(clock, page, ({ now }) => { if (now.choices.length) page.side.press('pass'); return now.stage === 'thrown' || now.view.game; });
  if (page.state.now.stage === 'thrown') {
    const { left, right, line, seats } = pictureOf(page.state, SET);
    assert.deepEqual([left.id, right.id, seats.map(({ total }) => total)], ['again', 'done', ['', '', '', '']]);
    assert.match(line, /^Übung\. Damals [+−]\d+$/, 'there are no Augen beside which those of then would say anything');
    page.side.press('done');
    assert.equal(page.done, 1);
  }
  page.side.dispose();
  assert.ok(page.done, 'somebody else had played');
});

test('your own table stands still behind it, with all the time for Kontra after that, and what the browser keeps stays byte for byte', async t => {
  const clock = clockFor(t), own = await sitDown(clock, { Deal, random: chance(12), players: [null, ...Array(3).fill(deal => (deal.question().mask[YES] ? YES : deal.plain(.5)))] });
  for (let turn = 0; own.state.window === null && turn < 5000; turn++) {
    if (own.state.stage === 'bill') own.session.next();
    else if (own.state.choices.length) own.session.choose(own.state.choices[0]);
    clock.pass(50);
  }
  assert.notEqual(own.state.window, null);
  clock.pass(4000);
  const keeps = () => JSON.stringify([...own.site.records]), before = keeps(), { at, view } = own.state;
  own.session.hold('away', true);
  for (const [{ kept, bill }] of [deals(1, 3)]) for (const from of [null, { kept, at: stepsOf(kept)[0].at, isThrown: !bill, points: null }]) {
    const page = atSide({ from, seed: 2, settings: { tips: 'immer' } });
    await until(clock, page, state => { if (from ? state.now.choices.length : waits(state)) { if (from) page.side.play(state.now.choices[0]); else page.side.nextMove(); } return isBill(state) || state.now.stage === 'thrown'; });
    page.side.dispose();
  }
  assert.deepEqual([keeps(), own.state.at, own.state.view], [before, at, view]);
  own.session.hold('away', false);
  assert.equal(own.state.window, 6000);
  own.close();
});

test('a page that nobody sees waits, and one that is left tells nothing more', async t => {
  const clock = clockFor(t), page = atSide({ seed: 7 });
  page.side.auto(true);
  await until(clock, page, waits);
  page.side.seen(false);
  const { moves } = page.record;
  for (let second = 0; second < 30; second++) { clock.pass(1000); await settled(); }
  assert.deepEqual(page.record.moves, moves);
  page.side.seen(true);
  await until(clock, page, () => page.record.moves.length > moves.length);
  page.side.dispose();
  const { length } = page.told;
  page.network.status = READY;
  page.side.look();
  clock.pass(60_000);
  await settled();
  assert.deepEqual([page.told.length, clock.timers], [length, 0]);
});

test('whoever keeps count of the cards does so there too: from the first card on, with what a lifted one does, and what has become certain stands in the line for a moment', async t => {
  let news = 0, does = 0, fields = 0;
  for (let seed = 1; seed < 6; seed++) {
    const clock = clockFor(t), page = atSide({ seed, settings: { tally: true } });
    for (const end = clock.now + 300_000; !isBill(page.state) && clock.now < end;) {
      const { now, held } = page.state, picture = pictureOf(page.state, page.settings);
      if (now.stage === 'play' || now.stage === 'full') { assert.equal(picture.fields !== null, held.tally !== null); fields += Number(picture.fields !== null); }
      if (held.news && !held.why && !held.last && now.stage === 'play') { news++; assert.notEqual(picture.line, 'Die KI spielt für dich'); }
      if (waits(page.state)) {
        if (now.view.phase === 'play' && now.choices.length > 1 && held.tally) {
          page.side.lift(now.choices[0]);
          assert.deepEqual([page.state.held.does !== null, page.state.held.news], [true, null]);
          does++;
          page.side.hurry();
        }
        page.side.nextMove();
      }
      clock.pass(100);
      await settled();
    }
    page.side.dispose();
    assert.equal(clock.timers, 0);
    t.mock.restoreAll();
  }
  assert.ok(news > 5 && does > 5 && fields > 100, `${news} ${does} ${fields}`);
});

test('counting that is switched on or off in another window comes and goes there at once, with the sheet behind it, and the KI is asked by the position of that table', async t => {
  const clock = clockFor(t), page = atSide({ seed: 2, settings: { tally: true } }), isTurn = state => waits(state) && state.now.view.phase === 'play' && state.now.choices.length > 1 && state.now.view.won.some(tricks => tricks > 0);
  await until(clock, page, state => { if (waits(state) && !isTurn(state)) page.side.nextMove(); if (isBill(state)) page.side.nextDeal(); return isTurn(state); });
  const { tally } = page.state.held, own = Deal.restore(RULES, (5 - page.deals.length % 4) % 4, page.record.cards, page.record.moves);
  assert.ok(tally);
  assert.deepEqual(page.side.peek(seen => seen.question()), own.question());
  assert.deepEqual(tally, own.tally());
  own.free();
  page.side.sheet('out');
  page.settings.tally = false;
  page.side.recount();
  assert.deepEqual([page.state.held.tally, page.state.held.news, page.state.held.sheet, pictureOf(page.state, page.settings).fields], [null, null, null, null]);
  const { moves } = page.record;
  page.side.nextMove();
  assert.equal(page.record.moves.length > moves.length, true, 'and nothing holds the game');
  await until(clock, page, isTurn);
  page.settings.tally = true;
  const [card] = page.state.now.choices;
  page.side.lift(card);
  page.side.recount();
  assert.ok(page.state.held.tally && page.state.held.does && pictureOf(page.state, page.settings).fields);
  page.side.dispose();
  assert.deepEqual([page.side.peek(() => 1), clock.timers], [null, 0]);
});

test('nothing stays behind of a table that is left, or whose deal is begun again: no engine, no timer, no question, no word', async t => {
  const [{ kept }, step] = deals(40, 6).flatMap(one => stepsOf(one.kept).filter(({ kind }) => kind === 'card').map(step => [one, step]))[0], from = { kept, at: step.at, isThrown: false, points: 71 };
  const clock = clockFor(t);
  for (const isAgain of [false, true]) {
    const page = atSide({ from, settings: { tips: 'immer' } });
    await until(clock, page, ({ held }) => held.tip?.state === 'there');
    if (isAgain) {
      page.side.press('again');
      assert.deepEqual(page.deals.map(({ isFree }) => isFree), [true, false]);
      await until(clock, page, ({ held }) => held.tip?.state === 'there');
    }
    // The line says why a card may not go, and would be cleared in a moment.
    page.side.closed(null);
    assert.ok(page.state.held.why);
    const { length } = page.told;
    page.side.dispose();
    assert.deepEqual([page.told.length, clock.timers, page.deals.every(({ isFree }) => isFree)], [length, 0, true]);
  }
  for (const [here, network] of [[null, byChance()], [from, byChance()]]) {
    const page = atSide({ from: here, network, settings: { tips: 'immer' } });
    network.holds = true;
    await until(clock, page, ({ now }) => now.choices.length > 1 && network.signals.length > 0);
    page.side.dispose();
    assert.deepEqual([network.signals.every(({ aborted }) => aborted), clock.timers], [true, 0]);
  }
});

test('picking a game stops what goes by itself; and in an exercise whoever asks for a tip is told why it does not come', async t => {
  const clock = clockFor(t), page = atSide({ seed: 3, network: byChance(move => (move === YES ? 9 : 0)) });
  await until(clock, page, state => { const isNaming = waits(state) && state.now.view.phase === 'name' && state.now.choices.length > 1; if (waits(state) && !isNaming) page.side.nextMove(); if (isBill(state)) page.side.nextDeal(); return isNaming; });
  page.side.auto(true);
  page.side.pick(page.state.now.choices[0] - NAME);
  assert.equal(page.state.watch.isAuto, false);
  page.side.dispose();
  const [{ kept }, step] = deals(40, 6).flatMap(one => stepsOf(one.kept).filter(({ kind }) => kind === 'card').map(step => [one, step]))[0], network = byChance();
  const again = atSide({ from: { kept, at: step.at, isThrown: false, points: 71 }, network, settings: { tips: 'wunsch' }, opponent: deal => deal.plain(.5) });
  await until(clock, again, ({ now }) => now.choices.length > 1);
  network.fails = 'late';
  again.side.press('tip');
  await until(clock, again, ({ held }) => held.why?.missing === 'late', 5000);
  again.side.dispose();
});
