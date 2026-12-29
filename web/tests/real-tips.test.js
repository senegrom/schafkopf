/** The tips at the real table, put together as the page does it: at every decision, from each of the four seats, they say what a strong opponent does who sits there with these cards.
 * DEALS=20 asks the large network about so many deals. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { adviceFrom } from '../src/lib/advise.js';
import { strong } from '../src/lib/players.js';
import { RealTips } from '../src/lib/real-tips.js';
import { showReal } from '../src/lib/real-screen.js';
import { moreOf } from '../src/lib/screen.js';
import { RULES } from '../src/lib/settings.js';
import { NAMES_THERE } from '../src/lib/words.de.js';
import { card, cards } from './fixtures/cards.js';
import { clockFor, settled } from './fixtures/clock.js';
import { Deal } from './fixtures/engine.js';
import { chance } from './fixtures/evening.js';
import { MadeUpNetwork } from './fixtures/made-up-network.js';
import { leaves, MadeUpReckoner } from './fixtures/made-up-reckoner.js';
import { networkInNode } from './fixtures/network-in-node.js';
import { deals, movesOf, sitDownAt, tellAll } from './fixtures/real-game.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';
import { browser } from './fixtures/storage.js';

const NO = 32, YES = 33, RUF_GRAS = 35, KONTRA = 57, SIE = 59, READY = { state: 'ready', part: 1 }, HELD = { lifted: null, aside: null, sheet: null, more: 0, tips: [], ki: READY }, { signal } = new AbortController();

/** A deal in which somebody has a Sie is over before anybody is asked. */
const isAsked = ({ entries }) => entries.length > 0 && !entries.some(({ move }) => move === SIE);

/** Tells these deals at the real table and holds every tip to the strong opponent, who is given the deal itself: the cards of all four, and the moves up to this decision. Gives back how
 * many there were of each kind. */
async function holdToTheStrongOne(network, played) {
  const advise = adviceFrom({ network, reckoner: reckonerInNode }), opponent = strong(advise), seen = { counted: 0, decided: 0, earlier: 0 };
  for (const deal of played) {
    const page = sitDownAt(browser().window());
    let waiting = null;
    const tips = new RealTips({ advise, status: () => READY, isOn: () => true, onChange: () => waiting?.() });
    /** The decisions that were really his, and those about which he was told something. */
    const asked = new Set();
    await tellAll(page, deal, async state => {
      const come = new Promise(resolve => { waiting = () => { if (state.mine.every(({ state: { at } }, index) => tips.tips[index]?.at === at && (tips.tips[index].state === 'there' || tips.tips[index].missing))) resolve(); }; });
      tips.look(page.table);
      waiting();
      await come;
      for (const [index, { about, state: { at, choices, view } }] of state.mine.entries()) {
        const entries = page.table.peek(at, seen => seen.entries()), before = movesOf(deal.seat, entries), where = `deal ${deal.number} from seat ${deal.seat}, ${about} after ${JSON.stringify(entries)}`;
        // In a round for Kontra or Re everybody has said no who is asked before him.
        const table = Deal.restore(RULES, deal.seat, deal.cards, ['kontra', 're'].includes(view.phase) ? [...before, ...Array(deal.seat).fill(NO)] : before);
        assert.deepEqual([table.turn(), table.choices()], [0, choices], where);
        // Where he would have said Kontra or Re before the lead he has said so by then, and nobody asks him once more: the tip says it still.
        const lead = table.beforeLead(), first = lead && (await network.answer(lead, { rank: 0, signal })).ratings, hasSaid = first !== null && first[KONTRA] > first[NO];
        const tip = tips.tips[index], move = hasSaid ? KONTRA : await opponent(table, signal).catch(({ missing }) => missing);
        assert.deepEqual(tip.advice?.move ?? tip.missing, move, where);
        seen[about] = (seen[about] ?? 0) + 1;
        seen.counted += Number(tip.advice?.by === 'counted');
        seen.earlier += Number(hasSaid);
        asked.add(before.length);
        table.free();
      }
      // And it stands on the screen: the word, or the card, that he would say or play.
      const picture = showReal(state, { ...HELD, tips: tips.tips }), first = state.mine[0];
      if (first && ['tip', 'who'].includes(picture.zone) && tips.tips[0].advice) assert.equal(picture.says.title, moreOf(first.state, tips.tips[0], NAMES_THERE).title);
      if (picture.zone === 'tip' && tips.tips[0].advice) assert.deepEqual([picture.says.card, picture.flags[picture.says.card].kind], [tips.tips[0].advice.move, 'tip']);
    });
    // There was a tip for every single one of his decisions, before he told what he did.
    const whole = Deal.restore(RULES, deal.seat, deal.cards, []);
    for (const [at, move] of deal.moves.entries()) {
      const { phase } = whole.view(), words = whole.choices().filter(move => !['kontra', 're'].includes(phase) || move >= NO);
      if (words.length > 1) { seen.decided += 1; assert.ok(asked.has(at) || ['kontra', 're'].includes(phase) && asked.has(at - deal.seat), `deal ${deal.number} from seat ${deal.seat}, move ${at}, ${phase}`); }
      whole.play(move);
    }
    whole.free();
    tips.drop();
    page.table.dispose();
  }
  return seen;
}

