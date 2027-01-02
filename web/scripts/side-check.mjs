/** The side table in the built game, in Chrome or, with ENGINE=webkit, in Safari's engine: a deal once more from a step of the review, by finger and to its end, begun again there,
 * and left for that same step; the KI that plays for you, move by move and by itself, for which it is loaded only then, refused and tried again; both left in the middle by the cross
 * and by the phone's own way back, and loaded again in the middle; and whoever counts the cards counts there too, and may ask the KI what it guesses. After all of it what the browser keeps is byte for byte what it was, and the deal that has waited goes on where it
 * stood, with all the time for Kontra. The pictures are written to test-results/side. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { TWELVE } from '../gallery/reviews.js';
import { FILES } from '../network/files.js';
import { RULES } from '../src/lib/settings.js';
import { fieldsOf } from '../src/lib/counting.js';
import { ALL_TRICKS, BACK, backThen, BY_ITSELF, DONE, END, exercised, FROM_HERE, GUESS, GUESS_NOTHING, HALT, HELP, HELP_IS, LINE, LOADS_ONCE, MORE, NEXT_DEAL, NEXT_MOVE, noMove, ONCE_MORE, OUT, REVIEW, TRY_AGAIN, WATCH, WATCHING } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { dealOf, isCard, NAME, NO, YES } from './game-page.mjs';
import { look } from './look.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}side/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
/** What the server does with the large network: holds it until `goOn`, or refuses it; and how often it was asked for it. */
let held = null, lost = false, asked = 0;
const site = await serveSite({ async intercept(name) {
  if (name !== FILES.large.url) return undefined;
  asked += 1;
  await held?.promise;
  return lost ? { status: 503 } : undefined;
} });
const hold = () => { held = {}; held.promise = new Promise(goOn => { held.goOn = () => { held = null; goOn(); }; }); };
const browser = await launchBrowser();

/** So long, in milliseconds, a question is on its way to a network that takes its time. */
const SLOW = 4000;
const PHONE = [390, 664], SIZES = [[320, 568], PHONE, [568, 268]];
const eveningOf = ({ deal = 12, seat, cards, moves }) => ({ format: 1, rules: RULES, deal, seat, totals: [-80, 120, -220, 180], cards, moves });
const OVER = eveningOf(TWELVE.kept);
/** Resi has just named the Schellen-Sau, and you are asked for a Kontra. */
const KONTRA = eveningOf({ seat: 3, cards: cards('GU GO H8 S8 E7 E8 GA HO HU HA SU SA E9 EO EK SK EA G7 G10 HK EU E10 H7 H10 S7 S9 SO S10 G8 G9 GK H9'), moves: [YES, NO, NO, NO, NAME + 2] });

/** Runs in the page ahead of the game: the evening and the settings where the game looks for them, once; and the browser's hold on the screen, to be counted. */
function prepare({ evening, settings }) {
  // How many times over the phone is kept from going dark.
  window.awake = 0;
  Object.defineProperty(navigator, 'wakeLock', { value: { async request() {
    window.awake += 1;
    return Object.assign(new EventTarget(), { async release() { window.awake -= 1; this.dispatchEvent(new Event('release')); } });
  } } });
  if (sessionStorage.getItem('begun')) return;
  sessionStorage.setItem('begun', 'yes');
  for (const [key, value] of Object.entries({ table: evening, settings })) localStorage.setItem(`schafkopf.${key}.v1`, JSON.stringify(value));
}
async function open(evening, { settings = {}, size = PHONE, context = null } = {}) {
  const device = { width: size[0], height: size[1], deviceScaleFactor: 2, isMobile: true, hasTouch: true }, page = await (context ?? await openContext(browser, { ...device, ...(WEBKIT && { reducedMotion: 'reduce' }) })).newPage();
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  // What the server refuses here the browser calls an error as well.
  page.on('console', message => { if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) page.wrong.push(message.text()); });
  if (WEBKIT) await page.setViewportSize({ width: size[0], height: size[1] });
  else {
    await page.setViewport(device);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  }
  await beforeLoad(page, prepare, { evening, settings: { pace: 'flott', twice: true, opponent: 'einfach', tips: 'aus', offered: 3, offeredIn: null, ...settings } });
  await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main', { timeout: 60000 });
  return page;
}

