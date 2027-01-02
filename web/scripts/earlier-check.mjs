/** The list of earlier deals in the built game, in Chrome or, with ENGINE=webkit, in Safari's engine: found in the sheet for help and in the menu of the real table; gone through by the large network once
 * somebody presses for it, never before, with the sums that the same parts find here in Node; called off while that is on its way and in the middle of a deal, and loaded again there; and each deal opened
 * from it and closed again, by its button, by Escape and by the phone's own way back, which finds the list where it was, also from the side table. The pictures are written to test-results/earlier. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { LOST, SAVED, THROWN } from '../gallery/reviews.js';
import { FILES } from '../network/files.js';
import { pastOf } from '../src/lib/past.js';
import { RULES } from '../src/lib/settings.js';
import { BACK, costMark, DONE, EARLIER, FROM_HERE, GIVEN, goingThrough, HALT, HELP, KI_GONE, kiLoads, LOADS_ONCE, NO_DEAL, NONE_COUNTED, NOTHING_ASKED, RECOUNT, REVIEW, reviewOf, whenAverage } from '../src/lib/words.de.js';
import { Deal } from '../tests/fixtures/engine.js';
import { lookedBack } from '../tests/fixtures/looked-back.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { deals as played, sitDownAt, tellAll } from '../tests/fixtures/real-game.js';
import { browser as storageOf } from '../tests/fixtures/storage.js';
import { atRest, beforeLoad, browserChecks, CARDS_THERE, launchBrowser, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { record } from './game-page.mjs';
import { look } from './look.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}earlier/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
/** How often the large network was asked for, whether the server holds it back until `goOn`, and whether it has lost it. */
let asked = 0, held = null, isLost = false;
const site = await serveSite({ async intercept(name) {
  if (name !== FILES.large.url) return undefined;
  asked += 1;
  await held?.promise;
  return isLost ? { status: 503 } : undefined;
} });
const hold = () => { held = {}; held.promise = new Promise(goOn => { held.goOn = () => { held = null; goOn(); }; }); };
const browser = await launchBrowser(), { answer } = await networkInNode('large');

// ---- The deals. What the list says of some of them the look back says here; the others are there to make it long.
const READY = { state: 'ready', part: 1 };
/** What stands in the two places of a row that tell of a sum. */
async function saidOf(kept) {
  const { count, ended } = pastOf(await lookedBack(kept, answer), null, READY), says = count.slice(ended.length).replace(/^ · /, ''), cost = /^([\d.]+)\u00a0/.exec(says)?.[1];
  return cost ? [costMark(Number(cost.replace('.', ''))), ''] : says.startsWith('nichts') ? [costMark(0), ''] : ['', says];
}
const numbered = ({ kept }, deal) => ({ ...kept, deal, tipped: false, found: null }), THREE = [numbered(SAVED, 1), numbered(THROWN, 2), numbered(LOST, 3)], SAID = [];
for (const kept of THREE) SAID.unshift(await saidOf(kept));
function keptOf({ seat, cards, moves }, nth) {
  const deal = Deal.restore(RULES, seat, cards, moves), paid = deal.bill()?.paid[0] ?? 0;
  deal.free();
  return { deal: nth + 1, seat, cards, moves, paid, tipped: nth % 9 === 4, found: null };
}
const SIXTY = played(60, 3020).filter(({ number, seat }) => number % 4 === seat).map(keptOf);

