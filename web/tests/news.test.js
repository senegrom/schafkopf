/** What has become certain, as it is told in the line: through whole deals at every pace, the line still says who takes each trick, and soon that it is your turn. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { newsOf } from '../src/lib/counting.js';
import { Teller } from '../src/lib/news.js';
import { show } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { LINE, newsOut, takes } from '../src/lib/words.de.js';
import { clockFor } from './fixtures/clock.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';

const FREE = [1, 2, 3].map(place => ({ what: 'free', places: [place], suit: null })), [ONE, TWO, THREE] = FREE, THEIRS = { isFull: false, isYours: false }, YOURS = { isFull: false, isYours: true }, FULL = { isFull: true, isYours: false };
/** What is told, by the time at which it comes. */
function teller(t) {
  const clock = clockFor(t), told = [], one = new Teller(news => told.push([clock.now, news && news.places[0]]));
  return { clock, one, next: () => told.splice(0) };
}

test('one thing after another stands there for two seconds', t => {
  const { clock, one, next } = teller(t);
  one.look([ONE, TWO], THEIRS);
  clock.pass(700);
  one.look([], THEIRS);
  clock.pass(5000);
  assert.deepEqual(next(), [[0, 1], [2000, 2], [4000, null]]);
  one.look([ONE, TWO], THEIRS);
  clock.pass(100);
  one.drop();
  clock.pass(5000);
  assert.deepEqual([next(), clock.timers], [[[5700, 1], [5800, null]], 0]);
});

test('while a full trick lies there it waits, and what nobody can have read yet comes once more', t => {
  const { clock, one, next } = teller(t);
  one.look([ONE], THEIRS);
  clock.pass(700);
  one.look([TWO], FULL);
  clock.pass(1400);
  one.look([], THEIRS);
  clock.pass(5000);
  assert.deepEqual(next(), [[0, 1], [700, null], [2100, 1], [4100, 2], [6100, null]]);
  one.look([ONE], THEIRS);
  clock.pass(1200);
  one.look([], FULL);
  clock.pass(1400);
  one.look([], THEIRS);
  assert.deepEqual(next().map(([, news]) => news), [1, null], 'that has been read');
});

test('once it is your turn only the newest is told, and nothing after it', t => {
  const { clock, one, next } = teller(t);
  one.look([ONE, TWO], THEIRS);
  clock.pass(700);
  one.look([THREE], YOURS);
  clock.pass(9000);
  assert.deepEqual(next(), [[0, 1], [700, 3], [2700, null]]);
  one.look([ONE, TWO], THEIRS);
  clock.pass(700);
  one.look([], YOURS);
  clock.pass(9000);
  assert.deepEqual(next().map(([at, news]) => [at - 9700, news]), [[0, 1], [2000, null]], 'what stands there has its time');
  one.look([ONE, TWO], FULL);
  clock.pass(1400);
  one.look([], YOURS);
  clock.pass(9000);
  assert.deepEqual(next().map(([, news]) => news), [2, null]);
});

/** As the page shows a deal: a picture after every card, and the full trick for its own time. */
function* pictures(count, pace, clock) {
  for (let number = 0; number < count; number += 1) {
    const deal = Deal.fresh(RULES, number % 4, number, 47), random = chance(number + 1);
    let held = { lifted: null, picked: null, tout: false, last: false, why: null, sheet: null, waits: false, tip: null, part: null, decided: false, review: null, asked: null, explains: false, tally: null, news: null, does: null, guess: null }, tricks = 0;
    const one = new Teller(news => { held = { ...held, news }; });
    const picture = (stage, added = []) => {
      const view = deal.view(), choices = stage === 'play' ? deal.choices() : [];
      if (held.tally) one.look(added, { isFull: stage === 'full', isYours: choices.length > 0 }); else one.drop();
      return { view, choices, added, line: more => show({ stage, view, choices, bill: null, deal: 1, totals: [0, 0, 0, 0], window: null, stands: false, anew: false, at: 1 }, { ...held, ...more }, { tips: 'aus', shares: false, tally: true, offered: 3, offeredIn: null }).line };
    };
    while (deal.turn() >= 0) {
      deal.play(deal.plain(random()));
      const view = deal.view(), tally = deal.tally(), all = view.won.reduce((sum, won) => sum + won, 0), added = newsOf(held.tally, tally, view);
      held = { ...held, tally };
      if (!tally) { one.drop(); continue; }
      if (all > tricks) {
        yield { ...picture('full', added), isFull: true, stands: 1400 * pace };
        clock.pass(1400 * pace);
        tricks = all;
        if (deal.turn() >= 0) yield { ...picture('play'), isFull: false, stands: 700 * pace };
      } else yield { ...picture('play', added), isFull: false, stands: 700 * pace };
      clock.pass(700 * pace);
    }
    one.drop();
    deal.free();
  }
}

test('while you count, the line says of every full trick who takes it, all the time, and within two seconds that it is your turn', t => {
  const clock = clockFor(t), seen = { tricks: 0, news: 0, turns: 0, waited: 0 };
  for (const pace of [1, .5]) for (const { view, choices, added, line, isFull, stands } of pictures(60, pace, clock)) {
    if (isFull) {
      assert.equal(line(), takes(view.last.best));
      assert.equal(line({ news: ONE }), takes(view.last.best));
      // Nothing takes its place as long as it lies there.
      clock.pass(stands - 1);
      assert.equal(line(), takes(view.last.best));
      seen.tricks += 1;
      seen.news += Number(added.length > 0);
    } else if (choices.length > 1) {
      seen.waited += Number(![LINE.lead, LINE.follow].includes(line()));
      if (added.length) assert.equal(line(), newsOut(added[0]));
      clock.pass(2000);
      assert.ok([LINE.lead, LINE.follow].includes(line()), line());
      seen.turns += 1;
    }
  }
  assert.ok(seen.tricks > 600 && seen.news > 80 && seen.turns > 350 && seen.waited > 100, JSON.stringify(seen));
});
