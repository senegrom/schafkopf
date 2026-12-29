import assert from 'node:assert/strict';
import test from 'node:test';
import { SAVE_KEY } from '../src/lib/store.js';
import { clockFor, settled } from './fixtures/clock.js';
import { assertReloads, CARDS, chance, doubles, plain, playOut, record, sitDown } from './fixtures/evening.js';
import { MadeUpDeal } from './fixtures/made-up-deal.js';
import { browser } from './fixtures/storage.js';

// The made-up deal: who says last that he plays has the game, and whoever leads takes the trick, since each seat holds one suit. Its seats begin with
// whoever leads first. The plain player says "Ich spiele" if nobody has, calls the Eichel-Sau, plays his lowest card, and never says Kontra or Re.
const [WEITER, SPIELE, KONTRA] = [32, 33, 57], NEIN = WEITER;
const RUF_GRAS = 35, RUF_SCHELLEN = 36, WENZ = 37, WENZ_TOUT = 47;
/** You give. Resi leads and plays with the Gras-Sau, which Sepp has, so you and Toni may say Kontra, and are asked last. */
const YOU_GIVE = { seat: 3, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_GRAS] };
/** Toni leads and plays with the Schellen-Sau, which Sepp has. You come next, so on the first card the next one is yours. */
const YOU_ARE_SECOND = { seat: 1, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_SCHELLEN] };
/** Plays a Wenz as soon as he may, so whoever else has not spoken is against him. */
const wenz = deal => (deal.question().mask[WENZ] ? WENZ : deal.plain());
/** You lead. Resi plays with the Schellen-Sau, which Toni has. */
const YOU_LEAD = { seat: 0, moves: [WEITER, SPIELE, WEITER, WEITER, RUF_SCHELLEN] };
const words = ({ view }) => view.said.map(({ place, word }) => `${place} ${word}`);
const lying = ({ view }) => view.trick?.cards ?? null;

test.afterEach(() => {
  const { alive } = MadeUpDeal;
  MadeUpDeal.alive = 0;
  assert.equal(alive, 0, 'every deal is given back');
});

test('a deal goes from picture to picture, each for its time', async t => {
  const clock = clockFor(t);
  for (const [pace, factor] of [['normal', 1], ['ruhig', 1.6], ['flott', 0.5]]) {
    const from = clock.now, page = await sitDown(clock, { pace });
    const at = () => Math.round((clock.now - from) / factor);
    const wait = ms => clock.pass(ms * factor);
    assert.deepEqual([page.state.stage, page.state.deal, page.state.view.dealer, page.state.choices], ['dealt', 1, 3, []], 'you speak and lead first, and Toni gives');
    wait(599);
    assert.equal(page.state.stage, 'dealt');
    wait(1);
    assert.deepEqual([at(), page.state.stage, page.state.choices], [600, 'say', [WEITER, SPIELE]]);
    // Whoever must act has all the time in the world.
    wait(60_000);
    assert.equal(page.shown.length, 2);
    page.session.choose(SPIELE);
    const said = at();
    for (const [ms, more] of [[0, '0 spiele'], [900, '1 weiter'], [1800, '2 weiter'], [2700, '3 weiter']]) {
      wait(said + ms - at() - (ms && 1));
      if (ms) assert.equal(words(page.state).includes(more), false, `${more} not before ${ms}`);
      wait(ms && 1);
      assert.equal(words(page.state).at(-1), more);
    }
    assert.deepEqual([page.state.view.phase, page.state.choices.length], ['name', 13], 'your turn comes with the last word');
    page.session.choose(WENZ);
    const named = at();
    assert.deepEqual([page.state.stage, page.state.view.phase, page.state.choices.length], ['named', 'play', 8], 'nobody says Kontra, and nothing is told of it');
    wait(1599);
    assert.equal(page.state.stage, 'named');
    wait(1);
    assert.deepEqual([at() - named, page.state.stage], [1600, 'play']);
    page.session.choose(page.state.choices[0]);
    const first = at(), then = page.shown.length;
    wait(700 * 2 + 1400 + 700);
    assert.deepEqual(page.shown.slice(then).map(({ at, state }) => `${Math.round((at - from) / factor) - first} ${state.stage}`), ['700 play', '1400 play', '2100 full', '3500 play']);
    page.session.dispose();
  }
});

test('a whole deal: each picture is what is saved, there is never more than one timer, and the bill waits for you', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { onChange: () => assert.ok(clock.timers <= 1) });
  let acts = 0;
  for (let ms = 0; page.state.stage !== 'bill' && ms < 120_000; ms += 100) {
    clock.pass(100);
    assert.ok(clock.timers <= 1);
    if (page.state.choices.length) {
      acts += 1;
      page.session.choose(page.state.choices.at(-1));
    }
  }
  assert.equal(acts, 1 + 1 + 7, 'a word, a game and seven cards; the eighth goes by itself');
  const stages = page.shown.map(({ state }) => state.stage).filter((stage, at, all) => stage !== all[at - 1]);
  assert.deepEqual(stages, ['dealt', 'say', 'named', ...Array.from({ length: 8 }, () => ['play', 'full']).flat(), 'bill']);
  assert.deepEqual([page.state.bill.paid.length, page.state.totals, clock.timers], [4, [0, 0, 0, 0], 0]);
  clock.pass(600_000);
  assert.equal(page.state.stage, 'bill');
  page.session.dispose();
});

test('a tap on the table ends the pause, in every picture that has one, and does nothing where you must act', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record({ ...YOU_GIVE, moves: [...YOU_GIVE.moves, NEIN, NEIN, NEIN, NEIN, 0, NEIN, NEIN, NEIN, NEIN] }) });
  const start = clock.now;
  const seen = [];
  for (let i = 0; i < 12 && !page.state.choices.length; i += 1) {
    seen.push(`${page.state.stage} ${page.state.view.trick?.cards.filter(card => card !== null).length ?? 0}`);
    page.session.hurry();
  }
  assert.deepEqual([seen, clock.now], [['play 1', 'play 2'], start]);
  page.session.hurry();
  assert.equal(lying(page.state).filter(card => card !== null).length, 3, 'your card is yours to play');
  page.session.choose(page.state.choices[0]);
  assert.equal(page.state.stage, 'full');
  page.session.hurry();
  assert.deepEqual([page.state.stage, page.state.view.trick], ['play', null], 'the trick is taken away first');
  page.session.hurry();
  assert.deepEqual([page.state.stage, lying(page.state).filter(card => card !== null).length, clock.now], ['play', 1, start]);
  page.session.dispose();
  // Where you lead, a tap clears the table, and after another one nothing is running any more.
  const yours = await sitDown(clock, { saved: record({ ...YOU_LEAD, moves: [...YOU_LEAD.moves, NEIN, NEIN, NEIN, NEIN, 0, NEIN, NEIN, NEIN, NEIN, 8, 16, 24] }) });
  assert.deepEqual([yours.state.stage, yours.state.choices.length], ['full', 7], 'you may lead before the trick is gone');
  yours.session.hurry();
  yours.session.hurry();
  assert.deepEqual([yours.state.stage, lying(yours.state), clock.timers], ['play', null, 0]);
  yours.session.dispose();
  const fresh = await sitDown(clock);
  fresh.session.hurry();
  assert.equal(fresh.state.stage, 'say');
  fresh.session.dispose();
});

