/** A deal that is over, looked back at in the built game, in Chrome or, with ENGINE=webkit, in Safari's engine: step by step in every phone, with what the same parts say
 * of it here in Node, also of what each card has cost, where that comes from and when one's own would have been the better one, for which nothing moves; from the table on which a deal was thrown in; closed by the phone's own way back, and loaded again in the middle; on a page
 * that was opened by the address of the real table; with what its marks mean over it; with the large network on offer, refused, on its way, called off and closed over; and once
 * more from what is kept, without any network. The pictures are written to test-results/review. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LOST, SAVED, THROWN, TWELVE } from '../gallery/reviews.js';
import { FILES } from '../network/files.js';
import { pastOf } from '../src/lib/past.js';
import { RULES } from '../src/lib/settings.js';
import { CANCEL, HELP, kiLoads, loadKi, REVIEW, REVIEW_MARKS, TRY_AGAIN, WITHOUT_KI } from '../src/lib/words.de.js';
import { lookedBack } from '../tests/fixtures/looked-back.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { sentencesOf } from '../tests/fixtures/sentences.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { LEFT, middle, record, RIGHT } from './game-page.mjs';
import { look } from './look.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}review/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
/** How often the server was asked for each file; and what it does with the large network: holds it until `goOn`, or refuses it. */
const count = new Map();
let held = null, lost = false;
const site = await serveSite({ async intercept(name) {
  count.set(name, (count.get(name) ?? 0) + 1);
  if (name !== FILES.large.url) return undefined;
  await held?.promise;
  return lost ? { status: 503 } : undefined;
} });
const hold = () => { held = {}; held.promise = new Promise(goOn => { held.goOn = () => { held = null; goOn(); }; }); };
const asked = () => [FILES.large, FILES.runtime].map(({ url }) => count.get(url) ?? 0);
const browser = await launchBrowser(), { answer } = await networkInNode('large');

// ---- What the page has to say, as the same parts say it here.
const READY = { state: 'ready', part: 1 }, OFFER = { state: 'off', part: 0, size: FILES.large.bytes };
/** All that a review draws of one of its steps in words: where the strip stands, and every sentence. */
const drawn = (review, on, ki) => { const past = pastOf({ ...review, on }, null, ki); return [past.spoken, ...sentencesOf(past).filter(Boolean)]; };
/** Of this deal each step of the strip, that at which the review begins once all of it is known, and the line on top with what your cards have cost; `without` the KI all of its steps; `asks` what it says of each other card that one can ask about, where there are most of them that cost something;
 * the steps at which your card would have been the better one in some case, with how that is heard by itself; and its number with the mark of each step, what the cards cost there, and where that comes from, as they are kept. */
async function wantedOf({ kept }) {
  const review = await lookedBack(kept, answer), { steps } = review, { columns, count: same } = pastOf(review, null, READY);
  const bare = { ...review, steps: steps.map(step => ({ ...step, counts: true, like: null, advice: null, game: null, reason: null, costs: null, often: null, only: null })) };
  const dear = ({ costs }) => Object.values(costs ?? {}).filter(Boolean).length, [at] = [...steps.keys()].toSorted((one, other) => dear(steps[other]) - dear(steps[one])), ofCard = asked => sentencesOf(pastOf({ ...review, on: at }, asked, READY));
  const cases = columns.flatMap(({ step }, nth) => pastOf({ ...review, on: step }, null, READY).says.flatMap(({ more }) => (more ? [{ nth, ...more }] : [])));
  return { same, cases, begins: columns.findIndex(({ step }) => step === review.on), steps: columns.map(({ step }) => drawn(review, step, READY)),
    asks: { nth: columns.findIndex(({ step }) => step === at), cards: pastOf({ ...review, on: at }, null, READY).hand.map(({ card, open }) => open && ofCard(card)) },
    without: steps.map((_, on) => drawn(bare, on, OFFER)), marks: [kept.deal, steps.map(({ like, costs, often, only }) => [like, Object.entries(costs ?? {}).map(([card, points]) => [Number(card), points]), often && Object.entries(often).map(([card, both]) => [Number(card), ...both]), only ? [only.place, only.card, only.suit] : like === 'far' && costs ? [] : null])] };
}
const [twelve, thrown, saved, lost_] = await Promise.all([TWELVE, THROWN, SAVED, LOST].map(wantedOf));