const SIDE = 'main[data-side]', OWN = 'main:not([data-side])', CROSS = 'main header .menu', REVIEWED = 'dialog[open] .past', BILL = 'dialog[open] .price';
/** The middle of the button that says this, on the sheet that lies on top or else on the table, brought into sight where that scrolls; null as long as there is none. */
const spotOf = (page, words) => page.evaluate(words => {
  const over = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main'), said = one => (one.getAttribute('aria-label') ?? one.querySelector(':scope > span')?.textContent ?? one.textContent).trim();
  const button = [...over.querySelectorAll('button')].find(one => said(one) === words && one.getClientRects().length);
  if (!button) return null;
  if (button.closest('.content')) button.scrollIntoView({ block: 'nearest' });
  const { x, y, width, height } = button.getBoundingClientRect();
  return { at: [x + width / 2, y + height / 2], isFaint: button.hasAttribute('aria-disabled') };
}, words);
/** A press of its own on that button, once it is there; `isLate` for one that waits longer, in case the press before was still meant for something else. */
async function press(page, words, isLate = false) {
  await until(page, words => [...document.querySelectorAll('button')].some(one => (one.getAttribute('aria-label') ?? one.querySelector(':scope > span')?.textContent ?? one.textContent).trim() === words), words, 20000);
  await ownPress(isLate);
  await page.touchscreen.tap(...(await spotOf(page, words)).at);
}
const words = (page, selector) => page.$$eval(selector, all => all.map(one => one.textContent.trim()).join(' | ')), line = page => words(page, 'main > .line');
/** Until the phone is kept from going dark, or may again. */
const isAwake = (page, times) => until(page, times => window.awake === times, times, 5000);
/** All that the browser keeps under the names of this page. */
const keeps = page => page.evaluate(() => JSON.stringify(Object.entries(localStorage).toSorted(([a], [b]) => (a < b ? -1 : 1))));
const shown = page => page.evaluate(() => [document.querySelector('.strip')?.getAttribute('aria-valuetext'), ...[...document.querySelectorAll('dialog[open] .says')].map(one => one.innerText.trim())]);
/** Until the history is that of the page alone again, or has so many entries of ours. */
const isHistory = (page, fills = null) => until(page, fills => (history.state?.fills ?? null) === fills, fills, 5000);
async function photograph(page, name, isLookedAt = true) {
  await atRest(page);
  if (isLookedAt) assert.deepEqual(await page.evaluate(look, false), [], name);
  await page.screenshot({ path: `${pictures}${name}.png` });
}

