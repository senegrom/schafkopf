import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import * as reviews from '../gallery/reviews.js';
import { adviceFrom } from '../src/lib/advise.js';
import { areAlike } from '../src/lib/alike.js';
import { Deals } from '../src/lib/deals.js';
import { NetworkClient } from '../src/lib/network-client.js';
import { Reviewer } from '../src/lib/review.js';
import { card, cards } from './fixtures/cards.js';
import { clockFor, settled } from './fixtures/clock.js';
import { Review } from './fixtures/engine.js';
import { MadeUpDeal } from './fixtures/made-up-deal.js';
import { MadeUpNetwork } from './fixtures/made-up-network.js';
import { MadeUpReckoner } from './fixtures/made-up-reckoner.js';
import { reviewOf } from './fixtures/made-up-review.js';
import { MadeUpWorker } from './fixtures/made-up-worker.js';
import { browser } from './fixtures/storage.js';

const { AGREED, EARLIER, LED, LONG, LOST, NEITHER, RECKONED, SAVED, THROWN, TOUT, TWELVE } = reviews;
const [WEITER, SPIELE, KONTRA] = [32, 33, 57], RUF_GRAS = 35, WENZ = 37, HERZ_SOLO = 45;
// The deals of the gallery. In the twelfth your decisions are "Weiter", which goes without saying, Kontra, and a card in each of the first seven tricks.
const REACHED = TWELVE.steps.map(({ reached }) => reached), CARDS_OF_TWELVE = [2, 3, 4, 5, 6, 7, 8];
/** The KI, and the one that a later version of the game may have: another network, or another way to count. */
const LARGE = '904600c3960f 1', NEXT = '0123456789ab 1', COUNTS_ANEW = '904600c3960f 2';

/** What counting makes of the card that the KI likes best at such a step of the gallery: there it says which one is played in its place, and whether also in place of yours. */
const asCounted = ({ advice, like, move } = {}, first) => (advice?.by !== 'counted' || first === move && like !== 'far' ? first : advice.move);

/** A page that looks back at deals that are over. `now` is what it was told last, `asked` are the steps that the KI was asked about, and `counted` those of which the
 * reckoner was asked what their cards come to. A card of the KI's it `counts` out at once. */
function lookBack(t, { deals = new Deals(browser().window()), network = new MadeUpNetwork(), net = LARGE, Engine = Review, counts = asCounted, onChange = () => {} } = {}) {
  const clock = clockFor(t), ats = [], page = {
    clock, deals, network, needs: 0, reckoner: new MadeUpReckoner(), told: [], reviewer: null,
    /** The steps of which the KI has been asked what it would have said before the lead. */
    leads: new Set(),
    get now() { return page.told.at(-1) ?? null; },
    /** The step that it is asked about, which may take two questions of one and the same `signal`. */
    next: null, signal: null,
    get asked() { return ats.map(at => page.now.steps.findIndex(step => step.at === at)); },
    get counted() { return page.reckoner.asked.map(({ step }) => step); },
    /** The questions so far, to either of them. */
    get questions() { return [network.asked.length, page.reckoner.asked.length]; },
    stand(...how) { network.stand(...how); },
  };
  const cards = new MadeUpReckoner(({ order: [first] }) => ({ card: counts(Object.values(reviews).find(({ kept }) => kept.cards.join() === page.now.kept.cards.join())?.steps[page.next], first), second: null }));
  const advise = adviceFrom({ network, reckoner: cards });
  page.reviewer = new Reviewer({
    // Asked for the game that it would be, or for what it would have said before the lead, the KI is not given the deal itself.
    advise(seen, how) {
      const { on, steps } = page.now;
      if (how.signal !== page.signal) Object.assign(page, { signal: how.signal, next: [on, ...steps.keys()].find(nth => nth !== null && steps[nth].asking && !steps[nth].like) });
      if (seen.record) ats.push(seen.record().moves.length);
      return advise(seen, how);
    },
    status: () => network.status, net, needs() { page.needs += 1; }, reckoner: page.reckoner, deals, onChange(reviewed) { page.told.push(reviewed); onChange(reviewed, page); },
  }, Engine);
  network.onStatus = () => page.reviewer.look();
  return page;
}
/** One that looks at this deal, as the last of those that are kept. */
function openAt(t, { kept }, options) {
  const page = lookBack(t, options);
  page.deals.add(kept);
  page.reviewer.open(kept);
  return page;
}

const partsOf = advice => Object.fromEntries(advice.shares.map(({ move, part }) => [move, part]));
/** The KI, or the reckoner, has its answer. */
async function say(page, parts) { page.network.left[0].say(parts); await settled(); }
async function fail(page, missing) { page.network.left[0].fail(missing); await settled(); }
async function count(page, reached = REACHED[page.counted.at(-1)]) { page.reckoner.left[0].say(reached); await settled(); }
/** Whether the question on its way is what it would have said before the lead: that comes first where Kontra or Re is asked for once more. */
function isLead({ next, now, leads }) {
  if (!now.steps[next].view.repeats || leads.has(next)) return false;
  leads.add(next);
  return true;
}
/** The KI says of the step that it is asked about what it does in the gallery. Before a game is named it is asked once more whether it would have played. */
async function sayAsIn(wanted, page) {
  const { next } = page, { steps } = wanted, { kind, advice, game } = steps[next], isWord = page.network.left[0].open.includes(SPIELE);
  await say(page, partsOf(isLead(page) ? steps.find(step => step.kind === kind).advice : isWord ? (kind === 'name' ? steps[next - 1].advice : advice) : kind === 'say' ? game : advice));
}
/** All that the KI has to say, as in the gallery. */
async function answerSaid(page, wanted) { while (page.network.left.length) await sayAsIn(wanted, page); }
async function answerAll(page, wanted) {
  while (page.network.left.length || page.reckoner.left.length) {
    if (page.reckoner.left.length) await count(page, wanted.steps[page.counted.at(-1)].reached);
    if (page.network.left.length) await sayAsIn(wanted, page);
  }
}
/** The KI would have done all that you did, but for these steps; and it would play a Wenz. */
async function agree(page, others = {}) {
  while (page.network.left.length) {
    const { open } = page.network.left[0], { steps } = page.now, { next } = page, nth = isLead(page) ? steps.findIndex(({ kind }) => kind === steps[next].kind) : next, { move } = steps[nth];
    await say(page, open.includes(move) ? others[nth] ?? { [move]: 1 } : { [open.includes(SPIELE) ? SPIELE : WENZ]: 1 });
  }
}
/** The marks, with a minus for a step that is none of the strip. */
const marks = ({ now }) => now.steps.map(({ like, counts }) => `${counts ? '' : '-'}${like}`);

