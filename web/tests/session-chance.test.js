import assert from 'node:assert/strict';
import test from 'node:test';
import { clockFor, settled } from './fixtures/clock.js';
import { assertSaved, chance, sitDown } from './fixtures/evening.js';
import { MadeUpDeal } from './fixtures/made-up-deal.js';
import { browser } from './fixtures/storage.js';

// The session with everything that can happen to it in any order: time passes, you act, tap, open sheets, leave the page and come back to it, load it again
// or open it twice; the players answer at once, late, in the wrong order or not at all. After each step the rules hold that must never break, and in the
// end the game still goes on. A failure names its number, and `node --test` repeats it exactly.
const EVENINGS = Number(process.env.EVENINGS ?? 400), STEPS = 150;
const PAUSES = { dealt: 600, say: 900, named: 1600, play: 700, full: 1400, thrown: 1800, sie: 3000 };
const FOLLOWS = {
  dealt: ['say', 'sie'], say: ['say', 'named', 'thrown'], named: ['named', 'play'], play: ['play', 'full', 'named'], full: ['play', 'bill'], sie: ['bill'],
  thrown: ['dealt'], bill: ['dealt'],
};
const lying = ({ view }) => view.trick?.cards.filter(card => card !== null).length ?? 0;
/** How much of a deal has been heard and seen. */
const told = ({ view }) => view.said.length + 4 * view.won.reduce((sum, won) => sum + won, 0) + lying(view.trick ? { view } : { view });

test('in whatever order things happen, the game stays whole and goes on', async t => {
  const clock = clockFor(t), seen = {};
  for (let evening = 1; evening <= EVENINGS; evening += 1) {
    try {
      await walk(clock, evening, seen);
    } catch (error) {
      error.message = `evening ${evening}: ${error.message}`;
      throw error;
    }
    assert.deepEqual([MadeUpDeal.alive, clock.timers], [0, 0], `evening ${evening} leaves nothing behind`);
  }
  // The walk has been everywhere.
  const rare = Object.entries(seen).filter(([, times]) => times < EVENINGS / 20);
  assert.deepEqual(rare, [], JSON.stringify(seen));
  for (const what of ['kontra', 're', 'tout', 'kept back', 'conflict', 'reload', 'thrown', 'bill', 'silence', 'late answer', 'failed answer', 'held answer', 'two windows', 'restart']) assert.ok(seen[what], `${what}: ${JSON.stringify(seen)}`);
});

