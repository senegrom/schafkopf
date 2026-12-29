import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RULES } from '../src/lib/settings.js';
import { cards } from './fixtures/cards.js';
import { clockFor } from './fixtures/clock.js';
import { Deal, Review } from './fixtures/engine.js';
import { assertReloads, chance, doubles, playOut, record, sitDown } from './fixtures/evening.js';
import { walk } from './fixtures/walk.js';

const EVENINGS = Number(process.env.EVENINGS ?? 90);

test('the session plays with the built engine as it does with the made-up deal', async t => {
  const seen = {};
  for (let evening = 1; evening <= EVENINGS; evening += 1) {
    const clock = clockFor(t), errors = t.mock.method(console, 'error', () => {});
    await walk(clock, evening, seen, Deal, Review).catch(error => { throw new Error(`evening ${evening}`, { cause: error }); });
    assert.equal(clock.timers, 0, `evening ${evening} leaves nothing behind`);
    assert.ok(errors.mock.calls.every(({ arguments: [error] }) => error.message === 'lost'), 'nothing goes wrong but what the walk has made up');
    t.mock.reset();
  }
  const rare = ['selbst', 'haette', 'kontra', 're', 'tout', 'full', 'bill', 'thrown', 'conflict', 'reload', 'silence', 'tip there', 'tip followed', 'taken back: choose', 'taken back: conflict',
    'review', 'review of a deal thrown in', 'review once more', 'another deal', 'like same', 'like other', 'like far', 'left out', 'review taken back: look'];
  assert.deepEqual(rare.filter(what => !seen[what]), [], `the walk has been everywhere: ${JSON.stringify(seen)}`);
});

test('a page loaded again in any picture shows that picture', async t => {
  const clock = clockFor(t), plain = deal => deal.plain(0.4);
  for (const seed of [3, 4, 5]) {
    const seen = await assertReloads(clock, { players: [null, plain, doubles, plain], random: chance(seed), Deal });
    assert.deepEqual(seen, ['bill -> full', 'play -> full', 'play -> named', 'say -> dealt']);
  }
});

test('whoever keeps count of the cards has the same evening, picture by picture and to the millisecond, and is told what the engine knows of each', async t => {
  const plain = deal => deal.plain(.4), runs = [];
  for (const counts of [false, true]) {
    const clock = clockFor(t), told = [], players = [null, plain, doubles, plain];
    let page = null;
    page = await sitDown(clock, { players, random: chance(11), Deal, onChange(state, session) {
      if (!counts) return;
      // What the page reads with every picture, and as a card is lifted.
      const tally = session.tally(), { cards, moves } = page?.saved ?? {}, card = state.choices.find(move => move < 32);
      if (card !== undefined && tally) assert.ok(session.peek(seen => seen.facts(card, true)));
      if (!cards) return;
      const deal = Deal.restore(RULES, page.saved.seat, cards, moves);
      assert.deepEqual(tally, deal.tally());
      told.push(tally !== null);
      deal.free();
    } });
    for (let deal = 0; deal < 4; deal += 1) { playOut(clock, page, 50); page.session.next(); }
    runs.push(JSON.stringify([page.shown, page.records]));
    if (counts) assert.ok(told.filter(Boolean).length > 100 && told.includes(false), `${told.length}`);
    page.close();
    assert.equal(page.session.tally(), null, 'nobody plays here any more');
    assert.equal(clock.timers, 0);
    t.mock.reset();
  }
  assert.equal(runs[1], runs[0]);
});

// Seat 3 plays with the Gras-Sau, which seat 1 has. Who doubles, with which word, whether the first card lies by then, and what the deal is multiplied by.
const HANDS = 'E8 G8 GA H10 G9 S7 S9 S10 E7 GK H7 H8 E9 EK GU H9 G7 HK SO SK EO EA HO SA GO G10 HU SU EU E10 HA S8';
const EXAMPLE_7 = [[2, [[2, 'kontra', true]]], [4, [[2, 'kontra', false], [1, 're', true]]], [4, [[4, 'kontra', false], [3, 're', false]]], [1, []]];

test('example 7 of the rules comes out right from every seat, whichever way you say no before', async t => {
  const clock = clockFor(t), KONTRA = 57, NO = 32;
  for (const [stake, says] of EXAMPLE_7) for (const you of [1, 2, 3, 4]) for (const how of ['button', 'silence', 'card']) {
    const doublesNow = (seat, { phase, trick }) => says.some(([who, word, lies]) => who === seat && word === phase && lies === (trick !== null));
    const player = place => deal => (deal.question().mask[KONTRA] && doublesNow((you - 1 + place) % 4 + 1, deal.view()) ? KONTRA : deal.plain(0.5));
    const saved = record({ seat: you - 1, cards: cards(HANDS), moves: [32, 32, 33, 32, 35] });
    const page = await sitDown(clock, { saved, players: [null, player(1), player(2), player(3)], Deal });
    for (let step = 0; !page.state.view.last && step < 100; step += 1) {
      const { choices, view } = page.state, card = choices.find(move => move < NO);
      if (choices.includes(KONTRA) && doublesNow(you, view)) page.session.choose(KONTRA);
      else if (choices.includes(KONTRA) && how === 'button') page.session.choose(NO);
      else if (card !== undefined && (how === 'card' || !choices.includes(KONTRA))) page.session.choose(card);
      else if (card !== undefined) page.session.choose(NO);
      else clock.pass(500);
    }
    assert.equal(page.state.view.stake, stake, `x ${stake} from seat ${you}, no by ${how}`);
    page.session.dispose();
  }
});

test('the page plays by the engine\'s own rules, and they leave out what it has no words for', () => {
  const [, written] = /impl Default for Rules \{\s*fn default\(\) -> Rules \{\s*Rules \{([^}]*)\}/.exec(readFileSync(new URL('../../engine/schafkopf-core/src/rules.rs', import.meta.url), 'utf8'));
  const inWords = Object.entries(RULES).map(([name, value]) => `${name.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`)}: ${value}`);
  assert.equal(inWords.join(', '), written.trim());
  assert.deepEqual([RULES.farbwenz, RULES.geier, RULES.klopfen], [false, false, false]);
});