// ---- The page.
const PHONE = [390, 664], SIZES = [[320, 568], [360, 560], [375, 553], [375, 629], PHONE, [393, 659], [568, 268]], LOOKED_AT = ['320x568', '390x664', '568x268'];
const deviceOf = ([width, height]) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
/** The evening with this deal, played to the end or as far as `moves` go. */
const eveningOf = ({ kept: { deal, seat, cards, moves } }, played = moves) => ({ format: 1, rules: RULES, deal, seat, totals: [0, 0, 0, 0], cards, moves: played });
/** Runs in the page ahead of the game: the evening, the settings and the deals that are kept where the game looks for them, once. */
function prepare({ evening, settings, deals }) {
  if (sessionStorage.getItem('begun')) return;
  sessionStorage.setItem('begun', 'yes');
  for (const [key, value] of Object.entries({ table: evening, settings, deals })) localStorage.setItem(`schafkopf.${key}.v1`, JSON.stringify(value));
}
/** Runs there too: what the reckoner's worker is asked of this kind waits in `held` until the test lets it go. */
function holdBack(what) {
  const { postMessage } = Worker.prototype;
  Object.assign(window, { held: [], isFree: false, letGo: () => { for (const post of window.held.splice(0)) post(); } });
  Worker.prototype.postMessage = function post(data, ...rest) {
    if (data.what === what && !window.isFree) window.held.push(() => postMessage.call(this, data, ...rest));
    else postMessage.call(this, data, ...rest);
  };
}
async function open(evening, { settings = {}, deals = [], size = PHONE, context = null, hash = '', holds = null } = {}) {
  const device = deviceOf(size), page = await (context ?? await openContext(browser, { ...device, ...(WEBKIT && { reducedMotion: 'reduce' }) })).newPage();
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  // What the server refuses here the browser calls an error as well.
  page.on('console', message => { if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) page.wrong.push(message.text()); });
  if (WEBKIT) await page.setViewportSize({ width: size[0], height: size[1] });
  else {
    await page.setViewport(device);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  }
  await beforeLoad(page, prepare, { evening, settings: { pace: 'flott', twice: true, opponent: 'einfach', tips: 'aus', offered: 3, offeredIn: null, ...settings }, deals });
  if (holds) await beforeLoad(page, holdBack, holds);
  await page.goto(site.url + hash, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main', { timeout: 60000 });
  return page;
}
const BILL = 'dialog[open] .price', ON_BILL = 'dialog[open] .buttons button:nth-child(2)', REVIEWED = 'dialog[open] .past', BACK = '.back button', LOADS = '.offer button', MARKS = '.marks button', FORTH = '.step:last-child button';
const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
const press = async (page, selector) => { await ownPress(); await tap(page, selector); };
const words = (page, selector) => page.$$eval(selector, all => all.map(one => one.textContent.trim()).join(' | '));
/** The review is drawn over everything, or gone again. */
const isOpen = page => page.waitForSelector(REVIEWED, { timeout: 10000 });
const isBill = page => until(page, ([past, bill]) => !document.querySelector(past) && document.querySelector(bill), [REVIEWED, BILL], 20000);
/** From the bill, until the next press is one of its own again: what comes there takes none that is as close upon the one that opened it. */
async function lookBack(page) {
  await isBill(page);
  assert.equal(await words(page, ON_BILL), REVIEW);
  await press(page, ON_BILL);
  await isOpen(page);
  await ownPress();
}
const shown = page => page.evaluate(() => [document.querySelector('.strip')?.getAttribute('aria-valuetext'), ...[...document.querySelectorAll('dialog[open] .says')].map(one => one.innerText.trim())]);
/** What loads something or lies over the review takes a press only once whoever taps slowly has seen that it is another button. */
const pressLate = async (page, selector) => { await ownPress(true); await tap(page, selector); };
const offers = (page, words, ms = 10000) => until(page, words => document.querySelector('.offer button')?.textContent.trim() === words, words, ms);
/** Until the page says this, word for word. */
async function says(page, wanted, what, ms = 60000) {
  for (const end = Date.now() + ms; Date.now() < end && JSON.stringify(await shown(page)) !== JSON.stringify(wanted); await wait(50));
  assert.deepEqual(await shown(page), wanted, what);
}
/** What is kept of the deals that are over, as their numbers and of each step its mark, what the cards cost there and where that comes from. */
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.deals.v1')).map(({ deal, found }) => [deal, found?.steps.map(({ like, costs, often, only }) => [like, costs, often, only]) ?? null]));
/** Until the KI has said something of every step of the deal with this number, and that, what the cards cost beside its own, when yours would have been better and what they come to is kept. */
const isFound = (page, number) => until(page, number => JSON.parse(localStorage.getItem('schafkopf.deals.v1')).find(({ deal }) => deal === number)?.found?.steps.every(({ like, costs, only }) => like && costs && (only || like !== 'far' || !costs.length)), number, 120000);
/** How it stands with the KI. */
const stands = (page, state) => page.waitForSelector(`main[data-ki="${state}"]`, { timeout: 60000 });
/** Until the page has no worker any more: what the review has needed is free again. */
async function areGone(page) {
  for (let turn = 0; page.workers().length && turn < 100; turn++) await wait(50);
  assert.equal(page.workers().length, 0);
}
/** Until the history is that of the page alone again. */
const isOwnHistory = page => until(page, () => history.state === null, null, 5000);

