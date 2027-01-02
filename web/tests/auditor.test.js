/** Who goes through the deals that are over where nobody has looked at them yet (auditor.js): what he finds is what a look back at the deal finds, he asks each thing once, and only as long as somebody wants it. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { FILES } from '../network/files.js';
import { adviceFrom, kiName } from '../src/lib/advise.js';
import { Auditor } from '../src/lib/auditor.js';
import { isWeighed } from '../src/lib/cost.js';
import { Deals, DEALS_KEY, REAL_DEALS_KEY } from '../src/lib/deals.js';
import { earlierOf } from '../src/lib/earlier.js';
import { pastOf } from '../src/lib/past.js';
import { Reviewer } from '../src/lib/review.js';
import { RULES } from '../src/lib/settings.js';
import { answer } from './fixtures/chance-network.js';
import { settled } from './fixtures/clock.js';
import { Deal, Review } from './fixtures/engine.js';
import { lookedBack } from './fixtures/looked-back.js';
import { MadeUpNetwork } from './fixtures/made-up-network.js';
import { deals as played, sitDownAt, tellAll } from './fixtures/real-game.js';
import { reckonerInNode } from './fixtures/reckoner-in-node.js';
import { browser } from './fixtures/storage.js';

const NO = 32, READY = { state: 'ready', part: 1 }, KI = kiName(FILES.large), loose = words => words.replaceAll('\u00a0', ' ');
/** Counts as the page's worker does, but gives up on the second trick, which takes long; so some deals have a card that could not be counted. With open cards it counts nothing here. */
const counter = { ...reckonerInNode, async apart(position, order, hands) { return position.moves.filter(move => move < NO).length < 8 ? null : reckonerInNode.apart(position, order, hands); }, reached: async () => null };

/** A deal as the page's own table keeps it. */
function keptOf({ number, seat, cards, moves }, more) {
  const deal = Deal.restore(RULES, seat, cards, moves), bill = deal.bill();
  deal.free();
  return { deal: number + 1, seat, cards, moves, paid: bill?.paid[0] ?? 0, tipped: false, found: null, ...more };
}
/** Of every kind, from every seat, and a Sie among them: each deal once. */
const SOME = played(40, 3000).filter(({ number, seat }) => number % 4 === seat && (number < 3026 || number === 3039)).map(deal => keptOf(deal));

/** A list of these deals, and who goes through them. `asked` are the steps that the KI was asked about, as "deal step". */
function listed(all, { deals = new Deals(browser().window()), network = { answer, status: READY }, reckoner = counter, status = () => network.status, net = KI, Engine = Review } = {}) {
  const page = {
    deals, network, asked: [], told: [], ends: [],
    get round() { return page.told.at(-1) ?? null; },
    get rows() { return earlierOf({ all: page.auditor.all(), only: false, round: null, isLost: false, top: 0 }, 0).rows; },
    /** Until he has ended. */
    async ended() { while (page.auditor.isOn) await settled(); },
  };
  for (const kept of all) deals.add(kept);
  const advise = adviceFrom({ network, reckoner });
  page.auditor = new Auditor({
    advise(seen, how) { if (seen.record) { const { cards, moves } = seen.record(); page.asked.push(`${cards.join()} ${moves.length}`); } return advise(seen, how); },
    status, net, deals, onChange(round, isLost = false) { page.told.push(round); if (!round) page.ends.push(isLost); },
  }, Engine);
  network.onStatus = () => page.auditor.look();
  return page;
}
/** What a row says of a deal's sum, in the words of the look back: that has them behind the number of the deal and how it ended. */
const saysOf = ({ cost, says }) => (cost === '0' ? 'nichts verschenkt' : /^−\d/.test(cost) ? `${cost.slice(1)} Punkte verschenkt` : cost || says);
/** The same of the look back, opened for itself, with nothing found before. */
async function lookOf(kept) {
  const past = pastOf(await lookedBack({ ...kept, found: null }, answer, counter), null, READY);
  return [past, loose(past.count.slice(past.ended.length).replace(/^ · /, ''))];
}