/** The same review. What the KI says may differ by a thousandth; and of the games only those are told in the gallery of which it thinks. */
function assertAlike(got, wanted, what) {
  const thought = game => game && { ...game, shares: game.shares.filter(({ part }) => part >= .001) }, moves = advice => advice && { ...advice, shares: advice.shares.map(({ move }) => move).toSorted((a, b) => a - b) };
  const plain = ({ over, bill, on, steps, kept }) => ({ over, bill, on, kept: { ...kept, found: null }, steps: steps.map(({ advice, game, ...step }) => ({ ...step, advice: moves(advice), game: moves(thought(game)) })) });
  assert.deepEqual(plain(got), plain(wanted), what);
  for (const [nth, { advice, game }] of got.steps.entries()) for (const [one, other] of [[advice, wanted.steps[nth].advice], [thought(game), wanted.steps[nth].game]]) {
    const shares = one?.shares ?? [];
    for (const [at, { move, part }] of shares.entries()) assert.ok(Math.abs(part - partsOf(other)[move]) < .0011 && (!at || part <= shares[at - 1].part), `${what}, step ${nth}: ${part}`);
  }
}

test('the review shows of every deal in the gallery what stands there, and all of it at once when it is opened again', async t => {
  for (const [name, wanted] of Object.entries({ AGREED, EARLIER, LED, LONG, LOST, NEITHER, RECKONED, SAVED, THROWN, TOUT, TWELVE })) {
    const page = lookBack(t), { deals, reviewer, network } = page, { kept } = wanted;
    deals.add(kept);
    reviewer.open(kept);
    assert.deepEqual(page.now.steps.map(({ asking, counting, like, advice, reached }) => [asking, counting, like, advice, reached]), wanted.steps.map(({ kind }) => [true, kind === 'card', null, null, null]), 'nothing is said before it was found');
    await answerAll(page, wanted);
    assertAlike(page.now, wanted, name);
    assert.ok(network.asked.every(({ rank }) => rank === 2), 'whoever plays and whoever wants a tip goes first');
    const { questions, told } = page;
    reviewer.close();
    assert.equal(page.now, null);
    told.length = 0;
    // As the table hands it over, with nothing found.
    reviewer.open(kept);
    assert.deepEqual([told.length, page.questions, page.clock.timers, page.needs], [1, questions, 0, 1], 'nothing is asked or counted twice, and nobody wants the KI for it');
    assertAlike(page.now, wanted, `${name} again`);
    reviewer.close();
    t.mock.restoreAll();
  }
});

// ---- What goes first.

test('the KI is asked about one step after the other; as soon as one is on show that goes first, and then the others', async t => {
  const page = openAt(t, TWELVE), { reviewer } = page;
  assert.deepEqual([page.asked, page.now.on], [[0], null]);
  for (let answers = 0; answers < 3; answers += 1) await sayAsIn(TWELVE, page);
  assert.deepEqual([page.asked, page.now.on], [[0, 1, 2, 3], null]);
  await sayAsIn(TWELVE, page);
  assert.deepEqual([page.asked.at(-1), page.now.on], [4, 3], 'it begins at the Gras-Zehn, where the KI was clear for the Herz-Acht');
  reviewer.show(7);
  assert.deepEqual([page.asked.at(-1), page.network.left[0].signal.aborted, page.now.on], [4, false, 7], 'what is under way comes to its end');
  await sayAsIn(TWELVE, page);
  await sayAsIn(TWELVE, page);
  assert.deepEqual(page.asked, [0, 1, 2, 3, 4, 7, 5]);
  reviewer.close();
  // Where it says yes it is asked for the word first, and then for the game that it would be.
  const thrown = openAt(t, THROWN);
  await sayAsIn(THROWN, thrown);
  assert.deepEqual([thrown.asked, thrown.network.left[0].open.includes(WENZ), thrown.now.steps[0].asking], [[0], true, true]);
  await sayAsIn(THROWN, thrown);
  assert.deepEqual([thrown.network.left.length, thrown.now.steps[0].asking, thrown.now.steps[0].game.move], [0, false, RUF_GRAS]);
  thrown.reviewer.close();
});

test('the cards of the step on show are counted first, then those of the last trick, and so on to the first', async t => {
  const page = openAt(t, TWELVE, { network: new MadeUpNetwork('failed') }), { reviewer } = page;
  assert.deepEqual([page.now.on, page.counted], [2, [2]]);
  await count(page);
  assert.deepEqual(page.counted, [2, 8]);
  reviewer.show(5);
  assert.deepEqual([page.counted, page.reckoner.left[0].signal.aborted], [[2, 8], false]);
  for (let answers = 0; answers < 4; answers += 1) await count(page);
  assert.deepEqual([page.counted, page.now.steps.map(({ counting }) => counting)], [[2, 8, 5, 7, 6, 4], [false, false, false, true, true, false, false, false, false]]);
  for (let answers = 0; answers < 2; answers += 1) await count(page);
  assert.deepEqual([page.counted, page.reckoner.left.length, page.now.steps.map(({ reached }) => reached)], [[2, 8, 5, 7, 6, 4, 3], 0, REACHED]);
  reviewer.close();
});

test('nobody who looks at another step waits until the first trick is counted, which takes by far the longest', async t => {
  const page = openAt(t, TWELVE, { network: new MadeUpNetwork('failed') }), { reviewer } = page, [first] = page.reckoner.left, { length } = page.told;
  reviewer.show(1);
  assert.deepEqual([page.counted, first.signal.aborted], [[2], false], 'of a word nothing has to be counted');
  reviewer.show(3);
  await settled();
  assert.deepEqual([first.signal.aborted, page.counted, page.now.steps[2].counting, page.told.length], [true, [2, 3], true, length + 2], 'and nothing is told of it');
  for (let answers = 0; answers < 6; answers += 1) await count(page);
  assert.deepEqual(page.counted, [2, 3, 8, 7, 6, 5, 4, 2], 'its turn comes again');
  reviewer.show(8);
  assert.equal(page.reckoner.left[0].signal.aborted, false, 'and nothing cuts it off where all else is there');
  reviewer.close();
});

// ---- Where it begins.

test('it begins at the first step that is far off, whatever comes later, else at the first of the strip', async t => {
  const page = openAt(t, TWELVE);
  await agree(page);
  assert.deepEqual([marks(page), page.now.on], [['-same', ...Array(8).fill('same')], 1], 'the "Weiter" is none of the strip');
  page.reviewer.close();
  const other = openAt(t, TWELVE);
  await agree(other, { 4: { [card('GU')]: .5, [card('H10')]: .5 }, 6: { [card('SU')]: .9, [card('H8')]: .01, [card('GU')]: .09 }, 8: { [card('GU')]: 1 } });
  assert.deepEqual([marks(other), other.now.on], [['-same', 'same', 'same', 'same', 'other', 'same', 'far', 'same', 'far'], 6]);
  other.reviewer.close();
});