/** A network by chance, which says the same whenever it is asked the same: how much it is for each move, and who has which card. */
const byChance = { status: READY, async answer({ planes, mask }) {
  const random = chance(createHash('sha256').update(planes).update(mask).digest().readUInt32LE());
  return { ratings: Float32Array.from({ length: 59 }, random), hands: Float32Array.from({ length: 96 }, () => 4 * random()) };
} };

test('at every decision the tip is what the strong opponent does there, whatever the network says', async t => {
  const seen = await holdToTheStrongOne(byChance, deals(60, 500).filter(isAsked));
  t.diagnostic(JSON.stringify(seen));
  for (const [what, least] of [['plays', 150], ['higher', 50], ['game', 30], ['kontra', 120], ['re', 30], ['tout', 1], ['card', 700], ['counted', 60], ['earlier', 20], ['decided', 1200]]) assert.ok(seen[what] >= least, `${what}: ${JSON.stringify(seen)}`);
});

const DEALS = Number(process.env.DEALS ?? 5);
test(`and so it is with the network of the page, from all four seats of ${DEALS} deals`, async t => {
  const seen = await holdToTheStrongOne(await networkInNode('large'), deals(DEALS, 2).filter(({ entries }) => entries.length > 6));
  t.diagnostic(JSON.stringify(seen));
  assert.ok(seen.card > 20 && seen.plays > 5 && seen.kontra > 5, JSON.stringify(seen));
});

/** The table with your tips from a network whose answers the test gives. */
function withTips(t, { state = 'ready', isOn = true } = {}) {
  const clock = clockFor(t), page = sitDownAt(browser().window(), { onChange: () => page.tips?.look(page.table) }), network = new MadeUpNetwork(state), reckoner = new MadeUpReckoner(leaves);
  Object.assign(page, { clock, network, isOn, heard: [] });
  page.tips = new RealTips({ advise: adviceFrom({ network, reckoner }), status: () => network.status, isOn: () => page.isOn, onChange: tips => page.heard.push(tips.map(tip => tip && (tip.advice?.move ?? tip.missing ?? tip.state))) });
  network.onStatus = () => page.tips.look(page.table);
  return page;
}
const HAND = cards('EO HO GU SU H10 H8 G10 S9'), sorted = list => list.toSorted((a, b) => a - b);
/** Rechts deals, so you lead; and Drüben plays with the Gras-Sau. */
function youLead(page) {
  page.table.deals(3);
  for (const card of HAND) page.table.tap(card);
  page.table.tell({ place: 2, move: YES });
  page.table.tell({ place: 2, move: RUF_GRAS });
}

test('your card and a Kontra beside it are asked about at once, your card first, and what was asked before the next tap is dropped', async t => {
  const page = withTips(t), { network, table } = page;
  youLead(page);
  assert.deepEqual([network.left.map(({ open, rank }) => [open, rank]), page.tips.tips.map(tip => tip?.state)], [[[sorted(HAND), 1], [[NO, KONTRA], 1]], ['none', 'none', 'none']]);
  const [mine, kontra] = network.left;
  mine.say({ [card('H8')]: .9, [card('GU')]: .1 });
  kontra.say({ [NO]: .8, [KONTRA]: .2 });
  await settled();
  assert.deepEqual([page.tips.tips.map(tip => tip?.advice?.move ?? tip?.missing), page.tips.tips.slice(0, 2).map(({ at }) => at)], [[card('H8'), NO, 'turn'], table.state.mine.map(({ state }) => state.at)]);
  // The next tap brings other questions, or none.
  const before = network.asked.length;
  table.tap(card('H8'));
  assert.deepEqual([page.tips.tips.map(tip => tip?.advice ?? null), network.left.map(({ open }) => open)], [[null, null, null], [[NO, KONTRA]]]);
  table.tell({ place: 1, move: KONTRA });
  assert.deepEqual([network.asked[before].signal.aborted, network.left.length], [true, 0], 'nobody needs to know any more whether you would have said it');
});

test('a tip comes by itself as soon as the network is there, and one that came too late can be asked for again', async t => {
  const page = withTips(t, { state: 'loading' }), { network } = page;
  youLead(page);
  assert.deepEqual([page.tips.tips.map(tip => tip.missing), network.asked.length], [['loading', 'loading', 'turn'], 0]);
  network.stand('ready');
  assert.equal(network.left.length, 2);
  network.left[0].fail('late');
  await settled();
  assert.deepEqual([page.tips.tips[0].missing, network.left.length], ['late', 1]);
  page.tips.want(0);
  assert.equal(network.left.length, 2);
  network.left.at(-1).say({ [card('EO')]: 1 });
  await settled();
  assert.equal(page.tips.tips[0].advice.move, card('EO'));
});

test('without tips nothing is asked and nothing is said, and as somebody leaves the table what is on its way is dropped', async t => {
  const page = withTips(t, { isOn: false }), { network, tips, table } = page;
  youLead(page);
  assert.deepEqual([network.asked.length, tips.tips], [0, [null, null, null]]);
  page.isOn = true;
  tips.look(table);
  assert.equal(network.left.length, 2);
  page.isOn = false;
  tips.look(table);
  assert.deepEqual([network.left.length, tips.tips, network.asked.every(({ signal }) => signal.aborted)], [0, [null, null, null], true]);
  page.isOn = true;
  tips.drop();
  tips.look(table);
  assert.deepEqual([network.left.length, tips.tips, page.clock.timers], [0, [null, null, null], 0]);
});