// ---- The page.
const PHONE = [390, 664], deviceOf = ([width, height]) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), LAPTOP = { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
/** An evening in which nobody moves before you have said whether you play. */
const { seat, cards, moves } = THROWN.kept, WAITS = { format: 1, rules: RULES, deal: 64, seat, totals: [0, 0, 0, 0], cards, moves: moves.slice(0, seat) };
function prepare(given) {
  if (location.protocol === 'about:' || sessionStorage.getItem('begun')) return;
  sessionStorage.setItem('begun', 'yes');
  for (const [key, value] of Object.entries(given)) localStorage.setItem(`schafkopf.${key}.v1`, JSON.stringify(value));
}
async function open(deals, { settings = {}, device = deviceOf(PHONE), context = null, there = [], hash = '' } = {}) {
  const page = await (context ?? await openContext(browser, { ...device, ...(WEBKIT && { reducedMotion: 'reduce' }) })).newPage();
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.wrong.push(message.text()); });
  if (!WEBKIT) {
    await page.setViewport(device);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  }
  await beforeLoad(page, prepare, { table: WAITS, settings: { pace: 'flott', twice: true, opponent: 'einfach', tips: 'aus', offered: 3, offeredIn: null, realTips: false, ...settings }, deals, 'real-deals': there });
  await page.goto(site.url + hash, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(CARDS_THERE, { timeout: 60000 });
  return page;
}
/** The middle of the button on the uppermost sheet, or else on the table, that says this, or is found by this selector, and brought into sight. */
const spotOf = (page, { words, at }) => page.evaluate(({ words, at }) => {
  const over = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main'), said = one => (one.getAttribute('aria-label') ?? one.querySelector(':scope > span')?.textContent ?? one.textContent).trim();
  const button = at ? over.querySelector(at) : [...over.querySelectorAll('button')].find(one => said(one) === words);
  if (!button) return null;
  if (button.closest('.content')) button.scrollIntoView({ block: 'nearest' });
  const { x, y, width, height } = button.getBoundingClientRect();
  return [x + width / 2, y + height / 2];
}, { words, at });
/** A press of its own on it; `isLate` for what waits longer, in case the press before was meant for something else. */
async function press(page, words, isLate = false) { await tap(page, { words }, isLate); }
async function tap(page, wanted, isLate = false) {
  await ownPress(isLate);
  const spot = await spotOf(page, wanted);
  assert.ok(spot, `there is no ${JSON.stringify(wanted)}`);
  await page.touchscreen.tap(...spot);
}
const isSheet = (page, title) => until(page, title => [...document.querySelectorAll('dialog[open]')].at(-1)?.getAttribute('aria-label') === title, title, 20000);
const isTable = page => until(page, () => !document.querySelector('dialog[open]'), null, 20000);
const isHistory = (page, fills = null) => until(page, fills => (history.state?.fills ?? null) === fills, fills, 5000);
/** Through the settings and the sheet for help to the list. */
async function openList(page) {
  await tap(page, { at: '.menu' });
  await page.waitForSelector('dialog[open] .help button', { timeout: 10000 });
  await tap(page, { at: '.help button' });
  await isSheet(page, HELP);
  await press(page, EARLIER);
  await isSheet(page, EARLIER);
}
/** The rows as they are seen: number, what was played, what stands under that, what it has brought, and what was given away. */
const rowsOf = page => page.$$eval('dialog[open] .list li', all => all.map(one => { const seen = one.querySelector('.row'), says = seen.querySelector('small')?.textContent ?? ''; return [seen.querySelector('.number').textContent, seen.querySelector('strong').textContent, says]; }));
const foot = page => page.$eval('dialog[open] .buttons button', one => [one.querySelector('span').textContent.trim(), one.querySelector('small')?.textContent.trim() ?? '', one.hasAttribute('aria-disabled')]);
const saysAtFoot = (page, words, ms = 20000) => until(page, words => document.querySelector('dialog[open] .buttons button > span')?.textContent.trim() === words, words, ms);
const topOf = page => page.$eval('dialog[open] .list', list => Math.round(Math.max(list.scrollTop, list.closest('.content').scrollTop)));
/** Of which deals something is kept, and of each how many steps the KI has answered. */
const found = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.deals.v1')).map(({ found }) => found?.steps.filter(({ like }) => like).length ?? null));
const ROW = nth => `.list > li:nth-child(${nth}) > button`, openRow = (page, nth) => tap(page, { at: ROW(nth) }), hasRow = (page, nth) => page.$(`dialog[open] ${ROW(nth)}`).then(Boolean);
/** Whether the focus is on this row. */
const isAt = (page, nth) => page.evaluate(at => document.activeElement === document.querySelector(`dialog[open] ${at}`), ROW(nth));
async function photograph(page, name) {
  await atRest(page);
  assert.deepEqual(await page.evaluate(look, false), [], name);
  await page.screenshot({ path: `${pictures}${name}.png` });
}