test('nothing goes on while the game is held, by whatever, and then what was left of the pause runs on', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record({ ...YOU_GIVE, moves: [...YOU_GIVE.moves, NEIN, NEIN, NEIN, NEIN] }) });
  clock.pass(1000);
  for (const reason of ['sheet', 'away', 'last']) page.session.hold(reason, true);
  page.session.hold('sheet', true);
  assert.equal(clock.timers, 0);
  const pictures = page.shown.length;
  clock.pass(60_000);
  page.session.hurry();
  page.session.hold('sheet', false);
  page.session.hold('away', false);
  clock.pass(60_000);
  assert.deepEqual([page.shown.length, clock.timers], [pictures, 0], 'one is enough');
  page.session.hold('last', false);
  page.session.hold('last', false);
  page.session.hold('sheet', false);
  assert.equal(clock.timers, 1);
  clock.pass(599);
  assert.equal(page.state.stage, 'named');
  clock.pass(1);
  assert.equal(page.state.stage, 'play');
  page.session.dispose();
});

test('what you do while the game is held is done, and the others wait', async t => {
  const clock = clockFor(t), page = await sitDown(clock);
  clock.pass(600);
  page.session.hold('sheet', true);
  page.session.choose(WEITER);
  assert.deepEqual([words(page.state), clock.timers], [['0 weiter'], 0]);
  clock.pass(10_000);
  assert.deepEqual(words(page.state), ['0 weiter']);
  page.session.hold('sheet', false);
  clock.pass(900);
  assert.deepEqual(words(page.state), ['0 weiter', '1 spiele']);
  page.session.dispose();
});

test('while the last trick is looked at nobody plays, not even you', async t => {
  const clock = clockFor(t), moves = [...YOU_LEAD.moves, NEIN, NEIN, NEIN, NEIN, 0, NEIN, NEIN, NEIN, NEIN, 8, 16, 24];
  const page = await sitDown(clock, { saved: record({ ...YOU_LEAD, moves }) });
  clock.pass(1400);
  const { choices } = page.state;
  assert.deepEqual([page.state.stage, choices.length], ['play', 7]);
  page.session.hold('last', true);
  page.session.choose(choices[0]);
  assert.deepEqual([page.state.choices, page.saved.moves.length, page.state.stands], [[], moves.length, false], 'and there is no time that could stand');
  page.session.hold('last', false);
  assert.deepEqual(page.state.choices, choices);
  page.session.choose(choices[0]);
  assert.deepEqual(lying(page.state), [choices[0], null, null, null]);
  page.session.dispose();
});

test('the pause and the thinking run together: a quick player waits for the pause, a slow one plays as soon as he knows', async t => {
  const clock = clockFor(t), answers = [];
  const slow = () => new Promise(resolve => { answers.push(resolve); });
  const page = await sitDown(clock, { players: [null, slow, slow, slow] });
  clock.pass(600);
  page.session.choose(WEITER);
  assert.equal(answers.length, 1, 'asked at once');
  answers.shift()(SPIELE);
  await settled();
  clock.pass(899);
  assert.deepEqual(words(page.state), ['0 weiter']);
  clock.pass(1);
  assert.deepEqual(words(page.state), ['0 weiter', '1 spiele']);
  clock.pass(5000);
  assert.deepEqual([words(page.state).length, clock.timers, answers.length], [2, 0, 1]);
  answers.shift()(WEITER);
  await settled();
  assert.deepEqual(words(page.state).at(-1), '2 weiter');
  // An answer that comes while the game is held waits too.
  clock.pass(5000);
  page.session.hold('away', true);
  answers.shift()(WEITER);
  await settled();
  assert.equal(words(page.state).length, 3);
  page.session.hold('away', false);
  assert.equal(words(page.state).at(-1), '3 weiter');
  page.session.dispose();
});

test('an answer that comes after the game was closed or begun anew is dropped, and whoever thinks is told', async t => {
  const clock = clockFor(t), asked = [];
  const slow = (deal, signal) => new Promise((resolve, reject) => { asked.push({ resolve, reject, signal }); });
  const page = await sitDown(clock, { players: [null, slow, slow, slow] });
  clock.pass(600);
  page.session.choose(WEITER);
  clock.pass(5000);
  assert.deepEqual([asked.length, asked[0].signal.aborted], [1, false]);
  page.session.restart();
  assert.deepEqual([asked.length, asked[0].signal.aborted], [1, true]);
  asked[0].resolve(SPIELE);
  await settled();
  assert.deepEqual([page.state.stage, page.state.view.said], ['dealt', []]);
  clock.pass(600);
  page.session.choose(WEITER);
  clock.pass(5000);
  const pictures = page.shown.length, moves = page.saved.moves;
  assert.equal(asked[1].signal.aborted, false);
  page.session.dispose();
  assert.equal(asked[1].signal.aborted, true);
  asked[1].reject(new Error('too late'));
  await settled();
  assert.deepEqual([page.shown.length, page.saved.moves, clock.timers], [pictures, moves, 0]);
});

test('if a player fails or answers what cannot be, at once or later, the engine\'s own player moves for him', async t => {
  const clock = clockFor(t);
  const fails = [() => { throw new Error('at once'); }, () => Promise.reject(new Error('later')), () => 99, () => 0, () => -1, () => NaN, () => undefined, () => null, async () => 34, async () => 'x'];
  for (const fail of fails) {
    const page = await sitDown(clock, { players: [null, fail, fail, fail] });
    clock.pass(600);
    page.session.choose(WEITER);
    for (let i = 0; i < 3; i += 1) {
      clock.pass(900);
      await settled();
    }
    assert.deepEqual(words(page.state), ['0 weiter', '1 spiele', '2 weiter', '3 weiter'], String(fail));
    page.session.dispose();
  }
});

// ---- Kontra and Re.