test('after a lost deal it begins at the last card of yours with which it was lost, with the KI and without, as soon as what comes after that is counted', async t => {
  // In the second trick the Schellen-Acht loses the deal, but the others give it back, and in the third the Eichel-Ober loses it for good. The KI is clear for something else
  // from the second on.
  for (const state of ['ready', 'loading', 'failed', 'off']) {
    const page = openAt(t, LOST, { network: new MadeUpNetwork(state) }), told = nth => LOST.steps[nth].reached;
    if (state === 'ready') { await answerSaid(page, LOST); assert.deepEqual([marks(page)[3], marks(page)[4]], ['far', 'far']); }
    for (const nth of [7, 6, 5]) {
      assert.deepEqual([page.now.on, page.counted.at(-1)], [null, nth], 'whatever the KI says');
      await count(page, told(nth));
    }
    await count(page, told(4));
    assert.deepEqual([page.now.on, page.counted, page.clock.timers], [4, [7, 6, 5, 4, 3], 0], `${state}: nobody waits for the first trick, which takes the longest`);
    page.reviewer.close();
    t.mock.restoreAll();
  }
  // It is not waited for longer than a second.
  const slow = openAt(t, LOST, { network: new MadeUpNetwork('failed') });
  await count(slow, LOST.steps[7].reached);
  slow.clock.pass(1000);
  assert.equal(slow.now.on, 2, 'by then nobody knows of one');
  slow.reviewer.close();
  // Where no card of yours has lost it, it is the first that is far off; and without the KI the first card.
  for (const [network, on] of [['ready', 3], ['failed', 2]]) {
    const others = openAt(t, LOST, { network: new MadeUpNetwork(network) });
    await answerSaid(others, LOST);
    while (others.reckoner.left.length) await count(others, LOST.steps[others.counted.at(-1)].reached.map(one => ({ ...one, paid: -150 })));
    assert.equal(others.now.on, on);
    others.reviewer.close();
  }
  // Nor is anything counted out first after a deal that was won.
  const won = openAt(t, SAVED, { network: new MadeUpNetwork('failed') });
  assert.equal(won.now.on, 2);
  won.reviewer.close();
});

test('if that takes more than a second it begins at the first card, and from then on it stands still', async t => {
  const page = openAt(t, TWELVE), { clock, reviewer } = page;
  clock.pass(999);
  assert.deepEqual([page.now.on, page.told.length], [null, 1]);
  clock.pass(1);
  assert.deepEqual([page.now.on, page.told.length, clock.timers], [2, 2, 0]);
  reviewer.show(0);
  await answerAll(page, TWELVE);
  assert.deepEqual([page.now.on, marks(page).slice(0, 4)], [0, ['same', 'same', 'same', 'far']], 'and a "Weiter" that goes without saying stays while the deal is open, once it stood there');
  assert.deepEqual(page.now.steps.map(({ tells }) => tells), [false, ...Array(8).fill(true)], 'but it does not count among those in which you did as the KI');
  reviewer.go(1);
  assert.deepEqual([page.now.on, page.now.steps[0].counts, page.now.earlier], [1, true, true]);
  reviewer.close();
  reviewer.open(TWELVE.kept);
  assert.deepEqual([page.now.on, page.now.steps[0].counts, page.now.steps[0].tells], [3, false, false]);
  // Whoever does not wait goes on from where it would begin by then.
  const quick = openAt(t, TWELVE);
  await sayAsIn(TWELVE, quick);
  await sayAsIn(TWELVE, quick);
  quick.reviewer.go(1);
  assert.deepEqual([quick.now.on, quick.now.steps[0].counts, quick.clock.timers], [2, false, 0]);
  const shown = openAt(t, TWELVE);
  shown.reviewer.show(4);
  assert.deepEqual([shown.now.on, shown.clock.timers], [4, 0]);
  await answerAll(shown, TWELVE);
  assert.equal(shown.now.on, 4);
});

test('a single decision is on show at once, and stands in the strip whatever the KI says of it', async t => {
  for (const [wanted, says] of [[THROWN, { [WEITER]: 1 }], [AGREED, { [WEITER]: 1 }], [THROWN, { [SPIELE]: 1 }]]) {
    const page = openAt(t, wanted);
    assert.deepEqual([page.now.on, page.now.steps.length, page.now.steps[0].asking, page.now.bill, page.clock.timers], [0, 1, true, null, 0]);
    await agree(page, { 0: says });
    assert.deepEqual([page.now.steps[0].counts, page.now.steps[0].tells, page.now.steps[0].asking, page.now.earlier, page.now.later], [true, true, false, false, false]);
    page.reviewer.close();
  }
});

// ---- With the KI and without.

test('without the KI everything else is there at once, also while it is on its way, and once it is there it is asked', async t => {
  for (const state of ['off', 'failed']) {
    const page = openAt(t, TWELVE, { network: new MadeUpNetwork(state) });
    assert.deepEqual([page.now.on, page.now.steps.map(({ asking, like, counts }) => [asking, like, counts]), page.clock.timers], [2, TWELVE.steps.map(() => [false, null, true]), 0], state);
    while (page.reckoner.left.length) await count(page);
    assert.deepEqual([page.now.steps.map(({ reached }) => reached), page.network.asked.length], [REACHED, 0]);
    page.stand('loading', 0);
    assert.ok(page.now.steps.every(({ asking }) => asking), 'its answers are still to come');
    const { length } = page.told;
    for (const part of [.2, .4, .99]) page.stand('loading', part);
    assert.equal(page.told.length, length, 'how much of it has come is not told here');
    page.stand('ready');
    await answerAll(page, TWELVE);
    assert.deepEqual([page.now.on, marks(page)], [2, ['-same', 'same', 'same', 'far', 'other', 'far', 'same', 'same', 'same']]);
    page.reviewer.close();
  }
  // It takes longer than a second to get ready, so nobody waits for that.
  const loading = openAt(t, TWELVE, { network: new MadeUpNetwork('loading') });
  assert.deepEqual([loading.now.on, loading.now.steps.every(({ asking }) => asking), loading.clock.timers, loading.network.asked.length], [2, true, 0, 0]);
  loading.stand('failed');
  assert.deepEqual([loading.now.on, loading.now.steps.some(({ asking }) => asking)], [2, false]);
  loading.reviewer.close();
  // It is ready, and fails within the second for which it is awaited: then it is known where to begin.
  const short = openAt(t, TWELVE);
  assert.deepEqual([short.now.on, short.clock.timers], [null, 1]);
  short.stand('failed');
  assert.deepEqual([short.now.on, short.clock.timers], [2, 0]);
  short.reviewer.close();
});

test('where it has no answer to a step it goes on with the next, and is asked again as that step is looked at or it stands otherwise with the network, but in no circle', async t => {
  const page = openAt(t, TWELVE), { reviewer } = page;
  await fail(page, 'late');
  assert.deepEqual([page.asked, page.now.steps[0].asking, page.now.steps[0].like], [[0, 1], false, null]);
  await fail(page, new Error('something else'));
  await answerAll(page, TWELVE);
  assert.deepEqual([page.now.on, marks(page).slice(0, 3), page.asked.length], [3, ['null', 'null', 'same'], 9], 'where to begin does not wait for them');
  reviewer.show(1);
  assert.deepEqual([page.asked.at(-1), page.now.steps[1].asking, page.now.steps[0].asking], [1, true, false]);
  await answerAll(page, TWELVE);
  assert.deepEqual([marks(page)[1], page.asked.length], ['same', 10]);
  reviewer.look();
  assert.deepEqual([page.asked.at(-1), page.asked.length], [0, 11]);
  await fail(page, 'late');
  assert.equal(page.network.left.length, 0);
  for (let looks = 0; looks < 2; looks += 1) { reviewer.look(); await fail(page, 'late'); }
  assert.deepEqual([page.asked.length, page.network.left.length], [13, 0]);
  // It is let go for them, all at once.
  reviewer.look();
  const [question] = page.network.left;
  question.fail('late');
  page.stand('failed');
  await settled();
  assert.deepEqual([page.now.steps[0].asking, page.network.left.length], [false, 0]);
  page.stand('loading');
  assert.equal(page.now.steps[0].asking, true);
  page.stand('ready');
  await answerAll(page, TWELVE);
  assert.deepEqual(marks(page).slice(0, 3), ['-same', 'same', 'same']);
  const { length } = page.told;
  reviewer.look();
  assert.equal(page.told.length, length, 'there is nothing left to be asked');
  reviewer.close();
});

