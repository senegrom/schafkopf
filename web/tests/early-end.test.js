/** A deal at the real table that ends before its last card: it lies on the sheet for the bill with all that is certain of it, is written down once, and is there again wherever one goes back
 * to it. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { render } from 'svelte/server';
import { laid, THERE } from '../gallery/real-table.js';
import { SETS } from '../src/cards/sets.js';
import { REAL_KEY, toldOf, UNTOLD } from '../src/lib/real.js';
import { showReal } from '../src/lib/real-screen.js';
import { TABLE_KEY } from '../src/lib/real-table.js';
import { RULES } from '../src/lib/settings.js';
import { AND_ON, BACK, CANCEL, CLEAR, CLOSE, EARLY, NOT_PLAYED_OUT, RESTART, WRITE } from '../src/lib/words.de.js';
import { Reviewer } from '../src/lib/review.js';
import { price, Real } from '../src/wasm/schafkopf.js';
import { clockFor } from './fixtures/clock.js';
import { Deal } from './fixtures/engine.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';
import { deals, sitDownAt, tellAll } from './fixtures/real-game.js';
import { browser } from './fixtures/storage.js';

const NOUGHT = [0, 0, 0, 0], HELD = { lifted: null, aside: null, sheet: null, more: 0, tips: [], ki: { state: 'off', part: 0 } };
const plain = ({ at: _, mine, ...state }) => ({ ...state, mine: mine.map(({ about, state: { at: _, ...rest } }) => ({ about, ...rest })) });
const isPlayed = ({ entries }) => entries.length > 12, cardsIn = ({ tricks }) => tricks.flatMap(({ cards }) => cards.filter(Boolean)).length;

/** Somebody at the table who has told this deal until so many cards lie there. */
async function untilCards(deal, count, { storage = browser().window(), page = sitDownAt(storage) } = {}) {
  page.table.open(true);
  await tellAll(page, deal, state => { if (cardsIn(state) >= count) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
  return page;
}
/** What those who have played this deal would tell of it in the end. */
function truthOf({ seat, cards, moves }) {
  const whole = Deal.restore(RULES, seat, cards, moves), told = toldOf(whole.bill(), whole.view().game), { paid } = whole.bill();
  whole.free();
  return { told, paid };
}
/** Tells on the sheet whatever is not there yet. */
function tellMissing(page, truth) {
  for (const part of ['declarer', 'kind', 'partner', 'tout', 'points', 'schwarz', 'all', 'runs', 'kontra', 're']) if (page.evening.state.told[part] !== truth[part]) page.evening.tell(part, truth[part]);
}
const DEAL = deals(60, 900).find(deal => isPlayed(deal) && deal.seat === 1 && truthOf(deal).told.kind === 'ruf' && truthOf(deal).told.points % 60 > 1);

test('wherever a deal ends, the sheet has what is certain by then, and with the rest told it is the bill that the engine pays', async t => {
  clockFor(t);
  const seen = {}, count = what => { seen[what] = (seen[what] ?? 0) + 1; };
  for (const [index, deal] of deals(120, 1000).filter(isPlayed).entries()) {
    const page = await untilCards(deal, 1 + index * 7 % 27), where = `deal ${deal.number} from seat ${deal.seat}`, { table, evening } = page, { told: truth, paid } = truthOf(deal);
    if (page.state.stage !== 'asks') continue;
    table.early(true);
    const { early, told, begun, open } = evening.state;
    assert.deepEqual([page.state.isEarly, begun, told], [true, false, early.told], where);
    // Around the first card somebody may still say something.
    for (const part of ['declarer', 'kind', ...!page.state.asks.asides.length ? ['tout', 'kontra', 're'] : []]) assert.equal(told[part], truth[part], `${part} in ${where}`);
    for (const part of ['partner', 'all']) if (told[part] !== null) { assert.equal(told[part], truth[part], `${part} in ${where}`); count(part); }
    assert.ok(early.runs[0] <= truth.runs && truth.runs <= early.runs[1] && told.runs === early.runs[0], where);
    if (truth.runs) count(told.runs === truth.runs ? 'all Laufende' : told.runs ? 'some Laufende' : 'no Laufende');
    assert.deepEqual([told.points, told.schwarz, open.points], [null, false, told.tout ? open.points : [true, true]], 'the Augen are not known');
    const taken = early.taken.reduce((sum, taken) => sum + taken, 0), lying = page.state.tricks.slice(0, Math.floor(cardsIn(page.state) / 4)).flatMap(({ cards }) => cards.map(({ card }) => [0, 0, 0, 2, 3, 4, 10, 11][card & 7]));
    assert.equal(taken, lying.reduce((sum, augen) => sum + augen, 0), where);
    tellMissing(page, truth);
    assert.deepEqual(evening.state.told, truth, where);
    table.finish();
    assert.deepEqual([evening.state.totals, evening.state.last.told, evening.state.early, page.state.stage, page.state.deal, page.state.dealer, page.state.isEarly], [paid, truth, null, 'hand', 2, (4 - deal.seat) % 4, false], where);
    count(truth.tout ? 'tout' : truth.kind);
    table.dispose();
  }
  for (const [what, least] of [['partner', 40], ['all', 3], ['all Laufende', 30], ['some Laufende', 2], ['no Laufende', 5], ['ruf', 100], ['solo', 30], ['wenz', 8], ['tout', 8]]) assert.ok(seen[what] >= least, `${what}: ${JSON.stringify(seen)}`);
});

test('there is a way for it from the first card on, and in nobody\'s way before that, nor while something is put right', async () => {
  const words = new Set();
  await tellAll(sitDownAt(browser().window()), DEAL, state => {
    const { foot } = showReal(state, HELD), at = foot.findIndex(button => button?.id === 'early');
    if (!cardsIn(state)) return assert.equal(at, -1);
    // Where a word can still be said its place is taken, and the way is in the menu alone.
    assert.equal(at, state.asks.asides.length ? -1 : 1);
    words.add(foot[at]?.words);
  });
  assert.deepEqual([...words].filter(Boolean), [EARLY]);
  const page = await untilCards(DEAL, 6), { at } = page.state.tricks[0].cards.find(card => card.at !== null);
  page.table.change(at);
  page.table.early(true);
  assert.deepEqual([page.state.isEarly, page.evening.state.early, page.state.change?.at], [false, null, at]);
  page.table.back();
  // Nor is there anything to be ended where a hand is being told, or the bill lies there.
  const over = sitDownAt(browser().window());
  over.table.open(true);
  over.table.early(true);
  assert.equal(over.state.isEarly, false);
  await tellAll(over, DEAL);
  over.table.early(true);
  assert.deepEqual([over.state.stage, over.state.isEarly], ['over', false]);
});

test('closed again it leads back to the deal as it was, and what was told there waits as long as no card comes', async t => {
  clockFor(t);
  const page = await untilCards(DEAL, 12), { table, evening } = page, before = plain(page.state), { told: truth } = truthOf(DEAL);
  // By hand somebody is telling another game meanwhile.
  evening.tell('kind', 'wenz');
  table.early(true);
  assert.equal(evening.state.told.kind, 'ruf');
  tellMissing(page, truth);
  assert.equal(evening.state.begun, true);
  table.early(false);
  assert.deepEqual([plain(page.state), evening.state.told, evening.state.totals], [before, { ...UNTOLD, kind: 'wenz' }, NOUGHT]);
  table.early(true);
  assert.deepEqual(evening.state.told, truth);
  // "Zurück" takes off what was told there, not what the cards have shown, and no other bill.
  evening.back();
  assert.deepEqual([evening.state.told, evening.state.begun, evening.state.news], [evening.state.early.told, false, { what: 'cleared' }]);
  evening.tell('points', 45);
  table.early(false);
  const { asks } = page.state;
  table.tap(asks.open[0].move);
  while (cardsIn(page.state) % 4) table.tap(page.state.asks.open[0].move);
  table.early(true);
  assert.equal(evening.state.told.points, null, 'more has fallen, and it is counted anew');
  table.open(false);
  assert.deepEqual([evening.state.early, evening.state.told.kind], [null, 'wenz'], 'at the other table the sheet is the one for games that are told by hand');
  table.open(true);
  assert.equal(page.state.isEarly, true);
});

test('all of it is there again after the page was loaded anew, and the deal is in the totals once', async t => {
  clockFor(t);
  const storage = browser().window(), page = await untilCards(DEAL, 12, { storage }), { told: truth, paid } = truthOf(DEAL);
  page.table.early(true);
  tellMissing(page, truth);
  const again = sitDownAt(storage);
  assert.deepEqual([again.state.isEarly, again.evening.state.early], [false, null], 'nobody is at the table yet');
  again.table.open(true);
  assert.deepEqual([plain(again.state), again.evening.state.told, again.evening.state.begun], [plain(page.state), truth, true]);
  // The page is closed after the bill was written, and before the next deal was.
  again.evening.write();
  assert.deepEqual(again.evening.state.totals, paid);
  const third = sitDownAt(storage);
  third.table.open(true);
  third.table.finish();
  assert.deepEqual([third.evening.state.totals, third.state.stage, third.state.deal, JSON.parse(storage.getItem(REAL_KEY)).bills.length], [paid, 'hand', 2, 1]);
});

test('"Zurück" takes its bill off again, also one that was put right by hand, and however often it is written it is there once', async t => {
  clockFor(t);
  const storage = browser().window(), page = await untilCards(DEAL, 12, { storage }), { told: truth, paid } = truthOf(DEAL), before = plain(page.state), bills = () => JSON.parse(storage.getItem(REAL_KEY)).bills.length;
  const write = () => { page.table.early(true); tellMissing(page, truth); page.table.finish(); };
  write();
  page.table.back();
  assert.deepEqual([page.evening.state.totals, plain({ ...page.state, news: null }), page.state.news], [NOUGHT, before, { what: 'back' }]);
  page.table.early(true);
  assert.deepEqual(page.evening.state.told, truth, 'what was told of it is there again');
  page.table.finish();
  // On the sheet it is the last bill like any other, and put right there it is still the bill of this deal.
  page.evening.back();
  assert.deepEqual([page.evening.state.told, page.evening.state.totals], [truth, NOUGHT]);
  page.evening.tell('kontra', !truth.kontra);
  page.evening.write();
  assert.notDeepEqual(page.evening.state.totals, paid);
  page.table.back();
  assert.deepEqual([page.evening.state.totals, bills()], [NOUGHT, 0]);
  page.table.early(true);
  assert.deepEqual(page.evening.state.told, { ...truth, kontra: !truth.kontra, re: false }, 'and the sheet has it as it was put right');
  page.table.early(false);
  // Taken back there, it lies on the sheet, and is written at the table: then it does not lie there any more.
  write();
  page.evening.back();
  page.table.back();
  write();
  assert.deepEqual([page.evening.state.totals, page.evening.state.begun, bills()], [paid, false, 1]);
  // The next deal is another one, though nothing of it is different.
  await untilCards(DEAL, 12, { page });
  write();
  assert.deepEqual([page.evening.state.totals, bills()], [paid.map(paid => 2 * paid), 2]);
});

test('a game that was told by hand just before is asked about, and one of the same deal is never there twice', async t => {
  clockFor(t);
  const page = await untilCards(DEAL, 12), { told: truth, paid } = truthOf(DEAL), { table, evening } = page;
  for (const [part, value] of Object.entries(truth)) if (value !== UNTOLD[part]) evening.tell(part, value);
  evening.write();
  assert.deepEqual(evening.state.totals, paid);
  table.early(true);
  tellMissing(page, truth);
  table.finish();
  assert.deepEqual([evening.state.asks, evening.state.totals, page.state.isEarly, page.state.deal], ['twice', paid, true, 1]);
  evening.ask(false);
  assert.deepEqual([evening.state.asks, evening.state.told], [false, truth]);
  table.finish();
  table.finish();
  assert.deepEqual([evening.state.totals, page.state.deal, evening.state.asks], [paid.map(paid => 2 * paid), 2, false]);
  // The other way round it is asked as well, and two that were told by hand are two.
  for (const [part, value] of Object.entries(truth)) if (value !== UNTOLD[part]) evening.tell(part, value);
  assert.deepEqual([evening.write(), evening.state.asks, evening.write(), evening.state.asks], [false, 'twice', true, false]);
  for (const [part, value] of Object.entries(truth)) if (value !== UNTOLD[part]) evening.tell(part, value);
  assert.equal(evening.write(), true);
});

test('what is missing is said, and nothing is written; and a window that is behind writes nothing either', async t => {
  clockFor(t);
  const site = browser(), page = await untilCards(DEAL, 12, { storage: site.window() }), other = sitDownAt(site.window()), { told: truth, paid } = truthOf(DEAL);
  other.table.open(true);
  page.table.early(true);
  assert.equal(other.state.isEarly, true);
  page.table.finish();
  assert.deepEqual([page.evening.state.news.what, page.evening.state.totals, page.state.deal], ['lacks', NOUGHT, 1]);
  tellMissing(page, truth);
  page.table.finish();
  assert.deepEqual([other.state.isEarly, other.evening.state.early, other.state.deal, other.evening.state.totals], [false, null, 2, paid]);
  other.table.finish();
  assert.deepEqual(other.evening.state.totals, paid);
});

test('a bill from before the deals had names comes off with the way back as well', async t => {
  clockFor(t);
  const storage = browser().window(), page = sitDownAt(storage), change = (key, part) => { const record = JSON.parse(storage.getItem(key)); part(record); storage.setItem(key, JSON.stringify(record)); };
  await tellAll(page, DEAL);
  page.table.next(true);
  change(TABLE_KEY, ({ last }) => { delete last.name; delete last.isEarly; });
  change(REAL_KEY, ({ bills }) => { delete bills[0].deal; });
  const again = sitDownAt(storage);
  assert.deepEqual(again.evening.state.totals, truthOf(DEAL).paid);
  again.table.back();
  assert.deepEqual([again.evening.state.totals, again.state.stage, again.state.news], [NOUGHT, 'over', { what: 'back' }]);
});

test('where the browser keeps nothing it goes on all the same', async t => {
  clockFor(t);
  const page = sitDownAt(null), { told: truth, paid } = truthOf(DEAL);
  page.table.open(true);
  let told = 0;
  page.table.deals(3 - DEAL.seat);
  for (const card of DEAL.hand) page.table.tap(card);
  while (cardsIn(page.state) < 8 && page.state.stage === 'asks') {
    const { open, asides } = page.state.asks, all = [...open, ...asides.flatMap(({ open }) => open)], next = DEAL.entries.slice(told).findIndex(entry => all.some(one => one.place === entry.place && one.move === entry.move));
    if (DEAL.entries[told + next].move < 32) page.table.tap(DEAL.entries[told + next].move); else page.table.tell(DEAL.entries[told + next]);
    told += next + 1;
  }
  page.table.early(true);
  tellMissing(page, truth);
  page.table.finish();
  assert.deepEqual([page.evening.state.totals, page.state.deal], [paid, 2]);
  page.table.back();
  assert.deepEqual(page.evening.state.totals, NOUGHT);
});

// ---- What is seen of it.
const face = await svelteModule('<script>let { card = null } = $props();</script><u data-card={card}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`) });
const RealScreen = await load('RealScreen.svelte'), on = new Proxy({}, { get: () => () => {} });
const sheet = name => { const { settings, ...rest } = laid(name, { Real, price, Reviewer }), html = render(RealScreen, { props: { ...rest, settings: { ...settings, cards: SETS[0].id }, on } }).body; return html.slice(html.indexOf('<dialog')); };
const words = html => html.split(/<[^>]*>/).join(' ').replace(/\s+/g, ' ').trim(), buttons = html => [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].map(([, tag, inside]) => /aria-label="([^"]*)"/.exec(tag)?.[1] ?? words(inside));

test('the sheet says how many Augen have fallen so far, and of the Laufende how many there are at least', () => {
  const head = name => words(/class="anew[^>]*>(.*?)<\/div>/s.exec(sheet(name))[1]), runs = name => words(/id="told-runs"[^>]*>(.*?)<\/p>/s.exec(sheet(name))[1]);
  assert.deepEqual(['there-early', 'there-early-first', 'there-early-tout', 'longest-early'].map(name => [name, head(name), runs(name)]), [
    ['there-early', 'Augen bisher Spieler 27, Gegner 34', 'Laufende ab 3'],
    // Nobody can say yet who plays with him.
    ['there-early-first', '', 'Laufende ab 3'],
    ['there-early-tout', '', 'Laufende ab 3?'],
    ['longest-early', 'Augen bisher Spieler 24, Gegner 0', 'Laufende, mind. 3'],
  ]);
});

test('its buttons lead back to the deal, clear what was told, and write it down as the end of a deal', () => {
  for (const [name, expected] of [['there-early', [CLOSE, BACK, `${WRITE} ${AND_ON}`]], ['there-early-told', [CLOSE, `${BACK} ${CLEAR}`, `${WRITE} ${AND_ON}`]], ['there-early-twice', [CLOSE, CANCEL, WRITE]]]) {
    const all = buttons(sheet(name));
    assert.deepEqual([all.slice(-3), all.includes(RESTART)], [expected, false], name);
  }
  assert.ok(words(sheet('there-early-twice')).includes('Steht schon da. Nochmal?'));
  assert.deepEqual([buttons(sheet('there-menu-early')).includes(`${EARLY} ${NOT_PLAYED_OUT}`), words(sheet('there-menu')).includes(EARLY)], [true, false]);
  assert.equal(Object.keys(THERE).filter(name => laid(name, { Real, price, Reviewer }).state.isEarly).length, 6);
});