test('asked for Kontra you have six seconds, longer at a slow pace and no shorter at a quick one, and silence means no, but only this once', async t => {
  const clock = clockFor(t);
  for (const [pace, time] of [['ruhig', 9600], ['normal', 6000], ['flott', 6000]]) {
    const page = await sitDown(clock, { saved: record(YOU_GIVE), pace }), from = clock.now;
    assert.deepEqual([page.shown.length, page.state.stage, page.state.choices, page.state.window], [1, 'named', [NEIN, KONTRA], time], 'one picture: the game, and you are asked');
    clock.pass(time - 1);
    assert.deepEqual([page.state.stage, page.shown.length], ['named', 1]);
    clock.pass(1);
    assert.deepEqual([page.state.stage, lying(page.state), page.state.choices, page.state.window], ['play', [null, 0, null, null], [NEIN, KONTRA], time], 'the first card lies, and you are asked again');
    clock.pass(time);
    assert.deepEqual([lying(page.state), page.state.choices, page.state.window], [[null, 0, 8, null], [], null], 'the next card comes at once');
    assert.deepEqual([page.stages(from), page.state.view.said.length], [['0 named', `${time} play`, `${2 * time} play`], 5], 'and nothing is told of any no');
    page.session.dispose();
  }
});

test('a "Nein" before the lead lets the game go on at once, and once the first card lies you are asked again', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(YOU_GIVE) }), from = clock.now;
  clock.pass(500);
  page.session.choose(NEIN);
  assert.deepEqual([page.state.stage, lying(page.state), page.state.choices, page.state.window], ['play', [null, 0, null, null], [NEIN, KONTRA], 6000]);
  clock.pass(300);
  page.session.choose(NEIN);
  assert.deepEqual([lying(page.state), page.state.choices], [[null, 0, 8, null], []]);
  assert.deepEqual(page.stages(from), ['0 named', '500 play', '800 play']);
  page.session.dispose();
  const other = await sitDown(clock, { saved: record(YOU_GIVE) });
  other.session.choose(NEIN);
  other.session.choose(KONTRA);
  assert.deepEqual([words(other.state).at(-1), other.state.view.stake, lying(other.state)], ['0 kontra', 2, [null, 0, null, null]], 'the card may have changed your mind');
  other.session.dispose();
});

test('you are asked in every deal, before the lead and once the first card lies, whoever leads and whatever you have said before', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { players: [null, wenz, wenz, wenz] });
  for (let deal = 1; deal <= 4; deal += 1) {
    const asked = [];
    for (let ms = 0; page.state.stage !== 'bill' && ms < 60_000; ms += 100) {
      const { choices } = page.state;
      if (choices.includes(KONTRA)) asked.push(lying(page.state)?.filter(card => card !== null).length ?? 0);
      if (choices.length) page.session.choose(choices.includes(NEIN) ? NEIN : choices[0]);
      clock.pass(100);
    }
    assert.deepEqual([page.state.deal, asked], [deal, [0, 1]]);
    page.session.next();
  }
  page.session.dispose();
});

test('your Kontra doubles the deal and stands for as long as a game does, before the lead and on the first card', async t => {
  const clock = clockFor(t);
  for (const [name, silent, stage] of [['before the lead', 0, null], ['on the first card', 6000, [null, 0, null, null]]]) {
    const page = await sitDown(clock, { saved: record(YOU_GIVE) });
    clock.pass(silent);
    page.session.choose(KONTRA);
    assert.deepEqual([page.state.stage, page.state.view.stake, words(page.state).at(-1), lying(page.state), page.state.choices, page.state.window], ['named', 2, '0 kontra', stage, [], null], name);
    clock.pass(1599);
    assert.deepEqual([page.state.stage, lying(page.state)], ['named', stage]);
    clock.pass(1);
    assert.equal(page.state.stage, 'play');
    assert.equal(lying(page.state).filter(card => card !== null).length, stage ? 2 : 1);
    assert.deepEqual(page.state.choices, [], 'what has been said is not asked again');
    page.session.dispose();
  }
});

test('whoever plays the next card is asked without a limit, and a card means no and goes', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(YOU_LEAD) });
  assert.deepEqual([page.state.stage, page.state.window, page.state.choices], ['named', null, [NEIN, KONTRA, ...CARDS.slice(0, 8)]]);
  clock.pass(1600);
  assert.deepEqual([page.state.stage, page.state.choices.length], ['play', 10], 'the game has been read; the question stays');
  clock.pass(60_000);
  assert.equal(page.shown.length, 2);
  page.session.choose(5);
  assert.deepEqual([page.state.stage, lying(page.state), page.shown.length], ['play', [5, null, null, null], 3], 'one picture, the card');
  assert.deepEqual([page.state.choices, page.state.window, page.saved.moves.slice(5)], [[NEIN, KONTRA], 6000, [NEIN, NEIN, NEIN, NEIN, 5]], 'and until the second card lies you may still say it');
  page.session.choose(KONTRA);
  assert.deepEqual([words(page.state).at(-1), lying(page.state)], ['0 kontra', [5, null, null, null]]);
  page.session.dispose();
  const second = await sitDown(clock, { saved: record(YOU_ARE_SECOND) });
  assert.equal(second.state.window, 6000, 'Toni leads');
  clock.pass(6000);
  assert.deepEqual([second.state.stage, second.state.window, second.state.choices.length], ['play', null, 10], 'and then it is you');
  clock.pass(60_000);
  second.session.choose(NEIN);
  assert.deepEqual([second.state.choices.length, second.state.view.phase], [8, 'play'], 'a no by itself plays nothing');
  second.session.choose(9);
  assert.deepEqual(lying(second.state), [9, null, null, 0]);
  second.session.dispose();
});

test('a card in the question is kept back when somebody says Kontra, and is yours to choose again', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(YOU_LEAD), players: [null, plain, doubles, plain] });
  page.session.choose(5);
  assert.deepEqual([page.state.stage, words(page.state).at(-1), page.state.view.stake, lying(page.state)], ['named', '2 kontra', 2, null], 'said at once, since you have ended the pause');
  assert.deepEqual(page.state.choices, CARDS.slice(0, 8), 'you may lead at once');
  clock.pass(1600);
  assert.deepEqual([page.state.stage, lying(page.state)], ['play', null], 'and nothing goes by itself');
  clock.pass(60_000);
  assert.equal(lying(page.state), null);
  page.session.choose(6);
  assert.deepEqual(lying(page.state), [6, null, null, null]);
  page.session.dispose();
});