async function walk(clock, evening, seen) {
  const random = chance(evening * 7919), below = n => Math.floor(random() * n), pick = list => list[below(list.length)];
  const count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  const site = browser({ isSlow: evening % 2 === 0 }), thinking = [], pages = [];

  /** Any move that is open, "Weiter" and "Nein" more often than not, so that games come about. */
  const move = deal => {
    const { mask } = deal.question(), open = [...mask.keys()].filter(n => mask[n]);
    return open.includes(32) && random() < 0.6 ? 32 : pick(open);
  };
  const quick = move, slow = (deal, signal) => new Promise((resolve, reject) => { thinking.push({ resolve, reject, signal, move: move(deal) }); });
  const mixed = (deal, signal) => (random() < 0.5 ? quick(deal) : slow(deal, signal));
  const players = [null, ...[1, 2, 3].map(() => pick([quick, quick, mixed, slow]))];

  /** Opens a window. Its first picture has nothing before it. */
  async function open() {
    let page = null;
    page = await sitDown(clock, { site, players, random, onChange: state => { if (page) watch(page, state); } });
    Object.assign(page, { held: new Set(), running: 0, last: { state: page.state, at: 0, isCut: false }, chosen: null, isRestarted: false, isOpen: true });
    pages.push(page);
    return page;
  }

  /** Every picture after that, as it comes. */
  function watch(page, state) {
    const { last } = page;
    const isSameDeal = state.deal === last.state.deal && told(state) >= told(last.state) && !page.isRestarted;
    if (!isSameDeal) {
      assert.deepEqual([state.stage, told(state)], ['dealt', 0]);
      if (!page.isRestarted) {
        assert.equal(state.deal, last.state.deal + 1);
        const paid = last.state.bill?.paid ?? [0, 0, 0, 0];
        assert.deepEqual(state.totals, last.state.totals.map((total, place) => total + paid[place]), 'paid once');
      }
    } else {
      const more = told(state) - told(last.state), isSame = state.stage === last.state.stage;
      assert.ok(more <= 1, 'one thing at a time');
      assert.ok(isSame || FOLLOWS[last.state.stage].includes(state.stage), `${last.state.stage} -> ${state.stage}`);
      assert.deepEqual(state.totals, last.state.totals);
      if (more) heard(page, state);
      else if (!isSame) assert.ok(last.isCut || page.running - last.at >= PAUSES[last.state.stage], `${last.state.stage} had its time`);
    }
    check(state);
    const isNew = !isSameDeal || state.stage !== last.state.stage || told(state) !== told(last.state);
    page.last = { state, at: isNew ? page.running : last.at, isCut: isNew ? false : last.isCut };
    page.isRestarted = false;
    count(state.stage);
  }

  /** Something was said or played: by you only what you chose or what was the only thing left, and by the others not before its time. */
  function heard(page, state) {
    const { last } = page, said = state.view.said.length > last.state.view.said.length ? state.view.said.at(-1) : null;
    const trick = state.stage === 'full' ? state.view.last : state.view.trick, before = last.state.view.trick?.cards ?? [null, null, null, null];
    const place = said ? said.place : trick.cards.findIndex((card, at) => card !== null && before[at] === null);
    if (said) count(said.word);
    if (place === 0) {
      const isForced = !said && last.state.view.hand.length === 1;
      if (!isForced) assert.ok(page.chosen !== null, 'nobody speaks or plays for you');
      if (!isForced && !said) assert.equal(trick.cards[0], page.chosen);
      page.chosen = null;
    } else {
      if (page.chosen !== null && said) count('kept back');
      if (said) page.chosen = null;
      assert.ok(last.isCut || page.running - last.at >= PAUSES[last.state.stage], `${last.state.stage} had its time before place ${place} came`);
    }
  }

  /** What holds of every single picture. */
  function check({ stage, view, choices, window, bill, anew }) {
    assert.equal(anew, false);
    assert.equal(bill !== null, stage === 'bill');
    const isQuestion = ['kontra', 're'].includes(view.phase), cards = choices.filter(choice => choice < 32);
    if (window !== null) assert.ok(isQuestion && choices.includes(57) && !cards.length && window > 0 && window <= 3000, `${window} ms for ${choices}`);
    if (choices.length) assert.ok(!['dealt', 'thrown', 'sie', 'bill'].includes(stage));
    if (stage === 'full' || stage === 'thrown' || stage === 'bill') assert.equal(view.trick, null);
    if (stage === 'thrown') assert.equal(view.game, null);
  }

  const alive = () => pages.filter(page => page.isOpen && !page.told.includes('conflict'));
  const acts = {
    time(_, ms = pick([10, 300, 700, 1500, 3200])) {
      // The time of a held game stands still. Several windows live by one clock.
      const step = 10;
      for (let passed = 0; passed < ms; passed += step) {
        for (const other of alive()) if (!other.held.size) other.running += step;
        const windows = alive().map(({ state }) => state.window);
        clock.pass(step);
        alive().forEach((other, at) => { if (windows[at] !== null && windows[at] !== undefined && other.state.window === null) count('silence'); });
      }
    },
    choose(page) {
      const { choices } = page.state;
      if (!choices.length) return;
      const choice = pick(choices), { phase } = page.state.view;
      page.last.isCut = true;
      // A no to Kontra or Re is heard by nobody, and one to the late Tout lets the card go that was chosen before it.
      if (choice !== 32 || phase === 'say') page.chosen = choice;
      else if (phase !== 'tout') page.chosen = null;
      page.session.choose(choice);
    },
    hurry(page) {
      if (!page.held.size && page.state.window === null) page.last.isCut = true;
      page.session.hurry();
    },
    hold(page) {
      const reason = pick(['sheet', 'last', 'away']), on = !page.held.has(reason) && random() < 0.5;
      if (on) page.held.add(reason); else page.held.delete(reason);
      page.session.hold(reason, on);
    },
    release(page) {
      for (const reason of page.held) page.session.hold(reason, false);
      page.held.clear();
    },
    answer(page) {
      if (!thinking.length) return;
      const [{ resolve, reject, signal, move: answer }] = thinking.splice(below(thinking.length), 1);
      if (signal.aborted) count('late answer');
      else if (page.held.size) count('held answer');
      if (random() < 0.1) { count('failed answer'); reject(new Error('lost')); } else resolve(answer);
    },
    next(page) { page.session.next(); },
    restart(page) {
      if (random() > 0.1) return;
      count('restart');
      page.isRestarted = true;
      page.chosen = null;
      page.session.restart();
    },
    async reload(page) {
      if (random() > 0.2) return;
      count('reload');
      const { state } = page;
      page.session.dispose();
      page.isOpen = false;
      const again = await open();
      if (page.isOwner) assert.deepEqual([again.state.view, again.state.totals, again.state.deal], [state.view, state.totals, state.deal]);
    },
    async window() {
      if (random() > 0.1 || alive().length > 1) return;
      count('two windows');
      await open();
    },
    news() { site.deliver(); },
  };
  const OFTEN = ['time', 'time', 'time', 'time', 'choose', 'choose', 'choose', 'hurry', 'hold', 'release', 'answer', 'answer', 'next', 'restart', 'reload', 'window', 'news'];

  await open();
  for (let step = 0; step < STEPS; step += 1) {
    let page = pick(alive());
    if (!page) {
      // "Hier weiterspielen", where the last window has just been stopped by one that is closed by now.
      page = await open();
    }
    const act = pick(OFTEN), before = new Map(alive().map(other => [other, { pictures: other.shown.length, isHeld: other.held.size > 0 }]));
    await acts[act](page);
    await settled();
    for (const [other, { pictures, isHeld }] of before) {
      if (isHeld && other.isOpen && other.held.size && ['time', 'answer', 'hurry', 'news'].includes(act)) assert.equal(other.shown.length, pictures, `${act} moves nothing while the game is held`);
    }
    for (const other of alive()) if (other.isOwner) assertSaved(other, other.state);
    const conflicts = pages.filter(other => other.told.length).length;
    if (conflicts) seen.conflict = (seen.conflict ?? 0) + 1;
    assert.ok(pages.every(other => other.told.length <= 1), 'told once');
    assert.ok(clock.timers <= alive().filter(other => !other.held.size).length, 'one timer a window, and none while it is held');
  }

  // Whatever has happened, whoever plays on comes to a bill and to the next deal.
  site.deliver();
  for (const page of alive().slice(1)) { page.session.dispose(); page.isOpen = false; }
  const page = alive()[0] ?? await open();
  acts.release(page);
  const { deal } = page.state;
  for (let step = 0; page.state.deal < deal + 2; step += 1) {
    assert.ok(step < 2000, `it goes on from ${page.state.stage}, ${page.state.view.phase}`);
    for (const { resolve, move: answer } of thinking.splice(0)) resolve(answer);
    await settled();
    acts.time(page, 3200);
    if (page.state.choices.length) acts.choose(page);
    if (page.state.stage === 'bill') page.session.next();
    await settled();
  }
  page.session.dispose();
}