test('what the list says of a deal is what its look back says, whatever was played, and after that the deal is done', { timeout: 280_000 }, async () => {
  const page = listed(SOME), { auditor } = page, seen = {};
  assert.deepEqual([page.rows.length, page.rows.filter(({ opens, cost }) => opens && cost !== '–')], [SOME.length, []]);
  auditor.start();
  await page.ended();
  assert.deepEqual(page.ends, [false]);
  const { rows } = page, { length } = page.asked;
  for (const [nth, row] of rows.entries()) {
    const kept = SOME[SOME.length - 1 - nth];
    assert.equal(row.number, String(kept.deal).replace(/(\d)(\d{3})$/, '$1.$2'), 'the newest first');
    if (!row.opens) {
      assert.deepEqual([row.cost, row.says, / Sie$/.test(row.played)], ['', 'nichts zu entscheiden', true]);
      seen.sie = true;
      continue;
    }
    const [past, count] = await lookOf(kept);
    assert.equal(saysOf(row), count, `deal ${kept.deal}`);
    assert.ok(past.played === row.played || past.played.startsWith(row.played.split(',')[0].replace('\u00ad', '')), `${past.played}: ${row.played}`);
    seen[row.cost === '0' ? 'nothing' : row.cost ? 'cost' : /geworfen$/.test(row.played) ? 'thrown' : 'unknown'] = true;
  }
  assert.deepEqual(Object.keys(seen).sort(), ['cost', 'sie', 'thrown', 'unknown'].concat(seen.nothing ? ['nothing'] : []).sort(), 'some of every kind');
  assert.equal(new Set(page.asked).size, length, 'nothing is asked twice');
  auditor.start();
  assert.deepEqual([auditor.isOn, page.asked.length, page.told.at(-1)], [false, length, null], 'there is nothing left');
  // And whoever opens one finds there what the list says, before anybody is asked.
  const row = rows.find(({ cost }) => /^−\d/.test(cost)), now = [], reviewer = new Reviewer({ advise: () => new Promise(() => {}), status: () => READY, net: KI, needs() {}, reckoner: { reached: () => new Promise(() => {}) }, deals: page.deals, onChange: review => { now.push(review); } }, Review);
  reviewer.open(row.kept);
  assert.ok(loose(pastOf(now[0], null, READY).count).endsWith(` · ${saysOf(row)}`));
  reviewer.close();
});