test('it is kept back for a Re too, and goes once all have answered, however long they think', async t => {
  const clock = clockFor(t), answers = [], slow = () => new Promise(resolve => { answers.push(resolve); });
  // You lead and are called: Resi plays with the Eichel-Sau, and Sepp says Kontra.
  const called = { seat: 0, moves: [WEITER, SPIELE, WEITER, WEITER, 34, NEIN, NEIN, KONTRA] };
  for (const [answer, goes] of [[KONTRA, false], [NEIN, true]]) {
    const page = await sitDown(clock, { saved: record(called), players: [null, slow, slow, slow] });
    assert.deepEqual([page.state.view.phase, page.state.view.partner, page.state.window, page.state.choices.length], ['re', 0, null, 10]);
    page.session.choose(3);
    assert.deepEqual([page.state.choices, page.saved.moves.at(-1), answers.length], [[], NEIN, 1], 'your no is given, and Resi is asked');
    answers.shift()(answer);
    for (let i = 0; i < 4; i += 1) {
      await settled();
      answers.shift()?.(NEIN);
    }
    assert.deepEqual([lying(page.state), words(page.state).at(-1)], goes ? [[3, null, null, null], '2 kontra'] : [null, '1 re']);
    page.session.dispose();
    answers.length = 0;
  }
});

test('nobody learns from the time who is asked or who could say it', async t => {
  const clock = clockFor(t);
  // You may not say Kontra: you play, or are called. The game stands for its time all the same, and there is no other picture.
  for (const saved of [{ seat: 3, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_SCHELLEN] }, { seat: 3, moves: [WEITER, WEITER, WEITER, SPIELE, RUF_GRAS] }]) {
    const from = clock.now, page = await sitDown(clock, { saved: record(saved) });
    assert.deepEqual([page.state.choices, page.state.window], [[], null]);
    clock.pass(2300);
    assert.deepEqual(page.stages(from), ['0 named', '1600 play', '2300 play']);
    page.session.dispose();
  }
});

test('the Kontra of another waits until the game has been read, and then stands itself', async t => {
  const clock = clockFor(t), from = clock.now;
  // Resi plays with the Schellen-Sau, which you have. Sepp says Kontra before you are asked, and then you may say Re.
  const page = await sitDown(clock, { saved: record({ seat: 3, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_SCHELLEN] }), players: [null, plain, doubles, plain] });
  assert.deepEqual([page.state.choices, page.state.view.stake], [[], 1]);
  clock.pass(1600);
  assert.deepEqual([page.state.stage, words(page.state).at(-1), page.state.choices, page.state.window], ['named', '2 kontra', [NEIN, KONTRA], 6000], 'asked for Re at once');
  clock.pass(1000);
  page.session.choose(KONTRA);
  assert.deepEqual([words(page.state).at(-1), page.state.view.stake, page.state.stage], ['0 re', 4, 'named']);
  clock.pass(1600);
  assert.deepEqual([page.stages(from), lying(page.state)], [['0 named', '1600 named', '2600 named', '4200 play'], [null, 0, null, null]]);
  page.session.dispose();
});

test('a Kontra that comes only on the card you have led asks you for Re', async t => {
  const clock = clockFor(t), late = deal => (deal.question().mask[KONTRA] && deal.view().trick ? KONTRA : deal.plain());
  // You lead and play with the Gras-Sau, which Resi has.
  const page = await sitDown(clock, { saved: record({ seat: 0, moves: [SPIELE, WEITER, WEITER, WEITER, RUF_GRAS] }), players: [null, plain, late, plain] });
  page.session.choose(0);
  clock.pass(700);
  assert.deepEqual([words(page.state).at(-1), lying(page.state), page.state.choices, page.state.window], ['2 kontra', [0, null, null, null], [NEIN, KONTRA], 6000]);
  page.session.choose(KONTRA);
  assert.deepEqual([words(page.state).at(-1), page.state.view.stake], ['0 re', 4]);
  page.session.dispose();
});

test('a tap on the table does not answer for you, and an open sheet stops the time for it', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(YOU_GIVE) });
  clock.pass(1000);
  page.session.hurry();
  page.session.hurry();
  assert.deepEqual([page.state.stage, page.state.choices], ['named', [NEIN, KONTRA]]);
  page.session.hold('sheet', true);
  assert.equal(page.state.window, 5000, 'the line stands where it is');
  clock.pass(60_000);
  assert.deepEqual([page.state.window, page.state.stage, clock.timers], [5000, 'named', 0]);
  page.session.hold('sheet', false);
  assert.equal(page.state.window, 5000);
  // Over the last trick there is nothing to answer, and no time for it either.
  page.session.hold('last', true);
  assert.deepEqual([page.state.window, page.state.choices], [null, []]);
  page.session.hold('last', false);
  assert.deepEqual([page.state.window, page.state.choices], [5000, [NEIN, KONTRA]]);
  clock.pass(4999);
  assert.equal(page.state.stage, 'named');
  clock.pass(1);
  assert.equal(page.state.stage, 'play');
  page.session.dispose();
});

test('whoever comes back from another app has the whole time for Kontra again', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(YOU_GIVE) });
  clock.pass(5800);
  page.session.hold('away', true);
  assert.equal(page.state.window, 200);
  clock.pass(600_000);
  page.session.hold('away', false);
  assert.deepEqual([page.state.stage, page.state.window], ['named', 6000]);
  clock.pass(5000);
  page.session.hold('away', false);
  assert.equal(page.state.window, 1000, 'and only who was away');
  clock.pass(1000);
  assert.equal(page.state.stage, 'play');
  page.session.dispose();
});

test('after a Kontra against your Wenz you are asked for a Tout, without a limit, and a tap on the table is no answer', async t => {
  const clock = clockFor(t), saved = record({ seat: 3, moves: [WEITER, WEITER, WEITER, SPIELE, WENZ] });
  for (const [answer, tout, last, time] of [[NEIN, false, '1 kontra', 0], [WENZ_TOUT, true, '0 tout', 1600]]) {
    const page = await sitDown(clock, { saved, players: [null, doubles, plain, plain] });
    clock.pass(1600);
    assert.deepEqual([words(page.state).at(-1), page.state.view.phase, page.state.choices, page.state.window], ['1 kontra', 're', [NEIN, KONTRA], 6000]);
    page.session.choose(NEIN);
    assert.deepEqual([page.state.view.phase, page.state.stage, page.state.choices, page.state.window], ['tout', 'named', [NEIN, WENZ_TOUT], null], 'one "Nein" is not an answer to this');
    page.session.hurry();
    clock.pass(60_000);
    assert.deepEqual([page.state.view.phase, page.state.choices.length], ['tout', 2]);
    page.session.choose(answer);
    assert.deepEqual([page.state.view.game.tout, words(page.state).at(-1)], [tout, last]);
    if (time) {
      clock.pass(time - 1);
      assert.deepEqual([page.state.stage, lying(page.state)], ['named', null]);
      clock.pass(1);
    }
    assert.deepEqual([page.state.stage, lying(page.state)], ['play', [null, 0, null, null]]);
    page.session.dispose();
  }
});