try {
  await check(`a deal that is over is looked back at from its bill, step by step, and every phone says what the engine and the KI say of it: ${SIZES.map(size => size.join(' x ')).join(', ')}`, async () => {
    const context = await openContext(browser, { ...deviceOf(PHONE), ...(WEBKIT && { reducedMotion: 'reduce' }) });
    for (const size of SIZES) {
      const page = await open(eveningOf(TWELVE), { settings: { tips: 'wunsch' }, size, context }), where = size.join('x');
      await lookBack(page);
      await isFound(page, TWELVE.kept.deal);
      await press(page, BACK);
      // From here on all of it is known, so it begins where the KI was clear for something else, and stands there at once.
      await lookBack(page);
      assert.deepEqual([await shown(page), await words(page, '.count')], [twelve.steps[twelve.begins], twelve.same], where);
      await press(page, '.column');
      for (const [nth, wanted] of twelve.steps.entries()) {
        await says(page, wanted, `${where}, step ${nth}`, 5000);
        await atRest(page);
        // In the machine's own font, which is wider than those of the phones that the gallery is looked at with.
        assert.deepEqual(await page.evaluate(look, false), [], `${where}, step ${nth}`);
        if (LOOKED_AT.includes(where)) await page.screenshot({ path: `${pictures}${where}-${nth}.png` });
        if (nth < twelve.steps.length - 1) await tap(page, FORTH);
      }
      assert.equal(await page.$eval(FORTH, button => button.getAttribute('aria-disabled')), 'true', 'no deal came after this one');
      assert.deepEqual([await kept(page), (await record(page)).moves, page.wrong], [[twelve.marks], TWELVE.kept.moves, []], where);
      await page.close();
    }
  });

  await check('what your cards have cost comes with the marks, and in all as soon as the last one is judged, as the same parts count it here; and another card that one taps on has its own number', async () => {
    assert.match(twelve.same, / · (nichts|[\d.]+\u00a0Punkte) verschenkt$/);
    const page = await open(eveningOf(TWELVE), { settings: { tips: 'wunsch' } }), line = async () => (await words(page, '.count')).replace(twelve.same, '');
    await lookBack(page);
    // Nothing stands there before that, and then all of it at once.
    await page.evaluate(() => { const line = document.querySelector('.count'); window.lines = [line.textContent]; new MutationObserver(() => window.lines.push(line.textContent)).observe(line, { characterData: true, childList: true, subtree: true }); });
    await isFound(page, TWELVE.kept.deal);
    assert.equal(await line(), '');
    const lines = new Set(await page.evaluate(() => window.lines)), [without] = twelve.same.split(/ · (?=[^·]*$)/);
    assert.deepEqual([...lines].filter(line => line !== without && line !== twelve.same), []);
    const { nth, cards } = twelve.asks;
    await tap(page, `.column:nth-child(${nth + 1})`);
    await until(page, nth => document.querySelector('.strip').getAttribute('aria-valuenow') === String(nth), nth + 1, 5000);
    assert.ok(cards.filter(Boolean).some(says => /Im Schnitt \d+\u00a0Punkte mehr/.test(says.join(' '))), 'some of them cost something');
    for (const [at, says] of cards.entries()) if (says) {
      const card = `.yours button:nth-child(${at + 1})`;
      if (await page.$eval(card, card => card.ariaPressed) !== 'true') await press(page, card);
      await until(page, card => document.querySelector(card).ariaPressed === 'true', card, 5000);
      assert.deepEqual((await shown(page)).slice(1), says, `card ${at}`);
      await atRest(page);
      await page.screenshot({ path: `${pictures}asked-${at}.png` });
    }
    assert.deepEqual(page.wrong, []);
  });

  for (const size of [[320, 568], PHONE, [568, 268]]) await check(`when one's own card would have been the better one comes after everything else of the deal, by itself to whoever hears it, and nothing moves for it, at ${size.join(' x ')}`, async () => {
    const [{ nth, words: last, spoken }] = lost_.cases, wanted = lost_.steps[nth], before = wanted.map(said => said.replace(` ${last}`, '')), page = await open(eveningOf(LOST), { settings: { tips: 'wunsch' }, size, holds: 'onlyIf' });
    await lookBack(page);
    await press(page, `.column:nth-child(${nth + 1})`);
    await until(page, () => window.held.length === 1, null, 120000);
    await says(page, before, 'all else is there by then, and its own sentence too');
    await atRest(page);
    const places = () => page.evaluate(() => [...document.querySelectorAll('dialog[open] :is(.past > :not(.visually-hidden), .aside > *)')].map(one => { const { x, y, width, height } = one.getBoundingClientRect(); return [x, y, width, height].map(Math.round); })), stood = await places();
    await page.screenshot({ path: `${pictures}case-to-come-${size.join('x')}.png` });
    await page.evaluate(() => { const line = document.querySelector('dialog[open] [role="status"]'); window.heard = []; new MutationObserver(() => window.heard.push(line.textContent)).observe(line, { characterData: true, childList: true, subtree: true }); });
    // One of them may be about another step, which had its turn first. Each that is let go may bring the next.
    for (const end = Date.now() + 60000; Date.now() < end && JSON.stringify(await shown(page)) !== JSON.stringify(wanted); await wait(50)) await page.evaluate(() => window.letGo());
    assert.deepEqual([await shown(page), await places(), await page.evaluate(() => window.heard)], [wanted, stood, [spoken]]);
    assert.deepEqual(await page.evaluate(look, false), []);
    await page.screenshot({ path: `${pictures}case-${size.join('x')}.png` });
    await page.evaluate(() => { window.isFree = true; window.letGo(); });
    await isFound(page, LOST.kept.deal);
    assert.deepEqual([await places(), (await kept(page))[0], page.wrong], [stood, lost_.marks, []]);
  });

  await check('the phone\'s own way back closes the review and not the game, and so do its button and Escape; a page that is loaded again in the middle stands at the bill; and after that the way back leads out of the game as ever', async () => {
    const page = await open(eveningOf(TWELVE));
    await isBill(page);
    const before = await page.evaluate(() => history.length);
    await lookBack(page);
    assert.equal(await page.evaluate(() => history.length), before + 1);
    await page.goBack();
    await isBill(page);
    await isOwnHistory(page);
    for (const close of [() => press(page, BACK), () => page.keyboard.press('Escape'), () => page.reload({ waitUntil: 'domcontentloaded' })]) {
      await lookBack(page);
      await close();
      await isBill(page);
      await isOwnHistory(page);
      assert.equal(await page.evaluate(() => history.length), before + 1, 'no entry is left over from any of them');
    }
    assert.deepEqual([page.url(), page.wrong], [site.url, []]);
    await page.goBack();
    assert.notEqual(page.url(), site.url);
  });

  await check('whoever came by the address of the real table and plays here is not led there as he closes a review; and whoever goes there from a bill finds it again', async () => {
    const page = await open(eveningOf(TWELVE), { hash: '#tisch' }), isThere = () => page.$('main.real').then(Boolean), help = `dialog[open][aria-label="${HELP}"]`;
    await page.waitForSelector(help, { timeout: 20000 });
    await ownPress();
    await page.keyboard.press('Escape');
    await isBill(page);
    assert.equal(page.url(), site.url);
    // The marks first, which have a step of their own in the history, and then the review.
    await lookBack(page);
    await pressLate(page, MARKS);
    await page.waitForSelector('[data-mark]', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('[data-mark]') && document.querySelector('.past') && history.state?.fills === 1, null, 5000);
    assert.equal(await isThere(), false);
    await press(page, BACK);
    await isBill(page);
    await isOwnHistory(page);
    assert.equal(await isThere(), false);
    // By the address of the page, as somebody would who types it there.
    for (const leave of [() => page.goBack(), () => page.evaluate(() => { location.hash = ''; })]) {
      await page.evaluate(() => { location.hash = '#tisch'; });
      await page.waitForSelector('main.real', { timeout: 20000 });
      await leave();
      await page.waitForSelector('main:not(.real)', { timeout: 20000 });
      await isBill(page);
    }
    assert.deepEqual([await words(page, ON_BILL), page.wrong], [REVIEW, []]);
  });

  await check('what the marks of the review mean stands over it at a press on "?", and "Fertig", Escape and the phone\'s own way back lead from there to the same step', async () => {
    const page = await open(eveningOf(TWELVE)), names = () => page.$$eval('dialog[open] [data-mark]', all => all.map(one => one.dataset.mark));
    await lookBack(page);
    await press(page, '.column:last-child');
    await tap(page, MARKS);
    await wait(100);
    assert.deepEqual(await names(), [], 'as it may be meant for "Rückblick" still');
    // By then its cards are counted out, and nothing more comes to be said.
    await until(page, () => !document.querySelector('.says.waits'), null, 60000);
    const at = await shown(page);
    for (const close of [() => press(page, 'dialog[open]:has([data-mark]) .buttons button'), () => page.keyboard.press('Escape'), () => page.goBack()]) {
      await pressLate(page, MARKS);
      await page.waitForSelector('[data-mark]', { timeout: 5000 });
      assert.deepEqual(await names(), REVIEW_MARKS.map(({ mark }) => mark));
      await atRest(page);
      await page.screenshot({ path: `${pictures}marks.png` });
      await page.$eval('dialog[open]:has([data-mark]) .list', list => { list.scrollTop = list.scrollHeight; });
      await page.screenshot({ path: `${pictures}marks-end.png` });
      await close();
      await until(page, () => !document.querySelector('[data-mark]') && document.querySelector('.past'), null, 5000);
      await until(page, () => history.state?.fills === 1, null, 5000);
      assert.deepEqual(await shown(page), at);
    }
    await page.goBack();
    await isBill(page);
    await isOwnHistory(page);
    assert.deepEqual(page.wrong, []);
  });

  await check('a deal that was thrown in is looked back at from the table, where it stays for as long as that takes, and then the next one comes', async () => {
    const page = await open(eveningOf(THROWN, THROWN.kept.moves.slice(0, THROWN.kept.seat)), { settings: { tips: 'wunsch', pace: 'ruhig' } });
    await stands(page, 'ready');
    await until(page, () => document.querySelector('footer.wide .left button'), null, 20000);
    assert.deepEqual([(await words(page, 'footer')).includes(REVIEW), await page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.deals.v1')))], [false, []], 'nothing is kept of a deal that goes on, nor offered');
    await press(page, LEFT);
    await until(page, words => document.querySelector('footer .right button')?.textContent.trim() === words, REVIEW, 20000);
    await atRest(page);
    await page.screenshot({ path: `${pictures}thrown-in.png` });
    await press(page, RIGHT);
    await isOpen(page);
    await says(page, thrown.steps[0], 'its only step');
    await atRest(page);
    await page.screenshot({ path: `${pictures}thrown-in-review.png` });
    await wait(4000);
    assert.equal((await record(page)).deal, THROWN.kept.deal, 'the next deal waits');
    await page.goBack();
    await until(page, () => !document.querySelector('dialog[open]'), null, 5000);
    await until(page, deal => JSON.parse(localStorage.getItem('schafkopf.table.v1')).deal === deal, THROWN.kept.deal + 1, 20000);
    assert.deepEqual([await kept(page), page.wrong], [[thrown.marks], []]);
  });

  await check('where the large network is not on the device the review stands there without it, and loads it once somebody says so: refused it can be tried again, on its way one sees how far it is, and it is let go with the review', async () => {
    const page = await open(eveningOf(TWELVE)), once = asked();
    await lookBack(page);
    await page.waitForSelector(LOADS, { timeout: 10000 });
    assert.equal(await words(page, LOADS), loadKi(FILES.large.bytes));
    // As long as it says nothing the review begins at the first card.
    await press(page, '.column');
    for (const [nth, wanted] of twelve.without.entries()) {
      await says(page, wanted, `step ${nth} without the KI`);
      if (nth === twelve.without.length - 2) { await atRest(page); await page.screenshot({ path: `${pictures}offered.png` }); }
      if (nth < twelve.without.length - 1) await tap(page, FORTH);
    }
    assert.deepEqual([asked(), await words(page, LOADS)], [once, loadKi(FILES.large.bytes)], 'nothing is loaded before somebody says so');
    lost = true;
    try {
      await pressLate(page, LOADS);
      await offers(page, TRY_AGAIN, 60000);
      await says(page, [...twelve.without.at(-1).slice(0, 2), WITHOUT_KI, ...twelve.without.at(-1).slice(2)], 'refused');
      await atRest(page);
      await page.screenshot({ path: `${pictures}refused.png` });
    } finally { lost = false; }
    hold();
    try {
      await press(page, LOADS);
      await offers(page, CANCEL, 20000);
      assert.match(await words(page, 'dialog[open] .waits'), new RegExp(`^${kiLoads(0).replace('0', '\\d+')}$`));
      await atRest(page);
      await page.screenshot({ path: `${pictures}on-its-way.png` });
      // Whoever has thought better of it calls it off, and has it on offer again.
      await press(page, LOADS);
      await offers(page, loadKi(FILES.large.bytes));
      await stands(page, 'off');
      await says(page, twelve.without.at(-1), 'called off');
      await press(page, LOADS);
      await offers(page, CANCEL, 20000);
    } finally { held.goOn(); }
    await isFound(page, TWELVE.kept.deal);
    await stands(page, 'ready');
    assert.deepEqual([await kept(page), await words(page, '.count')], [[twelve.marks], twelve.same]);
    assert.equal((await page.$$('.column')).length, twelve.without.length, 'every step was on show, and so each stays in the strip');
    await press(page, BACK);
    await isBill(page);
    await stands(page, 'off');
    await areGone(page);
    assert.deepEqual(page.wrong, []);
  });

  await check('whoever closes the review while the large network is on its way finds it on the device the next time, and nothing is loaded twice', async () => {
    count.clear();
    const page = await open(eveningOf(TWELVE));
    await lookBack(page);
    await page.waitForSelector(LOADS, { timeout: 10000 });
    hold();
    try {
      await pressLate(page, LOADS);
      await offers(page, CANCEL, 20000);
      await press(page, BACK);
      await isBill(page);
      // Safari's engine may take a second to start a worker, and tells of it only then. By asking for the network the worker shows that it is there, whether the review was closed before or after.
      for (const end = Date.now() + 20000; !asked()[0] && Date.now() < end; await wait(50));
      assert.equal(asked()[0], 1, 'it is asked for, though the review is closed');
      await wait(500);
      assert.equal(page.workers().length, 1, 'it goes on');
    } finally { held.goOn(); }
    for (let turn = 0; page.workers().length && turn < 600; turn++) await wait(100);
    await areGone(page);
    assert.deepEqual([asked(), (await kept(page))[0][1]?.some(([like]) => like) ?? false], [[1, 1], false], 'it has come, and nobody has asked it anything');
    await lookBack(page);
    assert.equal(await page.$(LOADS), null);
    await isFound(page, TWELVE.kept.deal);
    assert.deepEqual([asked(), page.wrong], [[1, 1], []]);
  });

  await check('what was found is kept: after the page was loaded again it is there at once, of the deals before too, and for that no network is needed', async () => {
    const page = await open(eveningOf(TWELVE), { settings: { tips: 'wunsch' }, deals: [SAVED.kept] }), marks = [saved.marks, twelve.marks];
    const earlier = async () => { await press(page, '.column'); await tap(page, '.step.first button'); };
    await lookBack(page);
    await isFound(page, TWELVE.kept.deal);
    // Beyond the first step lies the last one of the deal before.
    await earlier();
    await isFound(page, SAVED.kept.deal);
    await says(page, saved.steps.at(-1), 'the deal before, at its last step');
    assert.deepEqual([await kept(page), await page.$eval('dialog[open]', sheet => sheet.getAttribute('aria-label'))], [marks, `${REVIEW}, Spiel ${SAVED.kept.deal}`]);
    // Nothing is on the device any more but what was found.
    await page.evaluate(async () => {
      localStorage.setItem('schafkopf.settings.v1', JSON.stringify({ pace: 'flott', opponent: 'einfach', tips: 'aus', offered: 3 }));
      await caches.delete('schafkopf-network-v1:/schafkopf/');
    });
    count.clear();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await lookBack(page);
    assert.deepEqual([await shown(page), await words(page, '.count'), await page.$(LOADS)], [twelve.steps[twelve.begins], twelve.same, null]);
    await earlier();
    await says(page, saved.steps.at(-1), 'and of the deal before', 5000);
    await tap(page, FORTH);
    await says(page, twelve.steps[0], 'and back into the next, at its first step', 5000);
    await stands(page, 'off');
    assert.deepEqual([asked(), page.workers().length, await kept(page), page.wrong], [[0, 0], 0, marks, []]);
  });
} finally {
  held?.goOn();
  await browser.close();
  await site.close();
  await report('checks of the review', `${results}review-report.json`);
}