try {
  await check('the list is in the sheet for help, asks for nothing by itself, and once somebody presses for it the KI goes through the deals, the newest first: each has the sum that the look back at it tells, here and there', async () => {
    const page = await open(THREE, { settings: { tips: 'wunsch' } }), before = await record(page);
    await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
    await openList(page);
    assert.deepEqual(await rowsOf(page), [['3', '–', ''], ['2', '–', ''], ['1', '–', '']]);
    await wait(2000);
    assert.deepEqual([await found(page), await foot(page)], [[null, null, null], [RECOUNT, '', false]]);
    await photograph(page, 'begun');
    await press(page, RECOUNT, true);
    await until(page, line => document.querySelector('dialog[open] .line span').textContent === line, goingThrough(1, 3), 10000);
    assert.deepEqual([(await rowsOf(page)).map(([, cost]) => cost), (await foot(page))[0]], [['…', '–', '–'], HALT]);
    await photograph(page, 'goes');
    // Whoever looks at a deal meanwhile goes first, and then it goes on.
    await openRow(page, 3);
    await isSheet(page, reviewOf(1));
    await press(page, BACK);
    await isSheet(page, EARLIER);
    assert.equal((await foot(page))[0], HALT);
    await saysAtFoot(page, RECOUNT, 180000);
    assert.deepEqual([await rowsOf(page), (await foot(page))[2]], [SAID.map(([cost, says], nth) => [String(3 - nth), cost, says]), true]);
    await photograph(page, 'done');
    // And so says each look back.
    for (const [nth, [cost, says]] of SAID.entries()) {
      await openRow(page, nth + 1);
      await isSheet(page, reviewOf(3 - nth));
      const count = await page.$eval('dialog[open] .past .count', one => one.textContent);
      assert.ok(count.endsWith(says || (cost === '0' ? `nichts ${GIVEN}` : `${cost.slice(1)}\u00a0Punkte ${GIVEN}`)), `${count}: ${cost} ${says}`);
      await press(page, BACK);
      await isSheet(page, EARLIER);
    }
    await press(page, DONE);
    await isTable(page);
    await isHistory(page);
    assert.deepEqual([(await record(page)).moves, page.wrong], [before.moves, []], 'the deal at the table has waited');
  });

  await check('where the KI is not on the device its button says what it costs; on its way one sees how far it is, "Halt" calls it off, and in the middle of a deal too; what was found by then is there after the page was loaded again', async () => {
    asked = 0;
    const page = await open(THREE);
    await openList(page);
    assert.deepEqual([await foot(page), asked], [[RECOUNT, LOADS_ONCE(FILES.large.bytes), false], 0]);
    hold();
    try {
      await press(page, RECOUNT, true);
      await saysAtFoot(page, HALT);
      await until(page, start => document.querySelector('dialog[open] .line span').textContent.startsWith(start), kiLoads(0).slice(0, 10), 10000);
      await photograph(page, 'loading');
      await press(page, HALT);
      await saysAtFoot(page, RECOUNT);
    } finally { held?.goOn(); }
    await wait(1000);
    assert.equal(page.workers().length, 0, 'nothing of it goes on');
    await press(page, RECOUNT, true);
    await until(page, () => JSON.parse(localStorage.getItem('schafkopf.deals.v1'))[2].found?.steps.some(({ like }) => like), null, 120000);
    await press(page, HALT);
    await saysAtFoot(page, RECOUNT);
    const isOver = async () => { const then = await found(page); await wait(2500); assert.deepEqual([await found(page), page.workers().length], [then, 0]); };
    await isOver();
    // So it is for whoever goes back to the table.
    await press(page, RECOUNT, true);
    await saysAtFoot(page, HALT);
    await press(page, DONE);
    await isTable(page);
    await isOver();
    await openList(page);
    const rows = await rowsOf(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(CARDS_THERE, { timeout: 60000 });
    await isHistory(page);
    await openList(page);
    await until(page, () => !document.querySelector('dialog[open] .buttons small'), null, 10000);
    assert.deepEqual([await rowsOf(page), await foot(page), page.wrong.filter(what => !what.startsWith('Failed to load'))], [rows, [RECOUNT, '', false], []], 'it is on the device now');
  });

  // On these two the button has two lines or three by turns.
  for (const size of [[320, 568], [568, 268]]) await check(`at ${size.join(' x ')} the foot stays as it is while the button says something else, and that the KI did not come is no longer said once a deal was opened`, async () => {
    const page = await open(THREE, { device: deviceOf(size) }), where = size.join('x'), line = words => until(page, words => document.querySelector('dialog[open] .line span').textContent === words, words, 20000);
    // Once the sheet has come up.
    const places = async () => { await atRest(page); return page.$$eval('dialog[open] .buttons button', all => all.map(one => { const { x, y, width, height } = one.getBoundingClientRect(); return [x, y, width, height].map(Math.round); })); };
    await openList(page);
    const before = await places();
    hold();
    try {
      await press(page, RECOUNT, true);
      await saysAtFoot(page, HALT);
      assert.deepEqual(await places(), before, HALT);
      await photograph(page, `halt-${where}`);
      isLost = true;
    } finally { held?.goOn(); }
    try {
      await line(KI_GONE);
      assert.deepEqual([await places(), await foot(page)], [before, [RECOUNT, LOADS_ONCE(FILES.large.bytes), false]]);
      await openRow(page, 1);
      await isSheet(page, reviewOf(3));
      await press(page, BACK);
      await isSheet(page, EARLIER);
      await line(whenAverage(10));
    } finally { isLost = false; }
    assert.deepEqual([await places(), page.wrong.filter(what => !what.startsWith('Failed to load'))], [before, []]);
  });

  for (const size of [[320, 568], PHONE, [568, 268]]) await check(`of sixty deals each is a tap away at ${size.join(' x ')}, and whoever closes it, by whatever way, finds the list where it was; the next step back leads to the table`, async () => {
    const page = await open(SIXTY, { device: deviceOf(size) }), where = size.join('x');
    await openList(page);
    const rows = await rowsOf(page);
    assert.deepEqual([rows.length, rows[0][0], rows.at(-1)[0], rows.some(([, , says]) => says === NOTHING_ASKED)], [60, '60', '1', true]);
    await photograph(page, `sixty-${where}`);
    let nth = 29;
    while (!await hasRow(page, nth)) nth += 1;
    for (const close of [() => press(page, BACK), () => page.keyboard.press('Escape'), () => page.goBack()]) {
      await openRow(page, nth);
      await isSheet(page, reviewOf(61 - nth));
      await isHistory(page, 2);
      const top = await topOf(page);
      assert.ok(top > 300, `${top}`);
      await close();
      await isSheet(page, EARLIER);
      await isHistory(page, 1);
      assert.equal(await topOf(page), top);
      assert.ok(await isAt(page, nth), 'and the focus too');
    }
    await photograph(page, `sixty-there-${where}`);
    await page.goBack();
    await isTable(page);
    await isHistory(page);
    assert.deepEqual([page.url(), page.wrong], [site.url, []]);
  });

  await check('a deal from the list can be played on from at the side table, and from there one comes back to it, and to the list, where it was; the filter and the keys do what they say', async () => {
    const page = await open(SIXTY);
    await openList(page);
    let nth = 20;
    while (!await hasRow(page, nth)) nth += 1;
    await openRow(page, nth);
    await isSheet(page, reviewOf(61 - nth));
    const top = await topOf(page);
    await until(page, () => document.querySelector('.strip'), null, 20000);
    await press(page, FROM_HERE, true);
    await page.waitForSelector('main[data-side]', { timeout: 10000 });
    await page.goBack();
    await isSheet(page, reviewOf(61 - nth));
    await press(page, BACK);
    await isSheet(page, EARLIER);
    assert.deepEqual([await topOf(page), await isAt(page, nth)], [top, true]);
    await isHistory(page, 1);
    await press(page, GIVEN);
    await until(page, () => !document.querySelector('dialog[open] .list li'), null, 5000);
    assert.equal(await page.$eval('dialog[open] .none', one => one.textContent), NONE_COUNTED);
    await photograph(page, 'given');
    await press(page, DONE);
    await isTable(page);
    assert.deepEqual(page.wrong, []);
    if (WEBKIT) return;
    const desk = await open(SIXTY, { device: LAPTOP });
    await desk.click('header .menu');
    await desk.waitForSelector('dialog[open] .help button');
    await ownPress();
    await desk.click('dialog[open] .help button');
    await isSheet(desk, HELP);
    await ownPress();
    await desk.evaluate(words => [...document.querySelectorAll('dialog[open] button')].find(one => one.textContent.trim() === words).focus(), EARLIER);
    await desk.keyboard.press('Enter');
    await isSheet(desk, EARLIER);
    await ownPress();
    for (const key of ['Tab', 'Tab', 'Tab', 'ArrowDown', 'End', 'ArrowUp', 'Home', 'ArrowDown']) await desk.keyboard.press(key);
    const spoken = await desk.evaluate(() => document.activeElement.textContent.trim().split(',')[0]);
    assert.match(spoken, /^Spiel 5\d$/);
    await photograph(desk, 'desk');
    await desk.keyboard.press('Enter');
    await until(desk, title => [...document.querySelectorAll('dialog[open]')].at(-1).getAttribute('aria-label') === title, `${REVIEW}, ${spoken}`, 10000);
    await desk.keyboard.press('Escape');
    await isSheet(desk, EARLIER);
    await desk.keyboard.press('Escape');
    await isTable(desk);
    assert.deepEqual(desk.wrong, []);
  });

  await check('at the real table the menu leads to the deals of that one, with its names, and the way back stays there; and what comes to its end in another window is in the list at once', async () => {
    const table = sitDownAt(storageOf().window()), [deal] = played(8, 3060).filter(({ entries, number, seat: place }) => entries.length > 20 && number % 4 === place);
    table.table.open(true);
    await tellAll(table, deal);
    const [there] = table.deals.all(), context = await openContext(browser, { ...deviceOf(PHONE), ...(WEBKIT && { reducedMotion: 'reduce' }) }), page = await open([], { there: [there], hash: '#tisch', context });
    table.table.dispose();
    await page.waitForSelector('main.real', { timeout: 20000 });
    await tap(page, { at: '.menu' });
    await page.waitForSelector('dialog[open] .ways', { timeout: 10000 });
    await photograph(page, 'menu-there');
    await press(page, EARLIER);
    await isSheet(page, EARLIER);
    assert.deepEqual((await rowsOf(page)).map(([number, cost]) => [number, cost]), [['1', '–']]);
    assert.match(await page.$eval('dialog[open] .played', one => one.textContent), /^(Du|Links|Drüben|Rechts), /);
    await openRow(page, 1);
    await isSheet(page, reviewOf(1));
    await photograph(page, 'review-there');
    await page.goBack();
    await isSheet(page, EARLIER);
    // Another window of the same browser, in which no game runs.
    const other = await context.newPage();
    await other.goto(`${site.url}LICENSE.txt`);
    await other.evaluate(deals => localStorage.setItem('schafkopf.real-deals.v1', JSON.stringify(deals)), [there, { ...there, name: 'another', deal: 2 }]);
    await until(page, () => document.querySelectorAll('dialog[open] .list li').length === 2, null, 10000);
    await page.goBack();
    await isTable(page);
    assert.deepEqual([await page.$('main.real').then(Boolean), new URL(page.url()).hash, page.wrong], [true, '#tisch', []]);
  });

  await check('before the first deal is over it says so', async () => {
    const page = await open([]);
    await openList(page);
    assert.ok(await page.$$eval('dialog[open] p', (all, words) => all.some(one => one.textContent === words), NO_DEAL));
    assert.deepEqual([await foot(page), page.wrong], [[RECOUNT, '', true], []]);
    await photograph(page, 'none');
  });
} finally {
  held?.goOn();
  await browser.close();
  await site.close();
  await report('checks of the earlier deals', `${results}earlier-report.json`);
}