/** From the bill into the review, and to the column with this number, once nothing more is to come that would be kept; with the KI (`isAsked`) that is what it says of each step too. */
async function lookBack(page, column, isAsked = false) {
  await page.waitForSelector(BILL, { timeout: 20000 });
  await press(page, REVIEW);
  await page.waitForSelector(REVIEWED, { timeout: 10000 });
  await until(page, isAsked => JSON.parse(localStorage.getItem('schafkopf.deals.v1'))[0].found?.steps.every(({ reached, like, costs }, nth) => (reached || nth < 2) && (like && costs || !isAsked)), isAsked, 120000);
  await ownPress();
  const [x, y] = await page.$eval(`.column:nth-child(${column})`, one => { const box = one.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
  await page.touchscreen.tap(x, y);
  await until(page, nth => document.querySelector('.strip')?.getAttribute('aria-valuenow') === String(nth), column, 5000);
}

/** What the table waits for, as somebody sees it who has it before him: a sheet, a game, a word or a card. */
const asks = page => page.evaluate(() => {
  if (document.querySelector('dialog[open]')) return 'sheet';
  if (document.querySelector('.naming')) return 'name';
  if (document.querySelector('footer.wide button')) return 'say';
  return document.querySelector('.spot.outline') ? 'card' : null;
});
const tapOn = async (page, selector) => page.touchscreen.tap(...await page.$eval(selector, one => { const { x, y, width, height } = one.getBoundingClientRect(); return [x + width / 2, y + height / 2]; }));
/** You play on by finger: the harmless word, and the first card that may go. Gives back how many cards that were. */
async function playOut(page, isOver) {
  let played = 0;
  for (const end = Date.now() + 90000; !await isOver();) {
    assert.ok(Date.now() < end, `the deal does not end: ${await words(page, 'main')}`);
    const what = await asks(page);
    if (what === 'say') { await ownPress(true); if (await asks(page) === 'say') await tapOn(page, 'footer .left button'); }
    if (what === 'card') {
      const card = '.hand button:not([aria-disabled])', left = await page.$$eval('.hand button', all => all.length);
      if (!await page.$('.hand button[data-lifted]')) await tapOn(page, card);
      await page.waitForSelector('.hand button[data-lifted]', { timeout: 5000 });
      await wait(400);
      await tapOn(page, '.hand button[data-lifted]');
      await until(page, left => document.querySelectorAll('.hand button').length < left, left, 5000);
      played += 1;
    }
    await wait(60);
  }
  return played;
}
/** Through the settings to the sheet for help. */
async function openHelp(page) {
  await ownPress();
  await tapOn(page, CROSS);
  await press(page, HELP_IS(false));
  await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`, { timeout: 5000 });
}
/** The move of the KI is on the table, or the bill lies over it. */
const isShown = page => until(page, () => document.querySelector('dialog[open] .price') || document.querySelector('.controls') && !document.querySelector('.controls button:nth-child(2)').hasAttribute('aria-disabled')
  || document.querySelector('.hand button[data-lifted]') && document.querySelector('.spot.outline'), null, 30000);

try {
  for (const size of SIZES) await check(`a deal is played on from a step of the review, to its end, once more, and left for that same step, and nothing of it is kept: ${size.join(' x ')}`, async () => {
    const page = await open(OVER, { size }), where = size.join('x');
    // Without the KI every decision has its column: a "Weiter", a Kontra, and then the tricks.
    await lookBack(page, 3);
    await photograph(page, `${where}-review`);
    const before = [await keeps(page), await shown(page)], isBill = () => page.$(BILL).then(Boolean);
    await press(page, FROM_HERE, true);
    await page.waitForSelector(SIDE, { timeout: 5000 });
    await until(page, () => document.querySelector('.spot.outline'), null, 10000);
    assert.equal(await page.$$eval('.hand button', all => all.length), 8, 'the first trick is still to be played');
    await photograph(page, `${where}-exercise`);
    assert.equal(await playOut(page, isBill), 7, 'and the last card goes by itself');
    const [head] = [await words(page, 'dialog[open] h2')];
    assert.ok([true, false].some(isWon => head.startsWith(exercised(isWon))), head);
    assert.equal(await words(page, 'dialog[open] p.was'), backThen({ paid: 40, isThrown: false, points: 71 }));
    await photograph(page, `${where}-exercise-bill`);
    await press(page, ALL_TRICKS);
    await page.waitForSelector('dialog[open] table', { timeout: 5000 });
    assert.equal(await spotOf(page, NEXT_DEAL), null);
    await press(page, BACK);
    await press(page, ONCE_MORE);
    await until(page, () => !document.querySelector('dialog[open]') && document.querySelectorAll('.hand button').length === 8, null, 5000);
    await playOut(page, isBill);
    assert.equal(await keeps(page), before[0]);
    await press(page, DONE);
    await page.waitForSelector(REVIEWED, { timeout: 5000 });
    assert.deepEqual([await keeps(page), await shown(page), await page.$(SIDE)], [...before, null]);
    await isHistory(page, 1);
    await press(page, BACK);
    await page.waitForSelector(BILL, { timeout: 5000 });
    await isHistory(page);
    assert.deepEqual([await keeps(page), page.wrong], [before[0], []]);
  });

  await check('an exercise is left in the middle by the cross and by the phone\'s own way back, both for the step from which it was begun; and a page that is loaded again there stands at its own bill', async () => {
    const page = await open(OVER);
    await lookBack(page, 4);
    const before = [await keeps(page), await shown(page)], leave = [() => press(page, END.exercise), () => page.goBack()];
    for (const by of leave) {
      await press(page, FROM_HERE, true);
      await page.waitForSelector(SIDE, { timeout: 5000 });
      await isHistory(page, 2);
      await until(page, () => document.querySelector('.spot.outline'), null, 10000);
      await tapOn(page, '.hand button:not([aria-disabled])');
      await by();
      await page.waitForSelector(REVIEWED, { timeout: 5000 });
      assert.deepEqual([await keeps(page), await shown(page), await page.$(SIDE)], [...before, null]);
      await isHistory(page, 1);
    }
    await press(page, FROM_HERE, true);
    await page.waitForSelector(SIDE, { timeout: 5000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(BILL, { timeout: 60000 });
    await isHistory(page);
    assert.deepEqual([await keeps(page), await page.$(SIDE), page.wrong], [before[0], null, []]);
  });

  await check('whoever watches is told what the KI costs, sees how far it is, and then each of its moves before it is made; it goes on by itself and stops again; and the deal of his own goes on after that, with all the time for Kontra', async () => {
    const page = await open(KONTRA);
    await until(page, () => document.querySelector('.time'), null, 20000);
    await wait(1500);
    await openHelp(page);
    await photograph(page, 'help');
    assert.equal(await page.$$eval('dialog[open] button', (all, words) => all.find(one => one.textContent.trim().startsWith(words))?.querySelector('small')?.textContent.trim(), WATCH), LOADS_ONCE(FILES.large.bytes));
    assert.equal(asked, 0);
    const before = await keeps(page), hand = await words(page, 'main header .said');
    hold();
    try {
      await press(page, WATCH);
      await page.waitForSelector(SIDE, { timeout: 5000 });
      await until(page, start => document.querySelector('main > .line').textContent.startsWith(start), noMove({ missing: 'loading', part: 0 }).slice(0, 10), 10000);
      await press(page, NEXT_MOVE);
      await wait(2000);
      assert.deepEqual([await page.$$eval('.hand button', all => all.length), (await spotOf(page, NEXT_MOVE)).isFaint], [8, true], 'nobody moves without it');
      await photograph(page, 'watch-loading');
    } finally { held?.goOn(); }
    await until(page, () => !document.querySelector('.controls button:last-child').hasAttribute('aria-disabled'), null, 90000);
    let moves = 0, laid = 0, flagged = 0;
    for (await isShown(page); !await page.$(BILL); await isShown(page)) {
      assert.ok(moves++ < 60);
      const card = await page.evaluate(() => (document.querySelector('.hand button .flag:not(.share)') ?? document.querySelector('.hand button[data-lifted]'))?.closest('button').getAttribute('aria-label').split(',')[0] ?? null);
      if (moves === 1 || card && flagged === 0) await photograph(page, card ? 'watch-card' : 'watch-word');
      // One that is the only one has no tip, and nothing stands behind it. The deal is a new one each time, so nobody knows beforehand in how many tricks that is so.
      const isTip = card !== null && await page.$('.hand button .flag:not(.share)').then(Boolean);
      if (card) assert.equal(isTip, await page.$$eval('.hand button:not([aria-disabled])', all => all.length) > 1, `card ${++laid}, ${card}`);
      if (isTip) flagged += 1;
      const at = await page.evaluate(() => document.querySelector('main').innerText);
      if (isTip && flagged === 2) {
        await press(page, MORE);
        await page.waitForSelector('dialog[open] h2', { timeout: 5000 });
        await photograph(page, 'watch-more');
        await press(page, DONE);
      }
      await press(page, NEXT_MOVE);
      if (card) await until(page, card => ![...document.querySelectorAll('.hand button')].some(one => one.getAttribute('aria-label').startsWith(card)), card, 5000);
      else await until(page, at => document.querySelector('main').innerText !== at, at, 20000);
    }
    assert.equal(laid, 8, 'each of its cards is shown before it goes');
    await photograph(page, 'watch-bill');
    await press(page, NEXT_DEAL);
    await until(page, () => !document.querySelector('dialog[open]'), null, 5000);
    await isAwake(page, 0);
    await press(page, BY_ITSELF);
    await isAwake(page, 1);
    await photograph(page, 'watch-by-itself', false);
    await page.waitForSelector(BILL, { timeout: 180000 });
    await wait(4000);
    assert.ok(await page.$(BILL), 'it stops at the bill');
    await isAwake(page, 0);
    await press(page, NEXT_DEAL);
    await isAwake(page, 1);
    await press(page, HALT);
    await isAwake(page, 0);
    await isShown(page);
    const stands = await words(page, 'main > header, .hand');
    await wait(5000);
    assert.equal(await words(page, 'main > header, .hand'), stands);
    if (!await page.$('footer.wide')) assert.equal(await line(page), WATCHING);
    await press(page, END.watch);
    await page.waitForSelector(OWN, { timeout: 5000 });
    // It is asked anew, and nothing of the time is gone.
    const left = await page.$eval('.time', one => parseFloat(one.style.getPropertyValue('--left')));
    assert.ok(left > 5500, `${left} ms for Kontra`);
    assert.deepEqual([await keeps(page), await words(page, 'main header .said'), await line(page)], [before, hand, LINE.kontra]);
    await isHistory(page);
    for (let turn = 0; page.workers().length && turn < 100; turn++) await wait(50);
    assert.deepEqual([page.workers().length, page.wrong], [0, []], 'nobody needs the KI any more');
  });

  await check('whoever counts the cards counts at the side table too: the fields say what the engine knows of the deal there, the KI is asked by that deal, and the review after it still has its KI', async () => {
    const page = await open(OVER, { settings: { tally: true, opponent: 'gross' } }), FIELD = '.tally', isOut = `dialog[open][aria-label="${OUT}"]`;
    await lookBack(page, 4, true);
    const before = [await keeps(page), await shown(page)];
    await press(page, FROM_HERE, true);
    await page.waitForSelector(SIDE, { timeout: 5000 });
    await until(page, () => document.querySelector('.spot.outline'), null, 10000);
    const left = await page.$$eval('.hand button', all => all.length), { moves } = OVER;
    // The position is the one before a card of yours with which so many were left.
    const wanted = moves.flatMap((_, at) => {
      const deal = dealOf({ ...OVER, moves: moves.slice(0, at) }), view = deal.view(), isIt = deal.turn() === 0 && isCard(moves[at]) && view.hand.length === left, { spoken } = isIt ? fieldsOf(deal.tally(), view) : {};
      deal.free();
      return isIt ? [spoken] : [];
    });
    assert.equal(wanted.length, 1);
    assert.deepEqual(await page.$$eval(FIELD, all => all.filter(one => one.checkVisibility()).map(one => one.getAttribute('aria-label'))), wanted[0]);
    // Chrome has this machine's own font here, in which "spielt mit" is wider than beside the tricks there is room for; with Android's it is looked at in the gallery (again-tally).
    await photograph(page, 'exercise-counted', WEBKIT);
    await ownPress();
    await tapOn(page, FIELD);
    await page.waitForSelector(isOut, { timeout: 5000 });
    await photograph(page, 'exercise-out', WEBKIT);
    await press(page, GUESS);
    await until(page, nothing => document.querySelector('dialog[open] .guess tbody') || document.querySelector('dialog[open] .guess .says')?.textContent === nothing, GUESS_NOTHING, 60000);
    await photograph(page, 'exercise-guess', WEBKIT);
    await press(page, DONE);
    await until(page, () => !document.querySelector('dialog[open]'), null, 5000);
    await press(page, END.exercise);
    await page.waitForSelector(REVIEWED, { timeout: 5000 });
    assert.deepEqual([await keeps(page), await shown(page), page.workers().length > 0, page.wrong], [...before, true, []]);
    await page.close();
  });

  await check('the deal of his own stands still from the press on, though an opponent whose network takes its time has his answer ready by then', async () => {
    const page = await open(KONTRA, { settings: { opponent: 'klein' } });
    await until(page, () => document.querySelector('.time') && document.querySelector('main[data-network="ready"]'), null, 60000);
    await page.evaluate(ms => {
      const { postMessage } = Worker.prototype;
      Worker.prototype.postMessage = function (...given) { setTimeout(() => postMessage.apply(this, given), ms); };
    }, SLOW);
    await ownPress();
    await tapOn(page, 'footer .left button');
    await openHelp(page);
    // The sheet holds the game, and the answer comes under it.
    await wait(SLOW + 2000);
    const before = await keeps(page);
    hold();
    try {
      await press(page, WATCH);
      await page.waitForSelector(SIDE, { timeout: 5000 });
      await wait(1000);
      assert.equal(await keeps(page), before);
      await press(page, END.watch);
      await page.waitForSelector(OWN, { timeout: 5000 });
      await until(page, before => JSON.stringify(Object.entries(localStorage).toSorted(([a], [b]) => (a < b ? -1 : 1))) !== before, before, SLOW - 500);
      assert.deepEqual(page.wrong, []);
    } finally { held?.goOn(); }
  });

  await check('where the KI does not come it is said, and it can be tried again; watching is left by the way back, and loaded again it is not there', async () => {
    const page = await open(OVER);
    await page.waitForSelector(BILL, { timeout: 20000 });
    // Over the bill there is no menu: so from the next deal on.
    await press(page, NEXT_DEAL);
    await until(page, () => !document.querySelector('dialog[open]') && document.querySelector('.hand button'), null, 5000);
    await openHelp(page);
    const before = await keeps(page);
    lost = true;
    try {
      await press(page, WATCH);
      await until(page, words => document.querySelector('main > .line').textContent === words, noMove({ missing: 'failed', part: 0 }), 60000);
      await photograph(page, 'watch-failed');
    } finally { lost = false; }
    await press(page, TRY_AGAIN);
    await isShown(page);
    await page.goBack();
    await page.waitForSelector(OWN, { timeout: 5000 });
    await isHistory(page);
    // Its sheet holds the game before the next move is made, and nobody has moved meanwhile.
    await ownPress();
    await tapOn(page, CROSS);
    await press(page, HELP_IS(false));
    await press(page, WATCH);
    await page.waitForSelector(SIDE, { timeout: 5000 });
    await isShown(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(OWN, { timeout: 60000 });
    await isHistory(page);
    const [own, then] = [await keeps(page), before].map(all => JSON.parse(JSON.parse(all).find(([key]) => key === 'schafkopf.table.v1')[1]));
    assert.deepEqual([own.cards, own.deal, own.moves.slice(0, then.moves.length), page.wrong], [then.cards, then.deal, then.moves, []], 'his own deal, wherever it has come by now');
  });
} finally {
  held?.goOn();
  await browser.close();
  await site.close();
  await report('checks of the side table', `${results}side-report.json`);
}