test('what another network has said, or the same with another way to count, is asked anew, and what was counted stands; as long as the new one has said nothing, the answers of the first are not lost', async t => {
  const site = browser(), version = net => openAt(t, TWELVE, { net, deals: new Deals(site.window()) }), likes = ({ now }) => now.steps.map(({ like }) => like), first = version(LARGE), none = TWELVE.steps.map(() => null);
  await answerAll(first, TWELVE);
  const said = likes(first);
  first.reviewer.close();
  // A new version of the game brings another one.
  for (const [answers, net] of [[0, COUNTS_ANEW], [0, NEXT], [1, NEXT]]) {
    const next = version(net);
    assert.deepEqual([likes(next), next.now.steps.map(({ reached }) => reached), next.questions, next.needs], [none, REACHED, [1, 0], 1]);
    assert.deepEqual([next.asked, next.now.steps[0].hand.game.kind], [[0], 'ruf']);
    for (let answer = 0; answer < answers; answer += 1) await say(next, { [WEITER]: 1 });
    next.reviewer.close();
    assert.deepEqual(new Deals(site.window()).all()[0].found.steps.map(({ like }) => like), answers ? ['same', ...none.slice(1)] : said, `after ${answers} answers`);
  }
  // Whoever still has the first version finds nothing of his own any more.
  const old = version(LARGE);
  assert.deepEqual([likes(old), old.questions], [none, [1, 0]]);
  old.reviewer.close();
});

test('with the client of the page: whoever plays and whoever wants a tip goes first, a network that is gone for a while is asked only for the rest, and nothing of a deal that is closed reaches the worker', async t => {
  globalThis.document ??= { baseURI: 'https://test.invalid/schafkopf/' };
  const made = [], network = new NetworkClient(() => page.reviewer.look(), () => { made.push(new MadeUpWorker({ ms: 100 })); return made.at(-1); }), page = lookBack(t, { network }), { reviewer, clock } = page;
  const pass = async ms => { for (let left = ms; left > 0; left -= 50) { clock.pass(50); await settled(); } }, played = { planes: new Uint8Array(1), mask: Uint8Array.of(1, 1, 1) };
  /** How many moves were open in each question that the last worker has had. */
  const heard = () => made.at(-1).questions.map(({ mask }) => mask.reduce((sum, can) => sum + can));
  const open = TWELVE.steps.map(step => step.open.length);
  reviewer.open(TWELVE.kept);
  reviewer.show(0);
  assert.deepEqual([page.now.steps[0].asking, made.length], [false, 0], 'nobody has wanted the KI yet');
  network.start('large');
  await settled();
  assert.deepEqual([page.now.steps[0].asking, heard()], [true, [open[0]]]);
  for (const rank of [1, 0]) network.answer(played, { rank, signal: new AbortController().signal });
  await pass(100);
  assert.deepEqual(heard(), [open[0], 3], 'the table');
  await pass(200);
  assert.deepEqual([heard().slice(0, 3), heard().length], [[open[0], 3, 3], 4], 'the tip, and then which game it would have been');
  await pass(200);
  assert.deepEqual([heard().slice(4), page.now.steps.filter(({ like }) => like).length], [[open[1], open[2]], 2]);
  // In the middle of a question it is let go, and comes back.
  network.stop();
  await settled();
  assert.ok(page.now.steps.every(({ asking }) => !asking));
  network.start('large');
  await settled();
  assert.deepEqual([made.length, page.now.steps.filter(({ like }) => like).length, heard()], [2, 2, [open[2]]]);
  await pass(2000);
  assert.deepEqual([heard().length, page.now.steps.every(({ like, asking }) => like && !asking)], [open.length - 2, true]);
  reviewer.open(LOST.kept);
  await pass(100);
  reviewer.close();
  const { length } = heard();
  await pass(2000);
  assert.equal(heard().length, length);
  network.stop();
  assert.equal(clock.timers, 0);
});

// ---- Closing it.

test('closing it ends every question at once, also one that somebody answers all the same, and keeps what was found; then only the rest is asked', async t => {
  for (const isDeaf of [false, true]) {
    const page = openAt(t, TWELVE, { network: new MadeUpNetwork('ready', { isDeaf }) }), { reviewer, network, reckoner, clock } = page;
    for (let answers = 0; answers < 3; answers += 1) await sayAsIn(TWELVE, page);
    await count(page);
    const [question] = network.left, [counting] = reckoner.left, { length } = page.told, questions = page.questions;
    reviewer.close();
    assert.deepEqual([question.signal.aborted, counting.signal.aborted, page.told.length, page.now, clock.timers], [true, true, length + 1, null, 0]);
    if (isDeaf) { question.say({ [card('H8')]: 1 }); counting.say(REACHED[7]); }
    clock.pass(5000);
    await settled();
    reviewer.close();
    reviewer.look();
    reviewer.show(1);
    reviewer.go(1);
    assert.deepEqual([page.told.length, page.questions], [length + 1, questions], 'nothing more is asked or told');
    reviewer.open(TWELVE.kept);
    assert.deepEqual([marks(page), page.now.steps.map(({ counting }) => counting)], [['-same', 'same', 'same', ...Array(6).fill('null')], [false, false, true, true, true, true, true, true, false]]);
    assert.deepEqual([page.now.steps[0].asking, page.asked.at(-1), page.counted.at(-1), page.needs], [false, 3, 7, 2], 'for the rest the KI is needed again');
    reviewer.close();
  }
});

test('what was found is written down when there is nothing more to find, and as the deal is left', async t => {
  const storage = browser().window(), { setItem } = storage, page = openAt(t, TWELVE, { deals: new Deals(storage) }), { deals, reviewer } = page;
  let written = 0;
  storage.setItem = (...record) => { written += 1; setItem(...record); };
  await answerAll(page, TWELVE);
  assert.equal(written, 1);
  reviewer.show(2);
  reviewer.close();
  assert.equal(written, 1, 'nothing was found since');
  // A deal that is not kept is looked at as well, and there is nothing to write.
  for (const isKept of [false, true]) {
    if (isKept) deals.add(LOST.kept);
    written = 0;
    reviewer.open(LOST.kept);
    await sayAsIn(LOST, page);
    await sayAsIn(LOST, page);
    reviewer.open(TWELVE.kept);
    assert.equal(written, Number(isKept));
  }
  reviewer.close();
});

