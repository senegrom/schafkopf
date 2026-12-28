import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { ERRS, LONG, LOST, SAVED, THIN, THROWN, TOUT, TWELVE } from '../gallery/reviews.js';
import { advise } from '../src/lib/advise.js';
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

const [WEITER, SPIELE, KONTRA] = [32, 33, 57], RUF_GRAS = 35, RUF_SCHELLEN = 36, WENZ = 37, HERZ_SOLO = 45;
// The deals of the gallery. In the twelfth your decisions are "Weiter", which goes without saying, Kontra, and a card in each of the first seven tricks.
const REACHED = TWELVE.steps.map(({ reached }) => reached), CARDS_OF_TWELVE = [2, 3, 4, 5, 6, 7, 8];
/** The customs that the KI breaks to its harm are others with every measurement (measured.js). These are the ones that the gallery has in mind. */
const TO_ITS_HARM = ['calls', 'leaves the trick'];
const SMALL = '258473ab7f41', LARGE = '904600c3960f';

/** A page that looks back at deals that are over. `now` is what it was told last, `asked` are the steps that the KI was asked about, and `counted` those that the
 * reckoner was given. */
function lookBack(t, { deals = new Deals(browser().window()), network = new MadeUpNetwork(), worse = [], Engine = Review, onChange = () => {} } = {}) {
  const clock = clockFor(t), ats = [], page = {
    clock, deals, network, worse, net: SMALL, reckoner: new MadeUpReckoner(), told: [], reviewer: null,
    get now() { return page.told.at(-1) ?? null; },
    get asked() { return ats.map(at => page.now.steps.findIndex(step => step.at === at)); },
    get counted() { return page.reckoner.asked.map(({ step }) => step); },
    /** The questions so far, to either of them. */
    get questions() { return [network.asked.length, page.reckoner.asked.length]; },
    /** Another network, or the same once more is known of it. */
    stand(...how) { network.stand(...how); },
  };
  page.reviewer = new Reviewer({
    // Asked for the game that it would be, the KI is not given the deal itself.
    advise(seen, how) { if (seen.record) ats.push(seen.record().moves.length); return advise(asked => network.ratings(asked, how), seen); },
    status: () => network.status, net: () => page.net, worse: () => page.worse, reckoner: page.reckoner, deals, onChange(reviewed) { page.told.push(reviewed); onChange(reviewed, page); },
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
/** Which game it would name with the hand that the engine finds too thin for a Rufspiel. */
const TOO_THIN = { [RUF_GRAS]: .811, [RUF_SCHELLEN]: .189 };
/** The KI says of the step that it is asked about what it does in the gallery. `erred` is what the gallery does not tell. Before a game is named it is asked once
 * more whether it would have played. */
async function sayAsIn(wanted, page, erred = {}) {
  const nth = page.asked.at(-1), { kind, advice, game } = wanted.steps[nth], isWord = page.network.left[0].open.includes(SPIELE);
  if (kind === 'name' && isWord) return say(page, partsOf(wanted.steps[nth - 1].advice));
  await say(page, kind === 'say' && !isWord ? (game ? partsOf(game) : TOO_THIN) : erred[nth] ?? partsOf(advice));
}
async function answerAll(page, wanted, erred) {
  while (page.network.left.length || page.reckoner.left.length) {
    if (page.reckoner.left.length) await count(page, wanted.steps[page.counted.at(-1)].reached);
    if (page.network.left.length) await sayAsIn(wanted, page, erred);
  }
}
/** The KI would have done all that you did, but for these steps; and it would play a Wenz. */
async function agree(page, others = {}) {
  while (page.network.left.length) {
    const { open } = page.network.left[0], nth = page.asked.at(-1), { move } = page.now.steps[nth];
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

/** What the KI said there where it errs too often. That goes for the Sau, too, that it would call as you are asked whether you play. */
const ERRED = { ERRS: { 1: { [RUF_GRAS]: .888, [RUF_SCHELLEN]: .112 }, 4: { [card('EU')]: .996, [card('G10')]: .003, [card('SU')]: .001 } } };
const inFull = ({ steps, ...review }) => ({ ...review, steps: steps.map((step, nth) => ({ ...step, hidesSau: review.kept === ERRS.kept && nth === 0 })) });

test('the review shows of every deal in the gallery what stands there, and all of it at once when it is opened again', async t => {
  for (const [name, gallery] of Object.entries({ ERRS, LONG, LOST, SAVED, THIN, THROWN, TOUT, TWELVE })) {
    const page = lookBack(t, { worse: TO_ITS_HARM }), { deals, reviewer, network } = page, wanted = inFull(gallery), { kept } = wanted;
    deals.add(kept);
    reviewer.open(kept);
    assert.deepEqual(page.now.steps.map(({ asking, counting, like, advice, reached }) => [asking, counting, like, advice, reached]), wanted.steps.map(({ kind }) => [true, kind === 'card', null, null, null]), 'nothing is said before it was found');
    await answerAll(page, wanted, ERRED[name]);
    assertAlike(page.now, wanted, name);
    assert.ok(network.asked.every(({ rank }) => rank === 2), 'whoever plays and whoever wants a tip goes first');
    const { questions, told } = page;
    reviewer.close();
    assert.equal(page.now, null);
    told.length = 0;
    // As the table hands it over, with nothing found.
    reviewer.open(kept);
    assert.deepEqual([told.length, page.questions, page.clock.timers], [1, questions, 0], 'nothing is asked or counted twice');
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
  assert.deepEqual([page.now.on, page.counted], [0, [8]], 'of a word nothing is counted');
  reviewer.show(5);
  assert.deepEqual([page.counted, page.reckoner.left[0].signal.aborted], [[8], false]);
  for (let answers = 0; answers < 4; answers += 1) await count(page);
  assert.deepEqual([page.counted, page.now.steps.map(({ counting }) => counting)], [[8, 5, 7, 6, 4], [false, false, true, true, true, false, false, false, false]]);
  for (let answers = 0; answers < 3; answers += 1) await count(page);
  assert.deepEqual([page.counted, page.reckoner.left.length, page.now.steps.map(({ reached }) => reached)], [[8, 5, 7, 6, 4, 3, 2], 0, REACHED]);
  reviewer.close();
});

test('nobody who looks at another step waits until the first trick is counted, which takes by far the longest', async t => {
  const page = openAt(t, TWELVE, { network: new MadeUpNetwork('failed') }), { reviewer } = page;
  reviewer.show(2);
  await count(page);
  const [first] = page.reckoner.left, { length } = page.told;
  reviewer.show(1);
  assert.deepEqual([page.counted, first.signal.aborted], [[8, 2], false], 'of a word nothing has to be counted');
  reviewer.show(3);
  await settled();
  assert.deepEqual([first.signal.aborted, page.counted, page.now.steps[2].counting, page.told.length], [true, [8, 2, 3], true, length + 2], 'and nothing is told of it');
  for (let answers = 0; answers < 5; answers += 1) await count(page);
  assert.deepEqual(page.counted, [8, 2, 3, 7, 6, 5, 4, 2], 'its turn comes again');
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

test('if that takes more than a second it begins at the first step of all, and from then on it stands still', async t => {
  const page = openAt(t, TWELVE), { clock, reviewer } = page;
  clock.pass(999);
  assert.deepEqual([page.now.on, page.told.length], [null, 1]);
  clock.pass(1);
  assert.deepEqual([page.now.on, page.told.length, clock.timers], [0, 2, 0]);
  await answerAll(page, TWELVE);
  assert.deepEqual([page.now.on, marks(page).slice(0, 4)], [0, ['same', 'same', 'same', 'far']], 'and a "Weiter" that goes without saying stays while the deal is open, once it stood there');
  reviewer.go(1);
  assert.deepEqual([page.now.on, page.now.steps[0].counts, page.now.earlier], [1, true, true]);
  reviewer.close();
  reviewer.open(TWELVE.kept);
  assert.deepEqual([page.now.on, page.now.steps[0].counts], [3, false]);
  // Whoever does not wait goes on from where it would begin by then.
  const quick = openAt(t, TWELVE);
  await sayAsIn(TWELVE, quick);
  await sayAsIn(TWELVE, quick);
  quick.reviewer.go(1);
  assert.deepEqual([quick.now.on, quick.now.steps[0].counts, quick.clock.timers], [1, false, 0]);
  const shown = openAt(t, TWELVE);
  shown.reviewer.show(4);
  assert.deepEqual([shown.now.on, shown.clock.timers], [4, 0]);
  await answerAll(shown, TWELVE);
  assert.equal(shown.now.on, 4);
});

test('a single decision is on show at once, and stands in the strip whatever the KI says of it', async t => {
  for (const [wanted, says] of [[THROWN, { [WEITER]: 1 }], [THIN, { [WEITER]: 1 }], [THROWN, { [SPIELE]: 1 }]]) {
    const page = openAt(t, wanted);
    assert.deepEqual([page.now.on, page.now.steps.length, page.now.steps[0].asking, page.now.bill, page.clock.timers], [0, 1, true, null, 0]);
    await agree(page, { 0: says });
    assert.deepEqual([page.now.steps[0].counts, page.now.steps[0].asking, page.now.earlier, page.now.later], [true, false, false, false]);
    page.reviewer.close();
  }
});

// ---- With the KI and without.

test('without the KI everything else is there at once; while it is on its way that is awaited a second and no longer, and once it is there it is asked', async t => {
  for (const state of ['off', 'failed']) {
    const page = openAt(t, TWELVE, { network: new MadeUpNetwork(state) });
    assert.deepEqual([page.now.on, page.now.steps.map(({ asking, like, counts }) => [asking, like, counts]), page.clock.timers], [0, TWELVE.steps.map(() => [false, null, true]), 0], state);
    while (page.reckoner.left.length) await count(page);
    assert.deepEqual([page.now.steps.map(({ reached }) => reached), page.network.asked.length], [REACHED, 0]);
    page.stand('loading', 0);
    assert.ok(page.now.steps.every(({ asking }) => asking), 'its answers are still to come');
    const { length } = page.told;
    for (const part of [.2, .4, .99]) page.stand('loading', part);
    assert.equal(page.told.length, length, 'how much of it has come is not told here');
    page.stand('ready');
    await answerAll(page, TWELVE);
    assert.deepEqual([page.now.on, marks(page)], [0, ['same', 'same', 'same', 'far', 'other', 'far', 'same', 'same', 'same']]);
    page.reviewer.close();
  }
  const loading = openAt(t, TWELVE, { network: new MadeUpNetwork('loading') });
  assert.deepEqual([loading.now.on, loading.now.steps.every(({ asking }) => asking)], [null, true]);
  loading.clock.pass(1000);
  assert.deepEqual([loading.now.on, loading.network.asked.length], [0, 0]);
  loading.stand('failed');
  assert.deepEqual([loading.now.on, loading.now.steps.some(({ asking }) => asking)], [0, false]);
  loading.reviewer.close();
  // It fails within that second: then it is known where to begin.
  const short = openAt(t, TWELVE);
  short.stand('failed');
  assert.deepEqual([short.now.on, short.clock.timers], [0, 0]);
  short.reviewer.close();
});

test('where it has no answer to a step it goes on with the next, and is asked again as that step is looked at or the network has changed, but in no circle', async t => {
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

test('what another network has said is asked anew, and what was counted stands; as long as the other one has said nothing, the answers of the first are not lost', async t => {
  const page = openAt(t, TWELVE), { reviewer, deals } = page, said = () => page.now.steps.map(({ like }) => like), is = (wanted, what) => assert.deepEqual(said(), wanted, what);
  await answerAll(page, TWELVE);
  const first = said(), none = first.map(() => null), questions = page.questions;
  reviewer.close();
  page.net = LARGE;
  reviewer.open(TWELVE.kept);
  is(none);
  assert.deepEqual([page.now.steps.map(({ reached }) => reached), page.reckoner.asked.length], [REACHED, questions[1]]);
  assert.deepEqual([page.asked.at(-1), page.now.steps[0].hand.game.kind], [0, 'ruf'], 'nor is the game that the first one would name of any use');
  reviewer.close();
  page.net = SMALL;
  reviewer.open(TWELVE.kept);
  is(first, 'it is there again');
  // The opponents change while the deal is open.
  page.net = LARGE;
  page.stand('loading', 0);
  is(none);
  page.stand('ready');
  assert.deepEqual([page.asked.at(-1), page.now.on], [3, 3], 'the step on show goes first');
  await say(page, { [card('G10')]: 1 });
  is(first.map((_, nth) => (nth === 3 ? 'same' : null)));
  page.net = SMALL;
  page.stand('loading', 0);
  page.stand('ready');
  is(none, 'the word of the other one counts now');
  reviewer.close();
  assert.deepEqual(deals.all()[0].found.steps.map(({ like }) => like), first.map((_, nth) => (nth === 3 ? 'same' : null)));
  // Of the same network more is known by now than there was then.
  page.net = LARGE;
  page.worse = null;
  reviewer.open(TWELVE.kept);
  is(none);
  reviewer.close();
});

test('with the client of the page: whoever plays and whoever wants a tip goes first, another network is waited for, and nothing of a deal that is closed reaches the worker', async t => {
  globalThis.document ??= { baseURI: 'https://test.invalid/schafkopf/' };
  const made = [], network = new NetworkClient(() => page.reviewer.look(), () => { made.push(new MadeUpWorker({ ms: 100 })); return made.at(-1); }), page = lookBack(t, { network }), { reviewer, clock } = page;
  const pass = async ms => { for (let left = ms; left > 0; left -= 50) { clock.pass(50); await settled(); } }, played = { planes: new Uint8Array(1), mask: Uint8Array.of(1, 1, 1) };
  /** How many moves were open in each question that the last worker has had. */
  const heard = () => made.at(-1).questions.map(({ mask }) => mask.reduce((sum, can) => sum + can));
  const open = TWELVE.steps.map(step => step.open.length);
  reviewer.open(TWELVE.kept);
  assert.deepEqual([page.now.on, page.now.steps[0].asking, made.length], [0, false, 0], 'nobody has wanted the KI yet');
  network.start('network');
  await settled();
  assert.deepEqual([page.now.steps[0].asking, heard()], [true, [open[0]]]);
  for (const rank of [1, 0]) network.ratings(played, { rank, signal: new AbortController().signal });
  await pass(100);
  assert.deepEqual(heard(), [open[0], 3], 'the table');
  await pass(200);
  assert.deepEqual([heard().slice(0, 3), heard().length], [[open[0], 3, 3], 4], 'the tip, and then which game it would have been');
  await pass(200);
  assert.deepEqual([heard().slice(4), page.now.steps.filter(({ like }) => like).length], [[open[1], open[2]], 2]);
  // In the middle of a question the opponents become others.
  page.net = LARGE;
  network.start('large');
  await settled();
  assert.deepEqual([made.length, page.now.steps.filter(({ like }) => like).length, heard()], [2, 0, [open[0]]], 'all is asked anew');
  await pass(2000);
  assert.deepEqual([heard().length, page.now.steps.every(({ like, asking }) => like && !asking)], [open.length + 1, true]);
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
    assert.deepEqual([page.now.steps[0].asking, page.asked.at(-1), page.counted.at(-1)], [false, 3, 7]);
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
  page.reviewer.go(-1);
  assert.deepEqual([page.now.kept.deal, page.now.later], [THROWN.kept.deal, false]);
  page.reviewer.close();
});

test('what the reckoner gives up as too long is not counted again, and what it could not do is, the next time', async t => {
  const page = openAt(t, TWELVE, { network: new MadeUpNetwork('failed') }), { reviewer, reckoner } = page;
  await count(page, null);
  assert.deepEqual([page.now.steps[8].counting, page.now.steps[8].reached], [false, null]);
  reckoner.left[0].fail('the worker is gone');
  await settled();
  assert.deepEqual([page.now.steps[7].counting, page.now.steps[7].reached, page.counted], [false, null, [8, 7, 6]], 'and the others go on');
  while (reckoner.left.length) await count(page);
  const { length } = reckoner.asked;
  reviewer.close();
  reviewer.open(TWELVE.kept);
  assert.deepEqual([page.counted.slice(length), page.now.steps.map(({ counting }) => counting)], [[7], [false, false, false, false, false, false, false, true, false]]);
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
  // An engine from before there was any review.
  assert.equal(new Reviewer({}, undefined).has(SIE), false);
  assert.equal(lookBack(t, { Engine: class {} }).reviewer.has(kept), false);
});

test('‹ and › go through the steps of the strip, and beyond them into the deals before and after, but for those that have none', async t => {
  const page = lookBack(t, { network: new MadeUpNetwork('failed') }), { reviewer, deals } = page, where = () => [page.now.kept.deal, page.now.on, page.now.earlier, page.now.later];
  for (const one of [THROWN.kept, SIE, TWELVE.kept, { ...ERRS.kept, moves: [1, 2, 3] }, LOST.kept]) deals.add(one);
  reviewer.open(TWELVE.kept);
  assert.deepEqual(where(), [12, 0, true, true]);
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
  assert.deepEqual(where(), [16, 0, true, true], 'nobody has waited to see where it begins');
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

test('another move is far off if the KI gave it less than 5 in 100 and its own at least 60, unless the engine decided', async t => {
  const [own, its, rest] = [card('G10'), card('H8'), card('S9')];
  for (const [parts, wanted] of [[[.0499, .6001], 'far'], [[.0501, .6001], 'other'], [[.0499, .5999], 'other'], [[.0001, .9], 'far'], [[.4, .5999], 'other'], [[.6, .39], 'same']]) {
    const page = openAt(t, TWELVE), [part, clear] = parts;
    page.reviewer.show(3);
    await say(page, { [WEITER]: 1 });
    await say(page, { [own]: part, [its]: clear, [rest]: Math.max(0, 1 - part - clear) });
    assert.deepEqual([page.asked.at(-1), page.now.steps[3].like], [1, wanted], `${parts}`);
    page.reviewer.close();
  }
  // In the sixth trick the engine counts: of the Herz-König it knows that the Eichel-Unter is better, and you have played the Gras-Zehn.
  const page = openAt(t, ERRS);
  await agree(page, { 6: { [card('HK')]: .99, [card('G10')]: .005, [card('EU')]: .005 } });
  const { like, advice } = page.now.steps[6];
  assert.deepEqual([like, advice.move, advice.by, advice.alone], ['other', card('EU'), 'counted', card('HK')]);
  page.reviewer.close();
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
  await agree(page, { 2: { [KONTRA]: 1 }, 4: { [WEITER]: .5, [KONTRA]: .5 } });
  assert.deepEqual(marks(page).slice(0, 5), ['same', 'same', 'far', '-same', 'same'], 'said against the KI, for a Tout, and with half a heart');
  page.reviewer.close();
});

test('where nothing but such words was to be decided they all stand there', async t => {
  /** A deal as if there had been but these two of its decisions, the "Nein" to a Tout and to a Re. */
  const Words = { of(...deal) {
    const review = Review.of(...deal), ask = what => step => review[what](step + 3);
    return { steps: () => review.steps().slice(3, 5), at: ask('at'), hands: ask('hands'), points: ask('points'), after: ask('after'), free: () => review.free() };
  } };
  const page = openAt(t, LONG, { Engine: Words });
  await agree(page);
  assert.deepEqual([marks(page), page.now.on], [['same', 'same'], 0]);
  page.reviewer.close();
});

test('where the KI errs too often nothing of what it says is told, also where you did the same, and not from the fifth trick on', async t => {
  const page = openAt(t, ERRS, { worse: TO_ITS_HARM });
  await agree(page, { 1: { [RUF_GRAS]: 1 } });
  const { like, advice, game, hidesSau, counts, asking, hand } = page.now.steps[1];
  assert.deepEqual([like, advice, game, hidesSau, counts, asking, hand.game], ['weak', null, null, false, true, false, ERRS.over.game]);
  assert.equal(page.network.asked.length, 10, 'and it is asked no second time');
  page.reviewer.close();
  assert.deepEqual(Object.values(page.deals.all()[0].found.steps[1]), ['weak', null, null, [], [], false, null], 'nor is it kept');
  // With every custom held against it: in the auction it would play with a Sau that is not to be called.
  const other = openAt(t, THROWN, { worse: null });
  await say(other, { [SPIELE]: 1 });
  await say(other, { [RUF_SCHELLEN]: 1 });
  assert.deepEqual([other.now.steps[0].like, other.now.steps[0].hidesSau, other.now.steps[0].game.move], ['far', true, RUF_SCHELLEN]);
  other.reviewer.close();
  other.reviewer.open(THROWN.kept);
  assert.equal(other.now.steps[0].hidesSau, true);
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
  const [{ found }] = deals.all(), entry = found.steps[step], all = page.questions;
  const damaged = more => ({ ...found, steps: found.steps.map((one, nth) => (nth === step ? more && { ...entry, ...more } : one)) });
  const open = wrong => { deals.found(kept, wrong); reviewer.open(kept); const { now } = page, asks = page.network.left.length, counts = page.reckoner.left.length; reviewer.close(); return { now, asks, counts }; };
  assert.deepEqual([open(found).asks, open(found).counts], [0, 0]);
  for (const wrong of ['x', 7, [], {}, { net: found.net }, { ...found, steps: 'none' }, { ...found, steps: [] }, { ...found, steps: found.steps.slice(1) }]) {
    const { now, asks, counts } = open(wrong);
    assert.deepEqual([asks, counts, now.steps.some(({ like, reached }) => like || reached)], [1, 1, false], JSON.stringify(wrong)?.slice(0, 40));
  }
  const EA = card('EA'), [first, ...others] = entry.shares, [one, ...rest] = entry.reached;
  const says = [null, { like: null }, { like: 'worse' }, { move: null }, { move: EA }, { by: 'somebody' }, { shares: null }, { shares: [] }, { shares: [7] }, { shares: [[EA, 1], ...others] }, { shares: [[first[0], 1001], ...others] }, { shares: [[first[0], -1]] }, { shares: [[first[0], 'x']] }];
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