test('a question that was open when a new evening began is gone with its time', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(YOU_GIVE) });
  clock.pass(1000);
  page.session.restart();
  assert.deepEqual([page.state.stage, page.state.window], ['dealt', null]);
  page.session.hurry();
  assert.equal(page.state.stage, 'say', 'a tap ends the pause again');
  page.session.dispose();
});

test('a page that is opened behind another window waits, and the time for Kontra begins when it is looked at', async t => {
  const clock = clockFor(t);
  // As the game was named, and as the other three had given their answers already.
  for (const answers of [[], [NEIN, NEIN, NEIN]]) {
    const page = await sitDown(clock, { saved: record({ ...YOU_GIVE, moves: [...YOU_GIVE.moves, ...answers] }), isHidden: true });
    clock.pass(60_000);
    assert.deepEqual([page.state.stage, page.state.window, clock.timers], ['named', null, 0]);
    page.session.hold('away', false);
    assert.equal(page.state.window, 6000);
    clock.pass(5999);
    assert.equal(page.state.stage, 'named');
    clock.pass(1);
    assert.equal(page.state.stage, 'play');
    page.session.dispose();
  }
});

// ---- From one deal to the next.

test('the bill is added once, when the next deal begins, however often you press and load the page again', async t => {
  const clock = clockFor(t), site = browser();
  let page = await sitDown(clock, { site, saved: record() });
  playOut(clock, page);
  const { totals, bill, deal } = page.state;
  assert.deepEqual([totals, deal, bill.paid.some(Boolean)], [[-80, 120, -220, 180], 5, true]);
  for (let i = 0; i < 2; i += 1) {
    page.session.dispose();
    page = await sitDown(clock, { site });
    assert.deepEqual([page.state.stage, page.state.totals], ['full', totals], 'the last trick once more');
    clock.pass(1400);
    assert.deepEqual([page.state.stage, page.state.bill, page.state.totals], ['bill', bill, totals]);
  }
  page.session.next();
  page.session.next();
  assert.deepEqual([page.state.stage, page.state.deal, page.state.view.dealer, page.state.bill], ['dealt', 6, 0, null]);
  assert.deepEqual(page.state.totals, totals.map((total, place) => total + bill.paid[place]));
  assert.deepEqual([page.saved.totals, page.saved.seat, page.saved.moves], [page.state.totals, 3, []], 'saved at once');
  page.session.dispose();
});

test('a deal that nobody plays is thrown in, nobody pays, and the next one comes by itself from the next dealer', async t => {
  const clock = clockFor(t), pass = () => WEITER, page = await sitDown(clock, { saved: record(), players: [null, pass, pass, pass] });
  clock.pass(600);
  page.session.choose(WEITER);
  clock.pass(2700);
  assert.deepEqual([page.state.stage, page.state.view.said.length, page.state.bill], ['thrown', 4, null]);
  clock.pass(1799);
  assert.equal(page.state.stage, 'thrown');
  clock.pass(1);
  assert.deepEqual([page.state.stage, page.state.deal, page.state.view.dealer, page.state.totals], ['dealt', 6, 0, [-80, 120, -220, 180]]);
  assert.notDeepEqual(page.saved.cards, CARDS, 'with other cards');
  page.session.next();
  assert.equal(page.state.deal, 6, 'there is no bill to leave');
  page.session.dispose();
});

test('from the picture of a deal thrown in alone one can look back at it, so it stands no shorter at a quick pace either', async t => {
  const clock = clockFor(t), pass = () => WEITER;
  for (const [pace, stands] of [['ruhig', 2880], ['normal', 1800], ['flott', 1800]]) {
    const from = clock.now, page = await sitDown(clock, { saved: record({ moves: [WEITER, WEITER, WEITER], seat: 1 }), players: [null, pass, pass, pass], pace });
    clock.pass(6000);
    const stages = page.stages(from).map(stage => stage.split(' ')), nth = stages.findIndex(([, stage]) => stage === 'thrown');
    assert.deepEqual([stages[nth + 1][0] - stages[nth][0], stages[nth + 1][1]], [stands, 'dealt'], pace);
    page.session.dispose();
  }
});

test('a Sie is dealt like any other hand, laid open, and paid', async t => {
  const SIE = [3, 4, 11, 12, 19, 20, 27, 28], rest = CARDS.filter(card => !SIE.includes(card));
  const clock = clockFor(t), page = await sitDown(clock, { saved: record({ cards: [...rest.slice(0, 8), ...SIE, ...rest.slice(8)] }) }), from = clock.now;
  clock.pass(10_000);
  assert.deepEqual(page.stages(from), ['0 dealt', '600 sie', '3600 bill']);
  assert.deepEqual([page.state.bill.side, page.state.bill.paid], [[1], [-10, 30, -10, -10]]);
  page.session.next();
  assert.deepEqual(page.state.totals, [-90, 150, -230, 170]);
  page.session.dispose();
});

test('the eighth card goes by itself like those of the others, and so does "Weiter" where it is all you can say', async t => {
  const clock = clockFor(t);
  // You lead every trick; seven are played.
  const seven = Array.from({ length: 7 }, (_, n) => [n, 8 + n, 16 + n, 24 + n]).flat(), [first, ...others] = seven;
  const moves = [...YOU_LEAD.moves, NEIN, NEIN, NEIN, NEIN, first, NEIN, NEIN, NEIN, NEIN, ...others];
  const page = await sitDown(clock, { saved: record({ ...YOU_LEAD, moves }) }), from = clock.now;
  assert.deepEqual([page.state.stage, page.state.view.hand, page.state.choices], ['full', [7], []]);
  clock.pass(1400 + 700 + 3 * 700 + 1400);
  assert.deepEqual(page.stages(from), ['0 full', '1400 play', '2100 play', '2800 play', '3500 play', '4200 full', '5600 bill']);
  page.session.dispose();

  class Highest extends MadeUpDeal {
    choices() { return super.choices().filter(move => move !== SPIELE); }
  }
  const { TableSession } = await import('../src/lib/session.js');
  const shown = [], session = new TableSession(Highest, { players: [null, plain, plain, plain], store: { read: () => null, save() {} }, settings: () => ({ pace: 'normal', twice: true, rules: page.settings.rules }),
    random: () => 0.3, onChange: state => shown.push(state) });
  await settled();
  clock.pass(600);
  assert.deepEqual([words(shown.at(-1)), shown.at(-1).choices], [['0 weiter'], []]);
  session.dispose();
});