test('where nothing can be kept a deal is looked at all the same, and what was found in it only once', async t => {
  const refuse = () => { throw new Error('SecurityError'); };
  for (const storage of [null, { getItem: refuse, setItem: refuse }]) {
    const page = openAt(t, TWELVE, { deals: new Deals(storage) });
    await answerAll(page, TWELVE);
    assert.deepEqual([page.now.on, page.now.steps[3].like, page.now.earlier, page.now.later], [3, 'far', true, true]);
    page.reviewer.close();
    page.reviewer.open(TWELVE.kept);
    assert.deepEqual(marks(page), Array(9).fill('null'));
    page.reviewer.close();
  }
  // No room is left, so the deal on the table is none of those that are kept. It was played after them.
  const site = browser(), storage = site.window(), deals = new Deals(storage);
  deals.add(THROWN.kept);
  storage.setItem = refuse;
  const page = openAt(t, TWELVE, { deals, network: new MadeUpNetwork('failed') });
  page.reviewer.show(0);
  page.reviewer.go(-1);
  assert.deepEqual([page.now.kept.deal, page.now.later], [THROWN.kept.deal, false]);
  page.reviewer.close();
});

test('what the reckoner gives up as too long is not counted again, and what it could not do is, the next time', async t => {
  const page = openAt(t, TWELVE, { network: new MadeUpNetwork('failed') }), { reviewer, reckoner } = page;
  await count(page, null);
  assert.deepEqual([page.now.steps[2].counting, page.now.steps[2].reached], [false, null]);
  reckoner.left[0].fail('the worker is gone');
  await settled();
  assert.deepEqual([page.now.steps[8].counting, page.now.steps[8].reached, page.counted], [false, null, [2, 8, 7]], 'and the others go on');
  while (reckoner.left.length) await count(page);
  const { length } = reckoner.asked;
  reviewer.close();
  reviewer.open(TWELVE.kept);
  assert.deepEqual([page.counted.slice(length), page.now.steps.map(({ counting }) => counting)], [[8], [...Array(8).fill(false), true]]);
  reviewer.close();
});

// ---- From one to another.

/** A Sie of Resi's leaves you nothing to decide. */
const SIE = { deal: 14, seat: 0, cards: cards('EA GA HA SA E10 G10 H10 S10 EO GO HO SO EU GU HU SU EK GK HK SK E9 G9 H9 S9 E8 G8 H8 S8 E7 G7 H7 S7'), moves: [], paid: -520, tipped: false, found: null };

test('a deal has a review if you had something to decide in it and it is over; and whatever the engine cannot follow has none', async t => {
  const page = lookBack(t), { reviewer } = page, { kept } = TWELVE;
  assert.deepEqual([TWELVE, THROWN, LOST].map(({ kept }) => reviewer.has(kept)), [true, true, true]);
  const without = { 'a Sie': SIE, 'one that goes on': { ...kept, moves: kept.moves.slice(0, -1) }, 'one that has not begun': { ...kept, moves: [] }, 'no such moves': { ...kept, moves: [1, 2, 3] }, 'more moves than there are': { ...kept, moves: [...kept.moves, 1] } };
  for (const [name, one] of Object.entries(without)) {
    reviewer.open(one);
    assert.deepEqual([reviewer.has(one), page.told.length], [false, 0], name);
  }
  reviewer.open(kept);
  const { length } = page.told;
  reviewer.open(SIE);
  assert.deepEqual([page.told.length, page.now.kept.deal], [length, 12], 'the one that is open stays');
  reviewer.close();
  assert.equal(lookBack(t, { Engine: class {} }).reviewer.has(kept), false, 'nor with an engine that has none');
});

test('‹ and › go through the steps of the strip, and beyond them into the deals before and after, but for those that have none', async t => {
  const page = lookBack(t, { network: new MadeUpNetwork('failed') }), { reviewer, deals } = page, where = () => [page.now.kept.deal, page.now.on, page.now.earlier, page.now.later];
  for (const one of [THROWN.kept, SIE, TWELVE.kept, { ...RECKONED.kept, moves: [1, 2, 3] }, LOST.kept]) deals.add(one);
  reviewer.open(TWELVE.kept);
  assert.deepEqual(where(), [12, 2, true, true]);
  for (const nth of [1, 0]) { reviewer.go(-1); assert.deepEqual(where(), [12, nth, true, true]); }
  reviewer.go(-1);
  assert.deepEqual(where(), [13, 0, false, true], 'the deal before, at its last step');
  const { length } = page.told;
  reviewer.go(-1);
  assert.deepEqual([where(), page.told.length], [[13, 0, false, true], length], 'there is nothing before it');
  reviewer.go(1);
  assert.deepEqual(where(), [12, 0, true, true], 'the deal after, at its first');
  for (let step = 1; step <= 8; step += 1) { reviewer.go(1); assert.deepEqual(where(), [12, step, true, true]); }
  reviewer.go(1);
  assert.deepEqual(where(), [16, 0, true, true]);
  reviewer.go(-1);
  assert.deepEqual(where(), [12, 8, true, true]);
  reviewer.go(1);
  for (let step = 1; step <= 7; step += 1) reviewer.go(1);
  assert.deepEqual(where(), [16, 7, true, false]);
  reviewer.go(1);
  assert.deepEqual(where(), [16, 7, true, false]);
  // Steps that there are not.
  for (const nth of [-1, 8, NaN, null, undefined]) reviewer.show(nth);
  assert.deepEqual(where(), [16, 7, true, false]);
  reviewer.close();
});

test('with the KI, too, they go into the next deal at its first step, wherever it is far off, and pass over what is none of the strip', async t => {
  const page = lookBack(t), { reviewer, deals } = page, where = () => [page.now.kept.deal, page.now.on, page.now.earlier, page.now.later];
  for (const { kept } of [THROWN, TWELVE, LOST]) deals.add(kept);
  reviewer.open(THROWN.kept);
  await answerAll(page, THROWN);
  reviewer.go(1);
  assert.deepEqual([where(), page.asked.at(-1)], [[12, null, true, true], 0], 'whether the "Weiter" is one of the strip is not known yet');
  await sayAsIn(TWELVE, page);
  await sayAsIn(TWELVE, page);
  assert.deepEqual(where(), [12, 1, true, true]);
  await answerAll(page, TWELVE);
  assert.deepEqual([page.now.on, page.now.steps[3].like], [1, 'far']);
  reviewer.go(-1);
  assert.deepEqual(where(), [13, 0, false, true], 'over the "Weiter" into the deal before');
  reviewer.go(1);
  assert.deepEqual(where(), [12, 1, true, true], 'and all of it is still there');
  reviewer.close();
  // The last step is a card, and is none that could still go.
  reviewer.open(LOST.kept);
  reviewer.go(-1);
  assert.deepEqual(where(), [16, 2, true, true], 'nobody has waited to see where it begins');
  reviewer.show(0);
  reviewer.go(-1);
  assert.deepEqual(where(), [12, 8, true, true]);
  reviewer.close();
  const fresh = lookBack(t);
  for (const { kept } of [THROWN, TWELVE, LOST]) fresh.deals.add(kept);
  fresh.reviewer.open(LOST.kept);
  fresh.reviewer.show(0);
  fresh.reviewer.go(-1);
  assert.deepEqual([fresh.now.kept.deal, fresh.now.on, fresh.now.steps[8].asking], [12, 8, true]);
  fresh.reviewer.close();
});

// ---- The marks.

