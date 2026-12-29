/** The side table (aside.js, watcher.js, side-screen.js): what the KI plays at your seat, a deal once more from any of your decisions on, and that nothing of it stays. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { upTo } from '../src/lib/aside.js';
import { strong } from '../src/lib/players.js';
import { askedBy, controlsOf, pictureOf } from '../src/lib/side-screen.js';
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
    assert.deepEqual([picture.ask, controlsOf(page.state)], [null, { isAuto: false, isReady: true, hasMore: held.tip.state === 'there', isLost: false }]);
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
    page.side.sheet('more');
    clock.pass(20_000);
    assert.equal(count(), 0, 'whoever reads on has his time');
    page.side.sheet(null);
    clock.pass(ms - 1);
    assert.equal(count(), 0);
    clock.pass(1);
    assert.ok(count() > 0, pace);
    page.side.auto(false);
    await until(clock, page, state => waits(state) || isBill(state));
    const before = page.record.moves;
    clock.pass(20_000);
    await settled();
    assert.deepEqual(page.record.moves, before);
    page.side.auto(true);
    await until(clock, page, isBill);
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

test('until the KI is there nobody moves and the line says how far it is; where it fails, it says so and can be tried again, and no move of anybody else passes for one of its own', async t => {
  const clock = clockFor(t), network = byChance(), stands = (state, part) => { network.status = { state, part }; page.side.look(); };
  network.status = { state: 'loading', part: .41 };
  const page = atSide({ network, seed: 4 }), line = () => pictureOf(page.state, page.settings).line.replaceAll('\u00a0', ' ');
  page.side.auto(true);
  for (let second = 0; second < 60; second++) { clock.pass(1000); page.side.nextMove(); page.side.hurry(); await settled(); }
  assert.deepEqual([page.record.moves, network.asked, line(), controlsOf(page.state).isReady], [[], 0, 'Lädt noch: 41 %', false]);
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
  page.side.press('yes');
  await until(clock, page, ({ now, held }) => now.view.phase === 'name' && now.choices.length > 0 && held.tip?.missing === 'passed');
  assert.equal(pictureOf(page.state, page.settings).line, 'Die KI hätte „Weiter“ gesagt');
  assert.equal(controlsOf(page.state).isLost, false);
  const { moves } = page.record, [game] = page.state.now.choices;
  page.side.nextMove();
  assert.deepEqual(page.record.moves, moves);
  page.side.pick(game - NAME);
  page.side.press('name');
  assert.equal(page.record.moves[moves.length], game);
  page.side.dispose();
});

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
    const clock = clockFor(t), opponent = deal => kept.moves[deal.record().moves.length], page = atSide({ from: { kept, at: step.at, isThrown: !bill }, opponent, settings: { pace: 'flott' } });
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

test('the opponents that are set move there, a no to Kontra has its time as ever, and there are tips as they are set', async t => {
  const [{ kept }, step] = deals(40, 6).flatMap(one => stepsOf(one.kept).filter(({ kind }) => kind === 'kontra').map(step => [one, step]))[0];
  const clock = clockFor(t), page = atSide({ from: { kept, at: step.at, isThrown: false }, settings: { tips: 'wunsch' } });
  clock.pass(0);
  await until(clock, page, ({ now }) => now.choices.includes(KONTRA));
  assert.ok(page.state.now.window > 5000 || page.state.now.choices.some(move => move < NO));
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

test('a deal that is thrown in this time has its ways on at the table, and says what it was then', async t => {
  const [{ kept }, step] = deals(80, 6).flatMap(one => stepsOf(one.kept).filter(({ kind, move }) => kind === 'say' && move === YES && one.bill).map(step => [one, step]))[0];
  const clock = clockFor(t), page = atSide({ from: { kept, at: step.at, isThrown: false }, opponent: () => NO }), all = upTo(kept, step.at, RULES);
  assert.deepEqual([all.moves, all.totals], [kept.moves.slice(0, step.at), [0, 0, 0, 0]]);
  await until(clock, page, ({ now }) => { if (now.choices.length) page.side.press('pass'); return now.stage === 'thrown' || now.view.game; });
  if (page.state.now.stage === 'thrown') {
    const { left, right, line, seats } = pictureOf(page.state, SET);
    assert.deepEqual([left.id, right.id, seats.map(({ total }) => total)], ['again', 'done', ['', '', '', '']]);
    assert.match(line, /^Übung\. Damals [+−]\d+$/);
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
  for (const [{ kept, bill }] of [deals(1, 3)]) for (const from of [null, { kept, at: stepsOf(kept)[0].at, isThrown: !bill }]) {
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