test('a new evening begins at nought with other cards, also while a sheet is open', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record({ ...YOU_GIVE, deal: 12 }) });
  page.session.hold('sheet', true);
  page.session.restart();
  assert.deepEqual([page.state.stage, page.state.deal, page.state.totals, page.state.view.dealer], ['dealt', 1, [0, 0, 0, 0], 3]);
  assert.deepEqual([page.saved.deal, page.saved.seat, page.saved.moves], [1, 0, []]);
  clock.pass(60_000);
  assert.equal(page.state.stage, 'dealt');
  page.session.hold('sheet', false);
  clock.pass(600);
  assert.equal(page.state.stage, 'say');
  page.session.dispose();
});

// ---- Loading the page again, and other windows.

test('a deal that the engine cannot follow is dealt anew: the evening stays, and it is said until you have spoken', async t => {
  const clock = clockFor(t);
  for (const more of [{ moves: [SPIELE, 99] }, { moves: [0] }, { moves: null }, { cards: CARDS.slice(1) }, { cards: [...CARDS.slice(1), 1] }, { cards: 'none' }, { rules: null }]) {
    const page = await sitDown(clock, { saved: record({ deal: 9, seat: 1, ...more }) });
    assert.deepEqual([page.state.stage, page.state.anew, page.state.deal, page.state.view.dealer, page.state.totals, page.state.view.said], ['dealt', true, 9, 2, [-80, 120, -220, 180], []]);
    assert.deepEqual([page.saved.moves, page.saved.cards.length], [[], 32], 'saved, so the next time these are the cards');
    clock.pass(1500);
    assert.deepEqual([page.state.anew, page.state.choices], [true, [WEITER, SPIELE]]);
    page.session.choose(WEITER);
    assert.equal(page.state.anew, false);
    page.session.dispose();
  }
});

test('a page loaded again in any picture shows that picture', async t => {
  const seen = await assertReloads(clockFor(t), { players: [null, plain, doubles, plain] });
  // What was heard last is shown once more, for its time, where the page had already turned.
  assert.deepEqual(seen, ['bill -> full', 'play -> full', 'play -> named', 'say -> dealt']);
});

test('the window that played last has the game, and the other one stops at once with nothing left running', async t => {
  const clock = clockFor(t), site = browser(), first = await sitDown(clock, { site });
  clock.pass(600);
  first.session.choose(WEITER);
  const second = await sitDown(clock, { site });
  assert.deepEqual([second.state.view, first.told], [first.state.view, []]);
  clock.pass(900);
  // Both had their timers set for the same moment, and the first to move is the one that goes on.
  const [goes, stopped] = first.told.length ? [second, first] : [first, second];
  assert.deepEqual([goes.told, stopped.told, clock.timers], [[], ['conflict'], 1]);
  const pictures = stopped.shown.length;
  for (const act of [() => stopped.session.choose(WEITER), () => stopped.session.next(), () => stopped.session.restart(), () => stopped.session.hurry(), () => stopped.session.hold('sheet', true), () => stopped.session.dispose()]) act();
  assert.deepEqual([stopped.session.why(3), stopped.session.sorted(0).hand], [null, stopped.state.view.hand], 'what is still on the screen may ask');
  clock.pass(10_000);
  assert.equal(stopped.shown.length, pictures);
  // "Hier weiterspielen"
  const here = await sitDown(clock, { site });
  assert.deepEqual(here.state.view, goes.state.view);
  playOut(clock, here);
  assert.deepEqual([goes.told, here.told], [['conflict'], []]);
  here.session.dispose();
});

test('an older window that heard of nothing loses to the newer one with its next move, which is never shown', async t => {
  const clock = clockFor(t), site = browser(), page = await sitDown(clock, { site });
  clock.pass(600);
  const newer = JSON.stringify(record({ deal: 8 }));
  site.records.set(SAVE_KEY, newer);
  const pictures = page.shown.length;
  page.session.choose(SPIELE);
  assert.deepEqual([page.told, page.shown.length, site.records.get(SAVE_KEY), clock.timers], [['conflict'], pictures, newer, 0]);
});

// ---- What the page may do in the middle of a picture.

test('whoever is shown a picture may act at once, and the session may be used as soon as it is there', async t => {
  const clock = clockFor(t);
  const eager = await sitDown(clock, { onChange: (state, session) => { if (state.choices.length) session.choose(state.choices.at(-1)); else session.hurry(); if (state.stage === 'bill') session.dispose(); } });
  assert.deepEqual([eager.state.stage, clock.now, clock.timers], ['bill', 0, 0], 'a whole deal in no time');
  const held = await sitDown(clock, { onChange: (state, session) => { session.hold('sheet', state.stage === 'say'); } });
  clock.pass(60_000);
  assert.equal(held.state.stage, 'say');
  held.session.dispose();
  const gone = await sitDown(clock, { onChange: (state, session) => { if (state.stage === 'say') session.dispose(); } });
  clock.pass(60_000);
  assert.deepEqual([gone.shown.length, clock.timers], [2, 0]);
});

test('moves that are not open to you now are let go', async t => {
  const clock = clockFor(t), page = await sitDown(clock);
  page.session.choose(WEITER);
  clock.pass(600);
  for (const move of [0, 31, 34, KONTRA, 58, -1, NaN, undefined]) page.session.choose(move);
  assert.deepEqual(page.saved.moves, []);
  page.session.choose(WEITER);
  page.session.choose(WEITER);
  assert.deepEqual(page.saved.moves, [WEITER], 'nobody speaks for Resi');
  page.session.dispose();
});

test('a price of two halves is one line of the bill: Schneider and Schwarz, Kontra and Re', async t => {
  const line = (what, value, times = 1, count = 1) => ({ what, count, value, times });
  const parts = [line('game', 20), line('schneider', 10), line('schwarz', 10), line('laufende', 40, 1, 4), line('kontra', 0, 2), line('re', 0, 2)];
  class Priced extends MadeUpDeal {
    bill() { const bill = super.bill(); return bill && { ...bill, parts: Priced.parts }; }
  }
  const clock = clockFor(t), { TableSession } = await import('../src/lib/session.js');
  const over = MadeUpDeal.fresh({ kontra: true }, 0, 1, 2);
  while (over.turn() >= 0) over.play(over.plain());
  const saved = record({ ...over.record() });
  over.free();
  for (const [given, shown] of [[parts, [line('game', 20), line('schwarz', 20), line('laufende', 40, 1, 4), line('re', 0, 4)]],
    [[parts[0], parts[1], parts[4]], [line('game', 20), line('schneider', 10), line('kontra', 0, 2)]]]) {
    Priced.parts = given;
    const session = new TableSession(Priced, { players: [null, plain, plain, plain], store: { read: () => saved, save() {} }, settings: () => ({ pace: 'normal' }), random: Math.random, onChange() {} });
    await settled();
    clock.pass(1400);
    assert.deepEqual(session.state.bill.parts, shown);
    session.dispose();
  }
});