test('another move is far off if the KI gave it less than 5 in 100 and its own at least 60, or if counting finds a card that is surely better', async t => {
  const [own, its, rest] = [card('G10'), card('H8'), card('S9')];
  for (const [parts, wanted] of [[[.0499, .6001], 'far'], [[.0501, .6001], 'other'], [[.0499, .5999], 'other'], [[.0001, .9], 'far'], [[.4, .5999], 'other'], [[.6, .39], 'same']]) {
    const page = openAt(t, TWELVE), [part, clear] = parts;
    page.reviewer.show(3);
    await say(page, { [WEITER]: 1 });
    await say(page, { [own]: part, [its]: clear, [rest]: Math.max(0, 1 - part - clear) });
    assert.deepEqual([page.asked.at(-1), page.now.steps[3].like], [1, wanted], `${parts}`);
    page.reviewer.close();
  }
  // In the sixth trick a card is counted out: the Eichel-Unter takes the place of the Herz-König, and you have played the Gras-Zehn. As it would take the place of that one as
  // well yours is far off, however much the KI alone was for it, and where it would not yours is only another card.
  const says = { 6: { [card('HK')]: .6, [card('G10')]: .3, [card('EU')]: .1 } };
  for (const [leaves, wanted] of [[card('EU'), 'far'], [card('G10'), 'other']]) {
    const asked = [], page = openAt(t, RECKONED, { counts({ at }, first) {
      if (at !== RECKONED.steps[6].at) return first;
      asked.push(first);
      return first === card('G10') ? leaves : card('EU');
    } });
    await agree(page, says);
    const { like, advice } = page.now.steps[6];
    assert.deepEqual([like, advice.move, advice.by, advice.alone], [wanted, card('EU'), 'counted', card('HK')]);
    assert.deepEqual(asked, [card('HK'), card('G10')], 'the KI\'s first choice, and then yours');
    page.reviewer.close();
  }
});

test('a card that makes no difference beside the KI\'s is the same, however little it was for that one, and is no reason to begin there', async t => {
  // All four Ober in your hand, of which you lead the highest and the KI the lowest.
  const page = openAt(t, TOUT, { network: new MadeUpNetwork() }), nth = TOUT.steps.findIndex(({ trick }) => trick === 0);
  await agree(page, { [nth]: { [card('SO')]: .999, [card('EO')]: .001 } });
  const { like, advice, counts, tells } = page.now.steps[nth];
  assert.deepEqual([like, advice.move, advice.by, counts, tells], ['same', card('SO'), 'ki', true, true]);
  page.reviewer.close();
  // It is kept like that, and stands there again.
  page.reviewer.open(TOUT.kept);
  assert.deepEqual([page.now.steps[nth].like, page.now.steps[nth].advice.move], ['same', card('SO')]);
  page.reviewer.close();
  // The Herz-Sau is worth more, and is above and below what others have.
  const other = openAt(t, TOUT);
  await agree(other, { [nth]: { [card('HA')]: .999, [card('EO')]: .001 } });
  assert.equal(other.now.steps[nth].like, 'far');
  other.reviewer.close();
});

test('two cards are alike if they are of one kind and worth the same, and nobody else has or has laid one between them', () => {
  const RUF = { trumps: cards('EO GO HO SO EU GU HU SU HA H10 HK H9 H8 H7') }, SOLO = { trumps: cards('EO GO HO SO EU GU HU SU SA S10 SK S9 S8 S7') }, WENZ_ = { trumps: cards('EU GU HU SU') };
  const alike = (one, other, theirs = '', { trumps } = RUF, trick = null) => areAlike({ view: { trumps, trick: trick && { cards: [null, ...cards(trick)] } }, hands: [cards(`${one} ${other}`), theirs ? cards(theirs) : [], [], []] }, card(one), card(other));
  assert.deepEqual([alike('EO', 'SO'), alike('SO', 'EO'), alike('EO', 'SO', 'HO'), alike('EO', 'SO', 'EU SU HA'), alike('EO', 'SO', '', RUF, 'HO EU E7')], [true, true, false, true, false], 'trumps');
  assert.deepEqual([alike('E7', 'E9'), alike('E7', 'E9', 'E8'), alike('E7', 'E9', 'E10 EA H8'), alike('E7', 'E9', '', RUF, 'E10 E8 EA'), alike('E7', 'E9', '', RUF, 'E10 EK EA')], [true, false, true, false, true], 'plain cards');
  // One that nobody has seen to the end was with somebody, whoever it was.
  const unseen = theirs => areAlike({ view: { trumps: RUF.trumps, trick: null }, hands: [cards('E7 E9'), [], [], []], unseen: cards(theirs) }, card('E7'), card('E9'));
  assert.deepEqual([unseen('E8'), unseen('EK H8')], [false, true]);
  // Worth something else, of another suit, and one of them trump.
  assert.deepEqual([alike('EA', 'E10'), alike('SO', 'EU'), alike('E8', 'G8'), alike('H8', 'E8'), alike('E8', 'E8')], [false, false, false, false, true]);
  // Which of them are trumps says the game: in a Wenz the Ober stands between König and Neun, and no Herz is one.
  assert.deepEqual([alike('S9', 'S7', 'S8', SOLO), alike('S9', 'S7', 'H8', SOLO), alike('H9', 'H7', 'H8', SOLO), alike('H9', 'H7', 'E8 S8', SOLO)], [false, true, false, true]);
  assert.deepEqual([alike('E9', 'E7', 'EO', WENZ_), alike('EO', 'GO', '', WENZ_), alike('EU', 'SU', 'GU', WENZ_), alike('EU', 'SU', 'GO', WENZ_)], [true, false, false, true]);
});

test('asked once more for a Kontra or a Re that it would have said before the lead the KI says that again, with the same shares, and is asked nothing else', async t => {
  for (const [wanted, nth, like] of [[EARLIER, 2, 'same'], [LONG, 4, 'far']]) {
    const page = openAt(t, wanted), { reviewer, network, deals } = page, lead = wanted.steps.findIndex(({ kind }) => kind === wanted.steps[nth].kind);
    await agree(page, { [lead]: { [KONTRA]: .96, [WEITER]: .04 } });
    const { advice, game, counts, tells, asking, view, ...its } = page.now.steps[nth], { length } = network.asked;
    assert.deepEqual([view.repeats, its.like, advice.move, advice.by, advice.shares.map(({ move, part }) => [move, Math.round(part * 100)]), game, counts, tells, asking], [true, like, KONTRA, 'ki', [[KONTRA, 96], [WEITER, 4]], null, true, true, false]);
    assert.ok(network.asked.every(({ open, rank }) => rank === 2 && open.length > 1));
    reviewer.close();
    reviewer.open(wanted.kept);
    assert.deepEqual([page.now.steps[nth].like, page.now.steps[nth].advice.move, network.asked.length, deals.all()[0].found.steps[nth].like], [like, KONTRA, length, like]);
    reviewer.close();
    t.mock.restoreAll();
  }
  // Had it said no there too, its answer to the second question is one that it has learned.
  const page = openAt(t, EARLIER);
  await agree(page, { 1: { [KONTRA]: .4, [WEITER]: .6 }, 2: { [WEITER]: 1 } });
  assert.deepEqual([page.now.steps[2].like, page.now.steps[2].advice.move], ['far', WEITER]);
  page.reviewer.close();
});