test('so it is at the real table, with the names of that, also of a deal that has ended early, and one that is put right is open again', { timeout: 280_000 }, async () => {
  const kept = [], isWhole = ({ entries }) => entries.length > 20;
  for (const [nth, deal] of played(12, 3100).filter(deal => deal.number % 4 === deal.seat && isWhole(deal)).entries()) {
    const page = sitDownAt(browser().window());
    page.table.open(true);
    await tellAll(page, deal, ({ tricks }) => { if (nth % 2 && tricks.flatMap(({ cards }) => cards.filter(Boolean)).length > 13) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
    if (nth % 2) { page.table.early(true); page.evening.tell('points', 48); page.table.finish(); }
    kept.push(...page.deals.all().map(one => ({ ...one, deal: nth + 1, name: `deal ${nth}` })));
    page.table.dispose();
  }
  assert.ok(kept.length > 4 && kept.some(({ told }) => told) && kept.some(({ told }) => !told), `${kept.length}`);
  const page = listed(kept, { deals: new Deals(browser().window(), REAL_DEALS_KEY) });
  page.auditor.start();
  await page.ended();
  const { rows, asked: { length } } = page;
  for (const [nth, row] of rows.entries()) {
    const [past, count] = await lookOf(kept[kept.length - 1 - nth]);
    assert.deepEqual([saysOf(row), row.played.split(',')[0]], [count, past.played.split(' ')[0]]);
    assert.match(row.played, /^(Du|Links|Drüben|Rechts), /);
  }
  const wrong = kept.find(({ told }) => !told), last = wrong.entries.at(-1);
  page.deals.add({ ...wrong, entries: wrong.entries.slice(0, -1), paid: wrong.paid + 10 });
  assert.equal(page.rows.filter(({ cost }) => cost === '–').length, 1);
  page.deals.add({ ...wrong, entries: [...wrong.entries.slice(0, -1), last] });
  page.auditor.start();
  await page.ended();
  assert.deepEqual([page.rows, page.asked.length > length], [rows, true]);
});

/** The engine, and how many of the deals that it has given are not given back yet. */
function countingEngine() {
  const count = { given: 0, left: 0 }, { of, real } = Review;
  const watched = one => { const free = one.free.bind(one); count.given += 1; count.left += 1; one.free = () => { count.left -= 1; free(); }; return one; };
  const whole = make => (...how) => { const review = make.apply(Review, how), at = review.at.bind(review); review.at = nth => watched(at(nth)); return watched(review); };
  return { count, Engine: { of: whole(of), real: whole(real) } };
}

test('no card is weighed where you played as the KI, as the sum does not hang on it, and every deal of the engine is given back', { timeout: 280_000 }, async () => {
  // Whoever counts is not told whose cards these are, but how many moves there were.
  const weighed = [], inOrder = list => list.toSorted((one, other) => one - other), { count, Engine } = countingEngine();
  const reckoner = { ...counter, async apart(position, ...how) { weighed.push(position.moves.length); return counter.apart(position, ...how); } };
  const page = listed(SOME.slice(0, 8), { reckoner, Engine }), { auditor, deals } = page;
  auditor.start();
  await page.ended();
  await settled();
  assert.deepEqual([count.left, count.given > 100], [0, true], `${count.given}`);
  const due = [], same = [];
  for (const kept of deals.all()) {
    const review = Review.of(RULES, kept.seat, kept.cards, kept.moves);
    for (const [nth, { at, trick }] of review.steps().entries()) if (isWeighed(trick)) (kept.found.steps[nth].like === 'same' ? same : due).push(at);
    review.free();
  }
  assert.ok(due.length > 5 && same.length > 5, `${due.length} and ${same.length}`);
  assert.deepEqual(inOrder(weighed), inOrder(due));
  // So it is where he is stopped in the middle.
  const other = waiting({ Engine });
  other.auditor.start();
  await say(other);
  other.auditor.halt();
  await settled();
  assert.equal(count.left, 0);
});

test('where only the sum is wanted nobody is asked to count with open cards, nor what the others cost beside a card that the KI would have played too, nor when yours would have been the better one', async () => {
  const asked = [], [kept] = SOME.filter(({ moves }) => moves.length > 30), judge = async isBrief => {
    let now = null, weighed = 0, sought = 0;
    const weigher = { ...counter, apart(...how) { weighed += 1; return counter.apart(...how); }, async onlyIf() { sought += 1; return null; } };
    const reviewer = new Reviewer({ advise: adviceFrom({ network: { answer, status: READY }, reckoner: weigher }), status: () => READY, net: KI, needs() {}, deals: new Deals(null), isBrief, reckoner: { async reached() { asked.push(isBrief); return null; } }, onChange(reviewed) { now = reviewed ?? now; } }, Review);
    reviewer.open(kept);
    while (now.steps.some(({ asking, weighing, like }) => asking || weighing && like !== 'same')) await settled();
    for (let turns = 0; turns < 20; turns += 1) await settled();
    reviewer.close();
    const cards = now.steps.filter(({ trick }) => isWeighed(trick));
    return [weighed, cards.filter(({ like }) => like !== 'same').length, cards.length, sought, cards.filter(({ like }) => like === 'far').length];
  };
  const [brief, others, all, sought, far] = await judge(true);
  assert.deepEqual([asked, brief, others < all, sought], [[], others, true, 0]);
  const [whole, , , wholeSought] = await judge(false);
  assert.ok(asked.length > 0 && whole > brief, `${whole} and ${brief}`);
  assert.ok(far > 0 && wholeSought === far, `when a card would have been the better one is asked only by who looks at the deal, and once for each of the ${far}: ${wholeSought}`);
});

test('where the browser has no room for all that is found the newest deals stay judged, and the next time there is less to do', { timeout: 280_000 }, async () => {
  const all = SOME.filter(({ moves }) => moves.length > 30).slice(0, 7), rich = browser(), size = site => site.records.get(DEALS_KEY).length, free = listed(all, { deals: new Deals(rich.window()) }), bare = size(rich);
  free.auditor.start();
  await free.ended();
  const needs = size(rich) - bare, isLeft = ({ cost }) => cost === '–';
  assert.ok(!free.rows.some(isLeft));
  for (const part of [.4, .8]) {
    const site = browser({ room: DEALS_KEY.length + bare + Math.floor(part * needs) }), page = listed(all, { deals: new Deals(site.window()) }), judged = () => page.rows.filter(row => !isLeft(row)).length, newest = () => page.rows.findIndex(isLeft);
    page.auditor.start();
    await page.ended();
    const [then, { length }] = [judged(), page.asked];
    assert.ok(newest() >= Math.floor(part * all.length) - 1 && page.rows.length === all.length, `${newest()} of ${all.length} with room for ${part}`);
    page.auditor.start();
    await page.ended();
    assert.ok(judged() >= then && page.asked.length - length < length, `${judged()} after ${then}, asked ${length} and ${page.asked.length - length}`);
  }
});

// ---- When somebody is asked, and when not.

/** Played to its end, in which you have decided something from the second trick on. */
const LONG = SOME.filter(({ moves }) => moves.length > 30).slice(0, 4);
/** One question after the other waits for the test. Where the card of the KI's is yours there is nothing to be counted for the sum. */
const waiting = (options = {}) => listed(LONG, { network: new MadeUpNetwork(), ...options });
const first = page => page.network.left[0];
/** The KI says that it is for the first open move, whatever that is. */
async function say(page) { first(page).say({ [first(page).open[0]]: 1 }); await settled(); await settled(); }
async function sayAll(page, until = () => false) { while (page.network.left.length && !until()) await say(page); }

test('nobody is asked before somebody has pressed, whatever becomes of the list, of the KI or of the deals', async () => {
  const page = waiting({ network: new MadeUpNetwork('off') }), { auditor, network, deals } = page;
  auditor.all();
  for (const state of ['loading', 'ready', 'failed', 'ready']) network.stand(state);
  auditor.rest(true);
  auditor.rest(false);
  auditor.look();
  auditor.halt();
  deals.add(SOME.find(kept => !LONG.includes(kept)));
  auditor.all();
  await settled();
  assert.deepEqual([network.asked.length, page.asked, page.told, auditor.isOn], [0, [], [], false]);
});

test('he begins with the newest deal and says which one he is at, one question at a time and after everybody who plays', async () => {
  const page = waiting(), { auditor, network } = page, keys = auditor.all().map(({ key }) => key);
  auditor.start();
  assert.deepEqual([page.round, network.left.length], [{ nth: 1, of: 4, key: keys[0], part: null }, 1]);
  assert.ok(page.asked[0].startsWith(LONG.at(-1).cards.join()));
  const rows = earlierOf({ all: auditor.all(), only: false, round: page.round, isLost: false, top: 0 }, 55e6);
  assert.deepEqual([rows.rows.map(({ cost }) => cost), rows.line, rows.press], [['…', '–', '–', '–'], 'Spiel 1 von 4 …', { words: 'Halt', small: '', faint: false }]);
  await sayAll(page, () => page.round?.nth === 2);
  assert.deepEqual([page.round, page.rows.map(({ cost }) => cost === '–')], [{ nth: 2, of: 4, key: keys[1], part: null }, [false, true, true, true]]);
  await sayAll(page);
  assert.deepEqual([page.ends, auditor.isOn, new Set(network.asked.map(({ rank }) => rank)), page.rows.some(({ cost }) => cost === '–'), new Set(page.asked).size], [[false], false, new Set([2]), false, page.asked.length]);
});

test('"Halt" ends it at once, keeps what was found by then, and the next time only the rest is asked', async () => {
  const page = waiting(), { auditor, network, deals } = page;
  auditor.start();
  for (let answers = 0; answers < 3; answers++) await say(page);
  const { length } = page.asked, last = network.left[0];
  auditor.halt();
  assert.deepEqual([last.signal.aborted, network.left.length, auditor.isOn, page.ends, page.round], [true, 0, false, [false], null]);
  await settled();
  assert.deepEqual([network.left.length, page.asked.length, deals.all().at(-1).found.steps.filter(({ like }) => like).length, page.rows[0].cost], [0, length, length - 1, '–']);
  auditor.start();
  await sayAll(page);
  // That one question alone had no answer yet.
  assert.deepEqual([page.asked.length - new Set(page.asked).size, page.asked[length], page.ends], [1, page.asked[length - 1], [false, false]]);
});

test('while somebody looks at a deal nothing is asked for the list, and then it goes on with the one that it was at, or without that if it is done by then', async () => {
  const page = waiting(), { auditor, network, deals } = page, keys = auditor.all().map(({ key }) => key);
  auditor.start();
  await say(page);
  await say(page);
  auditor.rest(true);
  await settled();
  const { length } = page.asked;
  for (const state of ['loading', 'ready']) network.stand(state);
  auditor.look();
  assert.deepEqual([network.left.length, page.asked.length, auditor.isOn], [0, length, true]);
  auditor.rest(false);
  assert.deepEqual([network.left.length, page.round], [1, { nth: 1, of: 4, key: keys[0], part: null }]);
  auditor.rest(true);
  // Whoever looks at it has it judged to its end.
  await lookedBack(deals.all().at(-1), answer, counter, { deals });
  auditor.rest(false);
  assert.equal(page.round.key, keys[1]);
  // Everything is closed while somebody looks at a deal.
  auditor.rest(true);
  auditor.halt();
  auditor.rest(false);
  await settled();
  assert.deepEqual([network.left.length, auditor.isOn], [0, false]);
});

test('what another window has found meanwhile in the deal that he is at stays as he is stopped there', async () => {
  const site = browser(), page = waiting({ deals: new Deals(site.window()) }), { auditor } = page;
  auditor.start();
  await say(page);
  await say(page);
  await lookedBack(page.deals.all().at(-1), answer, counter, { deals: new Deals(site.window()) });
  assert.notEqual(page.rows[0].cost, '–');
  auditor.halt();
  assert.deepEqual(page.rows.map(({ cost }) => cost === '–'), [false, true, true, true]);
});

test('as long as the KI is on its way one sees how far it is; it begins as soon as that is there, and ends where it does not come or goes, and what was found stays', async () => {
  const page = waiting({ network: new MadeUpNetwork('loading') }), { auditor, network } = page, line = () => earlierOf({ all: auditor.all(), only: false, round: page.round, isLost: page.ends.at(-1) ?? false, top: 0 }, 0).line;
  network.stand('loading', .41);
  auditor.start();
  assert.deepEqual([network.asked.length, loose(line())], [0, 'Lädt noch: 41 %']);
  network.stand('loading', 1);
  assert.equal(line(), 'KI …');
  network.stand('ready');
  assert.deepEqual([network.left.length, line()], [1, 'Spiel 1 von 4 …']);
  await sayAll(page, () => page.round?.nth === 2);
  await say(page);
  network.stand('failed');
  assert.deepEqual([auditor.isOn, page.ends, line(), page.rows.map(({ cost }) => cost === '–')], [false, [true], 'Die KI ist nicht geladen.', [false, true, true, true]]);
  await settled();
  network.stand('ready');
  assert.equal(network.left.length, 0, 'and it does not begin anew by itself');
  network.stand('failed');
  auditor.start();
  assert.deepEqual([auditor.isOn, page.ends], [false, [true, true]]);
});

test('a deal in which the KI has no answer to something is tried once, and again only as somebody presses anew', async () => {
  const page = waiting(), { auditor, network } = page;
  auditor.start();
  network.left[0].fail('late');
  await settled();
  await sayAll(page);
  assert.deepEqual([page.ends, page.rows.map(({ cost }) => cost === '–')], [[false], [true, false, false, false]]);
  const { length } = page.asked;
  auditor.start();
  assert.deepEqual(page.round && [page.round.nth, page.round.of], [1, 1]);
  await sayAll(page);
  assert.deepEqual([page.rows[0].cost === '–', page.asked.length], [false, length + 1]);
});

test('deals that come to their end meanwhile in another window are in the list and have their turn, and one that is gone by then is missed by nobody', async () => {
  const site = browser(), page = waiting({ deals: new Deals(site.window()) }), { auditor } = page, other = new Deals(site.window()), another = SOME.filter(kept => !LONG.includes(kept) && kept.moves.length > 30);
  auditor.start();
  await say(page);
  other.add(another[0]);
  assert.equal(page.rows[0].number, String(another[0].deal).replace(/(\d)(\d{3})$/, '$1.$2'));
  await sayAll(page, () => page.round?.nth === 2);
  assert.deepEqual([page.round.of, page.round.key], [5, auditor.all()[0].key], 'the newest is next');
  // All of them go, but for one.
  site.records.set('schafkopf.deals.v1', JSON.stringify([another[1]]));
  await sayAll(page);
  assert.deepEqual([page.rows.length, page.rows[0].cost === '–', page.ends], [1, false, [false]]);
});

test('what another KI has said counts as nothing, what the engine cannot follow any more can be neither opened nor asked about, and neither stops him', async () => {
  const page = listed([LONG[0], { ...LONG[1], moves: LONG[1].moves.slice(0, 12) }, LONG[2]]), { auditor } = page;
  auditor.start();
  await page.ended();
  assert.deepEqual(page.rows.map(({ opens, played, cost }) => [opens, played === 'nicht mehr lesbar', cost === '–', cost === '']), [[true, false, false, page.rows[0].cost === ''], [false, true, false, true], [true, false, false, page.rows[2].cost === '']]);
  const { rows } = page, later = listed([], { deals: page.deals, net: '0123456789ab 1' });
  assert.deepEqual(later.rows.map(({ cost }) => cost), ['–', '', '–']);
  later.auditor.start();
  await later.ended();
  assert.deepEqual([later.asked.length, later.rows], [page.asked.length, rows.map((row, nth) => ({ ...row, kept: later.rows[nth].kept }))]);
});

test('a deal that was looked at only in part stands open, and whatever stands in the place of what was found costs nothing but itself', async () => {
  const page = listed(LONG);
  page.auditor.start();
  await page.ended();
  const { rows } = page, all = page.deals.all();
  for (const spoil of [found => ({ ...found, steps: found.steps.slice(1) }), found => ({ ...found, steps: found.steps.map(() => 7) }), found => ({ ...found, steps: found.steps.map(step => ({ ...step, shares: 'x' })) }), () => 5, () => ({ net: KI })]) {
    // Nothing of the same KI may be there before, or the two would be put together.
    page.deals.found(all[0], { net: '', steps: [] });
    page.deals.found(all[0], spoil(all[0].found));
    assert.deepEqual(page.rows.map(({ cost, says }) => [cost, says]), rows.map(({ cost, says }, nth) => (nth === rows.length - 1 ? ['–', ''] : [cost, says])));
  }
});