// ---- What help needs of the session.

test('every position has a number of its own, and all pictures of one the same', async t => {
  const clock = clockFor(t), seen = new Map(), page = await sitDown(clock, { players: [null, plain, doubles, plain] });
  let last = page.state.at;
  for (let deal = 1; deal <= 2; deal += 1) {
    playOut(clock, page, 300);
    page.session.next();
  }
  page.session.restart();
  for (const [index, { state }] of page.shown.entries()) {
    const { deal, cards, moves } = page.records[index], position = JSON.stringify([deal, cards, moves]);
    assert.ok(state.at >= last, 'later is more');
    last = state.at;
    assert.equal(seen.get(state.at) ?? position, position);
    seen.set(state.at, position);
  }
  assert.equal(new Set(seen.values()).size, seen.size, 'no two positions have the same');
  assert.ok(page.shown.length > seen.size + 10, 'some have more than one picture');
  page.close();
});

test('one may read what is yours to know of the deal while something is asked of you, and at no other time', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record() }), read = () => page.session.peek(({ question }) => question.name && [...page.state.choices]);
  assert.equal(read(), null, 'the cards are being dealt');
  clock.pass(600);
  assert.deepEqual(page.session.peek(seen => [seen.question().mask[SPIELE], seen.ifYes().mask[SPIELE]]), [1, 0]);
  assert.equal(page.session.peek(() => undefined), undefined, 'whatever is read comes back');
  page.session.choose(SPIELE);
  for (let word = 0; word < 3; word += 1) {
    assert.equal(read(), null, 'another speaks');
    clock.pass(900);
  }
  assert.equal(read().length, 13, 'you name your game');
  page.session.choose(WENZ);
  page.session.choose(page.state.choices[0]);
  assert.equal(read(), null, 'another plays');
  clock.pass(700 * 3 + 1400);
  const { choices } = page.state, { moves } = page.saved;
  assert.deepEqual([read(), choices.length], [choices, 7]);
  page.session.hold('sheet', true);
  assert.deepEqual(read(), choices, 'a sheet lies over it');
  page.session.hold('sheet', false);
  page.session.hold('last', true);
  assert.equal(read(), null, 'the last trick lies in place of it');
  page.session.hold('last', false);
  assert.deepEqual([read(), page.saved.moves], [choices, moves], 'reading changes nothing');
  page.session.dispose();
  assert.equal(read(), null, 'nobody plays here any more');
});

test('of a position that is not on the screen yet nothing is read', async t => {
  const clock = clockFor(t), site = browser(), { window } = site, read = [];
  let page = null;
  // A move is written down before it is shown.
  site.window = () => {
    const storage = window(), { setItem } = storage;
    storage.setItem = (key, text) => { setItem(key, text); read.push(page.session.peek(() => 'too soon')); };
    return storage;
  };
  page = await sitDown(clock, { site, saved: record({ ...YOU_GIVE, moves: [...YOU_GIVE.moves, NEIN, NEIN, NEIN, NEIN, 0, NEIN, NEIN, NEIN, NEIN] }) });
  clock.pass(1400);
  assert.deepEqual([lying(page.state).filter(card => card !== null).length, page.session.peek(() => 'now')], [3, 'now'], 'it is your turn');
  assert.deepEqual(read, [null, null]);
  page.close();
});

/** The session by itself: help is off, and its adviser would let go of the time at once. */
async function alone(clock, options) {
  const page = await sitDown(clock, options);
  page.adviser.drop();
  return page;
}

test('a tip stops the time for Kontra until you have answered, however often it is said', async t => {
  const clock = clockFor(t);
  for (const answer of [NEIN, KONTRA]) {
    const page = await alone(clock, { saved: record(YOU_GIVE) }), stands = () => [page.state.window, page.state.stands, clock.timers];
    assert.deepEqual(stands(), [6000, false, 1]);
    clock.pass(1000);
    page.session.hold('tip', true);
    assert.deepEqual(stands(), [5000, true, 0]);
    const pictures = page.shown.length;
    page.session.hold('tip', true);
    clock.pass(600_000);
    page.session.hurry();
    assert.deepEqual([page.shown.length, page.state.stage, page.state.choices], [pictures, 'named', [NEIN, KONTRA]]);
    // A sheet comes and goes over it, and whoever was away has the whole time again; it stands all the same.
    page.session.hold('sheet', true);
    page.session.hold('sheet', false);
    assert.deepEqual(stands(), [5000, true, 0]);
    page.session.hold('away', true);
    page.session.hold('away', false);
    assert.deepEqual(stands(), [6000, true, 0]);
    page.session.hold('tip', false);
    page.session.hold('tip', false);
    assert.deepEqual(stands(), [6000, false, 1]);
    clock.pass(100);
    page.session.hold('tip', true);
    page.session.choose(answer);
    if (answer === NEIN) assert.deepEqual([page.state.stage, lying(page.state), ...stands()], ['play', [null, 0, null, null], 6000, false, 1], 'the next question has its own time');
    else assert.deepEqual([page.state.stage, page.state.view.stake, ...stands()], ['named', 2, null, false, 1], 'and the Kontra stands no longer than any');
    clock.pass(answer === NEIN ? 6000 : 1600);
    assert.equal(lying(page.state).filter(card => card !== null).length, answer === NEIN ? 2 : 1);
    page.close();
  }
});

test('a tip stops no pause, and what it was told before the question or in the last evening does not count', async t => {
  const clock = clockFor(t), before = { ...YOU_GIVE, moves: YOU_GIVE.moves.slice(0, -1) };
  const names = deal => (deal.question().mask[RUF_GRAS] ? RUF_GRAS : deal.plain()), page = await alone(clock, { saved: record(before), players: [null, names, plain, plain] }), from = clock.now;
  page.session.hold('tip', true);
  assert.deepEqual([page.state.stage, clock.timers], ['say', 1]);
  clock.pass(900);
  assert.deepEqual([page.state.stage, page.state.window, page.state.stands, clock.timers], ['named', 6000, false, 1], 'Resi has named her game at her time, and yours runs');
  page.session.hold('tip', true);
  page.session.restart();
  page.session.hold('tip', true);
  assert.deepEqual([page.state.stage, page.state.stands, clock.timers], ['dealt', false, 1]);
  clock.pass(600);
  assert.deepEqual(page.stages(from), ['0 say', '900 named', '900 named', '900 dealt', '1500 say']);
  page.close();
  // You play the next card, so there is no time for Kontra, and the game that was named stands as long as ever.
  const yours = await alone(clock, { saved: record(YOU_LEAD) }), then = clock.now;
  yours.session.hold('tip', true);
  clock.pass(1600);
  assert.deepEqual(yours.stages(then), ['0 named', '1600 play']);
  yours.close();
});