test('why the KI would have done so is said as behind a tip, it is there again with a deal that is kept, though that has only the shares, and there is none where counting has decided', async t => {
  let some = 0;
  for (const wanted of [TWELVE, RECKONED, LOST]) {
    const page = openAt(t, wanted), reasons = () => page.now.steps.map(({ reason }) => reason), { length } = page.network.asked;
    assert.deepEqual(reasons(), wanted.steps.map(() => null), 'and none before it has said anything');
    await answerAll(page, wanted);
    assert.deepEqual(reasons(), wanted.steps.map(({ reason }) => reason));
    assert.ok(page.now.steps.every(({ reason, advice }) => !reason || advice.by === 'ki'));
    some += reasons().filter(Boolean).length;
    page.reviewer.close();
    assert.doesNotMatch(JSON.stringify(page.deals.all()[0].found), /rule/, 'it is not kept');
    const { length: all } = page.network.asked;
    page.reviewer.open(wanted.kept);
    assert.deepEqual([reasons(), page.network.asked.length, all > length], [wanted.steps.map(({ reason }) => reason), all, true]);
    page.reviewer.close();
    t.mock.restoreAll();
  }
  assert.ok(some > 6, `${some} reasons`);
});

test('for a game that you name as a Tout, as it hardly ever does, the KI is no measure, but what it would have named is told; and where it thinks of a Tout it is one', async t => {
  const HERZ_TOUT = 55;
  for (const [part, wanted] of [[.009, 'tout'], [.011, 'far'], [.2, 'other'], [.9, 'same']]) {
    const page = openAt(t, TOUT);
    await agree(page, { 1: { [HERZ_SOLO]: 1 - part, [HERZ_TOUT]: part } });
    const { like, advice, counts } = page.now.steps[1];
    assert.deepEqual([like, advice.move, counts], [wanted, part > .5 ? HERZ_TOUT : HERZ_SOLO, true], `${part}`);
    page.reviewer.close();
    page.reviewer.open(TOUT.kept);
    assert.equal(page.now.steps[1].like, wanted, 'and so it is once more');
    page.reviewer.close();
    t.mock.restoreAll();
  }
});

test('a "Weiter" or "Nein" is none of the strip if the KI was sure of it to 99 in 100, and nothing else is ever left out', async t => {
  for (const [part, counts] of [[.9901, false], [.9899, true]]) {
    const page = openAt(t, TWELVE);
    await agree(page, { 0: { [WEITER]: part, [SPIELE]: 1 - part }, 1: { [KONTRA]: part, 32: 1 - part } });
    assert.deepEqual(marks(page).slice(0, 3), [`${counts ? '' : '-'}same`, 'same', 'same'], `${part}`);
    page.reviewer.close();
    page.reviewer.open(TWELVE.kept);
    assert.equal(page.now.steps[0].counts, counts, 'and so it is once more');
    page.reviewer.close();
  }
  // In the lost Solo with a Kontra there are three such words.
  const page = openAt(t, LONG);
  await agree(page, { 2: { [KONTRA]: .5, [WEITER]: .5 }, 4: { [WEITER]: .5, [KONTRA]: .5 } });
  assert.deepEqual(marks(page).slice(0, 5), ['same', 'same', 'same', '-same', 'same'], 'said with half a heart, and to a Tout');
  page.reviewer.close();
});

test('where nothing but such words was to be decided they all stand there', async t => {
  /** A deal as if there had been but these two of its decisions, the "Nein" to a Tout and to a Re. */
  const Words = { of(...deal) {
    const review = Review.of(...deal), ask = what => step => review[what](step + 3);
    return { steps: () => review.steps().slice(3, 5), at: ask('at'), hands: ask('hands'), points: ask('points'), after: ask('after'), closed: ask('closed'), isOpen: () => review.isOpen(), view: () => review.view(), bill: () => review.bill(), free: () => review.free() };
  } };
  const page = openAt(t, LONG, { Engine: Words });
  await agree(page);
  assert.deepEqual([marks(page), page.now.on], [['same', 'same'], 0]);
  page.reviewer.close();
});

test('of a game that you name with a hand on which it would have passed the KI says nothing, and is not asked which one it would be', async t => {
  const page = openAt(t, SAVED), { reviewer, network, deals } = page;
  await sayAsIn(SAVED, page);
  assert.deepEqual([page.asked, page.now.steps[0].like, network.left[0].open], [[0, 1], 'far', [WEITER, SPIELE]], 'before you named it you said yes');
  await sayAsIn(SAVED, page);
  const { like, advice, game, counts, asking, hand } = page.now.steps[1];
  assert.deepEqual([like, advice, game, counts, asking, hand.game], ['passed', null, null, true, false, SAVED.over.game]);
  assert.deepEqual([page.asked, network.asked.length], [[0, 1, 2], 3], 'and it is on with the next');
  reviewer.close();
  assert.deepEqual(Object.values(deals.all()[0].found.steps[1]), ['passed', null, null, [], [], null]);
  reviewer.open(SAVED.kept);
  assert.deepEqual([page.now.steps[1].like, page.asked.at(-1)], ['passed', 2], 'nor is it asked again');
  reviewer.close();
  // The same game, once it says yes to the hand: then it has one of its own.
  const other = openAt(t, SAVED);
  await say(other, { [SPIELE]: 1 });
  await say(other, { [WENZ]: 1 });
  await say(other, { [SPIELE]: 1 });
  await say(other, { [HERZ_SOLO]: 1 });
  assert.deepEqual([other.now.steps[1].like, other.now.steps[1].advice.move], ['far', HERZ_SOLO]);
  other.reviewer.close();
});

test('your hand is told in the game that was named, in the auction in yours, else in the one of the KI, and in a Rufspiel as long as none is known', async t => {
  const page = openAt(t, TWELVE), hands = () => page.now.steps.slice(0, 3).map(({ hand }) => hand && [hand.game.kind, hand.strength.trumps]);
  assert.deepEqual(hands(), [['ruf', 6], ['ruf', 6], null], 'with a card there is none');
  await say(page, { [WEITER]: 1 });
  assert.deepEqual(hands(), [['ruf', 6], ['ruf', 6], null], 'nor does it name a game with a "Weiter"');
  page.reviewer.close();
  const solo = openAt(t, LOST);
  assert.deepEqual(solo.now.steps.slice(0, 2).map(({ hand }) => hand.game), [LOST.over.game, LOST.over.game], 'you have named it in the end');
  await agree(solo);
  assert.deepEqual([solo.now.steps[0].game.move, solo.now.steps[0].hand.game], [WENZ, LOST.over.game]);
  solo.reviewer.close();
  const herz = openAt(t, THROWN);
  await say(herz, { [SPIELE]: 1 });
  await say(herz, { [HERZ_SOLO]: 1 });
  assert.deepEqual(herz.now.steps[0].hand.game, { kind: 'solo', suit: 2, tout: false });
  herz.reviewer.close();
});

// ---- What the page or its storage may do to it.

test('whatever stands in the storage in place of what was found is found anew, and costs nothing else', async t => {
  const page = openAt(t, TWELVE), { deals, reviewer } = page, { kept } = TWELVE, step = 4;
  await answerAll(page, TWELVE);
  reviewer.close();
  assert.equal(page.needs, 1);
  const [{ found }] = deals.all(), entry = found.steps[step], all = page.questions;
  const damaged = more => ({ ...found, steps: found.steps.map((one, nth) => (nth === step ? more && { ...entry, ...more } : one)) });
  const open = wrong => { deals.found(kept, wrong); reviewer.open(kept); const { now } = page, asks = page.network.left.length, counts = page.reckoner.left.length; reviewer.close(); return { now, asks, counts }; };
  assert.deepEqual([open(found).asks, open(found).counts], [0, 0]);
  for (const wrong of ['x', 7, [], {}, { net: found.net }, { ...found, steps: 'none' }, { ...found, steps: [] }, { ...found, steps: found.steps.slice(1) }]) {
    const { now, asks, counts } = open(wrong);
    assert.deepEqual([asks, counts, now.steps.some(({ like, reached }) => like || reached)], [1, 1, false], JSON.stringify(wrong)?.slice(0, 40));
  }
  const EA = card('EA'), [first, ...others] = entry.shares, [one, ...rest] = entry.reached;
  const says = [null, { like: null }, { like: 'weak' }, { move: null }, { move: EA }, { by: 'somebody' }, { shares: null }, { shares: [] }, { shares: [7] }, { shares: [[EA, 1], ...others] }, { shares: [[first[0], 1001], ...others] }, { shares: [[first[0], -1]] }, { shares: [[first[0], 'x']] }];
  for (const wrong of says) assert.deepEqual([open(damaged(wrong)).asks, page.now, open(damaged(wrong)).now.steps.map(({ like }) => like !== null)], [1, null, TWELVE.steps.map((_, nth) => nth !== step)], JSON.stringify(wrong));
  for (const wrong of [null, { reached: 'x' }, { reached: [one] }, { reached: [...rest, one, one] }, { reached: [...rest, [EA, 1, 2, 4]] }, { reached: [...rest, one.slice(1)] }, { reached: [...rest, [one[0], '66', 40, 4]] }, { reached: [...rest, null] }]) {
    const { now, counts } = open(damaged(wrong));
    assert.deepEqual([counts, now.steps.filter(({ reached }) => reached).length], [1, CARDS_OF_TWELVE.length - 1], JSON.stringify(wrong));
  }
  assert.ok(page.questions[0] > all[0] && page.questions[1] > all[1]);
});

test('whoever is told of it may close it, or go on, at once', async t => {
  const closes = openAt(t, TWELVE, { onChange(reviewed, { reviewer }) { if (reviewed) reviewer.close(); } });
  assert.deepEqual([closes.told.length, closes.now, closes.questions, closes.clock.timers], [2, null, [0, 0], 0]);
  const later = openAt(t, TWELVE, { onChange(reviewed, { reviewer }) { if (reviewed?.steps[1].like) reviewer.close(); } });
  await answerAll(later, TWELVE);
  assert.deepEqual([later.now, later.clock.timers, later.network.left.length, later.reckoner.left.length], [null, 0, 0, 0]);
  const goes = openAt(t, TWELVE, { onChange(reviewed, { reviewer }) { if (reviewed?.on === 3) reviewer.go(1); } });
  await answerAll(goes, TWELVE);
  assert.deepEqual([goes.now.on, goes.now.steps.every(({ asking, counting }) => !asking && !counting)], [4, true]);
  goes.reviewer.close();
});

test('everything that was taken from the engine is given back, also what a late answer was made of', async t => {
  MadeUpDeal.alive = 0;
  const { rules } = { rules: { kontra: true } }, over = MadeUpDeal.fresh(rules, 0, 4, 2), others = MadeUpDeal.fresh(rules, 3, 9, 1);
  const keptOf = (deal, number) => { while (deal.turn() >= 0) deal.play(deal.plain()); const { cards, moves } = deal.record(); deal.free(); return { deal: number, seat: number === 1 ? 0 : 3, cards, moves, paid: 0, tipped: false, found: null }; };
  const [one, two] = [keptOf(over, 1), keptOf(others, 2)], page = lookBack(t, { Engine: reviewOf(MadeUpDeal), network: new MadeUpNetwork('ready', { isDeaf: true }) }), { reviewer, network, reckoner, deals } = page;
  for (const kept of [one, two]) deals.add(kept);
  assert.deepEqual([reviewer.has(one), MadeUpDeal.alive], [true, 0]);
  reviewer.open(one);
  assert.ok(MadeUpDeal.alive > 0);
  await agree(page);
  reviewer.open(two);
  reviewer.show(1);
  const late = network.left.slice();
  reviewer.go(1);
  reviewer.close();
  for (const question of late) question.say({ [question.open[0]]: 1 });
  await settled();
  // One that has asked for a word goes on to ask for its game, and nobody hears of it.
  while (network.left.length) { network.left[0].say({ [network.left[0].open[0]]: 1 }); await settled(); }
  assert.deepEqual([MadeUpDeal.alive, reckoner.left.length, page.now], [0, 0, null]);
});

test('no module but the review and the reckoner\'s worker names the engine\'s review, and beside them only the page itself takes the engine, for the deal on the table', () => {
  const src = new URL('../src/', import.meta.url), modules = readdirSync(src, { recursive: true }).map(name => name.replaceAll('\\', '/')).filter(name => /\.(js|ts|svelte)$/.test(name) && !name.startsWith('wasm/'));
  const saying = what => modules.filter(name => name !== 'lib/reckoner.worker.js' && what.test(readFileSync(new URL(name, src), 'utf8'))).toSorted();
  assert.deepEqual(saying(/\bReview\b/), ['lib/review.js', 'lib/types.ts']);
  assert.deepEqual(saying(/wasm\/schafkopf/), ['App.svelte', 'lib/review.js']);
});

test('while somebody plays on from it at the side table the deal stays open at its step, and nothing is asked, counted or kept; then it goes on', async t => {
  const page = openAt(t, TWELVE), { reviewer, deals, network, reckoner } = page, kept = () => JSON.stringify(deals.all());
  await sayAsIn(TWELVE, page);
  await count(page);
  reviewer.show(4);
  const { now, questions } = page, before = kept();
  assert.ok(network.left.length > 0 && reckoner.left.length > 0);
  reviewer.rest(true);
  await settled();
  assert.deepEqual([network.left.length, reckoner.left.length], [0, 0], 'the table has both for itself');
  network.stand('loading');
  network.stand('ready');
  reviewer.look();
  page.clock.pass(60_000);
  await settled();
  assert.deepEqual([page.now, page.questions, kept()], [now, questions, before]);
  reviewer.rest(false);
  assert.equal(page.now.on, 4);
  await answerAll(page, TWELVE);
  assertAlike({ ...page.now, on: TWELVE.on }, TWELVE, 'nothing is lost');
  // Back at once, before the questions that were called off have come to their end.
  const other = openAt(t, LOST);
  other.reviewer.rest(true);
  other.reviewer.rest(false);
  await settled();
  await answerAll(other, LOST);
  assert.ok(other.now.steps.every(({ asking, counting }) => !asking && !counting));
});