test('that you were shown a tip is kept with its deal, and with no other', async t => {
  const clock = clockFor(t), site = browser();
  let page = await sitDown(clock, { site });
  const isTipped = () => page.saved.tipped ?? 'not a word of it';
  clock.pass(600);
  const { saved, shown: { length } } = page;
  assert.equal(isTipped(), 'not a word of it');
  page.session.tipped();
  assert.deepEqual([page.saved, page.shown.length], [{ ...saved, tipped: true }, length], 'at once, and nothing else has changed');
  page.session.choose(WEITER);
  assert.equal(isTipped(), true);
  page.close();
  page = await sitDown(clock, { site });
  playOut(clock, page);
  assert.equal(isTipped(), true, 'also after the page was loaded again');
  page.session.next();
  assert.equal(isTipped(), 'not a word of it', 'the next deal');
  page.session.tipped();
  page.session.restart();
  assert.equal(isTipped(), 'not a word of it', 'the next evening');
  page.close();
  page.session.tipped();
  assert.equal(isTipped(), 'not a word of it', 'nobody plays here any more');
  // What was dealt anew has nothing of the deal that could not be read, and a word that nobody wrote here is none.
  for (const wrong of [{ moves: [99], tipped: true }, { tipped: 'yes' }]) {
    page = await sitDown(clock, { saved: record(wrong) });
    clock.pass(600);
    page.session.choose(WEITER);
    assert.equal(isTipped(), 'not a word of it');
    page.close();
  }
});

// ---- What is kept of a deal that is over.

test('a deal is handed over once it is over, as it was played, and not a card of it before', async t => {
  const clock = clockFor(t), page = await sitDown(clock, { saved: record(), random: chance(4) });
  let pictures = 0;
  for (let deal = 5; deal < 8; deal += 1) {
    const from = page.shown.length;
    assert.equal(page.session.kept(), null);
    playOut(clock, page, 300);
    const { bill } = page.state, { cards, moves, seat } = page.saved, kept = page.session.kept();
    assert.deepEqual(kept, { deal, seat, cards, moves, paid: bill.paid[0], tipped: false, found: null });
    // Before that nobody was told of it, in any picture: they are gone through again, each as its page would have been loaded then.
    for (const [index, { state }] of page.shown.entries()) if (index >= from) {
      const again = await sitDown(clock, { saved: page.records[index] });
      assert.equal(again.session.kept() !== null, state.view.phase === 'over', state.stage);
      again.close();
      pictures += 1;
    }
    // The last trick lies there still when it is handed over.
    const [first] = page.shown.slice(from).filter(({ state }) => state.view.phase === 'over');
    assert.equal(first.state.stage, 'full');
    page.session.next();
  }
  assert.ok(pictures > 100, `${pictures} pictures`);
  assert.deepEqual(page.deals.all().map(({ deal }) => deal), [5, 6, 7], 'and kept by the page, each once');
  page.close();
  assert.equal(page.session.kept(), null, 'nobody plays here any more');
});

test('a deal thrown in is handed over too, and a Sie, and what is loaded again at its end is kept no second time', async t => {
  const clock = clockFor(t), site = browser(), pass = () => WEITER, all = { site, players: [null, pass, pass, pass] };
  let page = await sitDown(clock, { ...all, saved: record() });
  clock.pass(600);
  page.session.choose(WEITER);
  page.session.tipped();
  clock.pass(2700);
  const kept = { deal: 5, seat: 0, cards: CARDS, moves: [WEITER, WEITER, WEITER, WEITER], paid: 0, tipped: true, found: null };
  assert.deepEqual([page.state.stage, page.session.kept(), page.deals.all()], ['thrown', kept, [kept]]);
  for (let times = 0; times < 2; times += 1) {
    page.close();
    page = await sitDown(clock, all);
    assert.deepEqual([page.state.stage, page.session.kept(), page.deals.all()], ['thrown', kept, [kept]]);
  }
  clock.pass(1800);
  assert.deepEqual([page.state.deal, page.session.kept(), page.deals.all()], [6, null, [kept]]);
  page.close();
  const SIE = [3, 4, 11, 12, 19, 20, 27, 28], cards = [...CARDS.filter(card => !SIE.includes(card)), ...SIE];
  page = await sitDown(clock, { ...all, saved: record({ cards, seat: 2 }) });
  const { bill, ...sie } = { deal: 5, seat: 2, cards, moves: [], paid: -10, tipped: false, found: null };
  assert.deepEqual([bill, page.session.kept(), page.deals.all()], [undefined, sie, [kept, sie]]);
  page.close();
});

test('looked back at, a deal that was thrown in stays on the table until one is back, and then for what was left of its time', async t => {
  const clock = clockFor(t), pass = () => WEITER, page = await sitDown(clock, { saved: record({ moves: [WEITER, WEITER, WEITER], seat: 1 }), players: [null, pass, pass, pass] });
  clock.pass(900);
  assert.equal(page.state.stage, 'thrown');
  clock.pass(1000);
  page.lookBack();
  assert.deepEqual([page.review.kept.deal, page.review.steps.length, page.review.on], [5, 1, 0]);
  clock.pass(600_000);
  page.session.hurry();
  assert.deepEqual([page.state.stage, page.state.deal], ['thrown', 5]);
  page.back();
  await settled();
  clock.pass(799);
  assert.equal(page.state.stage, 'thrown');
  clock.pass(1);
  assert.deepEqual([page.state.stage, page.state.deal], ['dealt', 6]);
  page.close();
});

test('a page that nobody sees takes the game from no other window with a tip, and writes it down with its first move', async t => {
  const clock = clockFor(t), site = browser(), first = await sitDown(clock, { site });
  clock.pass(600);
  const second = await sitDown(clock, { site, isHidden: true });
  second.session.hold('away', true);
  second.session.tipped();
  assert.deepEqual([first.told, first.saved.tipped], [[], undefined]);
  second.session.hold('away', false);
  clock.pass(600);
  second.session.choose(WEITER);
  assert.deepEqual([first.told, second.told, second.saved.tipped, second.saved.moves], [['conflict'], [], true, [WEITER]]);
  second.close();
});
