/** The bill for a game with real cards in the built page, in Chrome or, with ENGINE=webkit, in Safari's engine. It is found in the sheet for help, whether some help is on or
 * not, and the deal at the table waits behind it, with all the time for Kontra. Every kind of game is tapped in on two phones, on one on its side and in large text, and
 * comes to what the engine says; it is written down once, also with a double tap, taken back, and there after the page was loaded again. What is told and not written
 * is dropped first. Starting anew asks first. Two windows, a browser that keeps nothing or has no room, a broken record and one of a newer version harm neither this
 * evening nor the one at the table. Nothing of it asks the server. On a laptop the keys are enough. The pictures are written to test-results/price. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { REAL_KEY, UNTOLD } from '../src/lib/real.js';
import { RULES } from '../src/lib/settings.js';
import { ASKED, BACK, BEFORE, CANCEL, CLEAR, CLOSE, HELP, KINDS, LINE, MENU, NO as NEIN, NOT_SAVED, OTHER_WINDOW, outcome, PRICE, RESTART, RESTART_QUESTION, SEATS, signed, STANDING, stepOf, sumOf, SWITCHES, WRITE, YES as JA } from '../src/lib/words.de.js';
import { price } from '../src/wasm/schafkopf.js';
import { cards } from '../tests/fixtures/cards.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { LEFT, middle, NAME, NO, record, YES } from './game-page.mjs';
import { inventory, untilStored } from './inventory.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}price/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
/** What the page has asked the server for. */
const asked = [];
const site = await serveSite({ intercept: async name => { asked.push(name); return undefined; } }), browser = await launchBrowser();

const phone = (width, height) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const SMALL = phone(320, 568), PHONE = phone(390, 664), SIDE = phone(568, 268), ENLARGED = phone(260, 443), LAPTOP = { width: 1280, height: 720, deviceScaleFactor: 2, isMobile: false, hasTouch: false };
/** An evening at the table in which nobody moves before you have said whether you play. */
const WAITS = { format: 1, rules: RULES, deal: 12, seat: 0, totals: [-80, 120, -220, 180], cards: cards('GU GO H8 S8 E7 E8 GA HO HU HA SU SA E9 EO EK SK EA G7 G10 HK EU E10 H7 H10 S7 S9 SO S10 G8 G9 GK H9'), moves: [] };
/** And one in which Resi has spoken first and plays with the Schellen-Sau, and you have some seconds for a Kontra. */
const ASKS_KONTRA = { ...WAITS, seat: 3, moves: [YES, NO, NO, NO, NAME + 2] };

/** Runs in the page ahead of the game, once: puts the evening at the table, the settings and the evening with real cards where the page looks for them. The storage can
 * refuse everything (`refuses`), or have no more room (`isFull`). */
function prepare({ kept, tips, real, refuses, isFull, keys: [table, settings, own] }) {
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    localStorage.setItem(settings, JSON.stringify({ pace: 'normal', opponent: 'einfach', tips, offered: 3 }));
    if (kept) localStorage.setItem(table, JSON.stringify(kept));
    if (real) localStorage.setItem(own, real);
  }
  if (isFull) Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  if (refuses) Object.defineProperty(globalThis, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
}
async function open({ context = null, device = PHONE, kept = WAITS, tips = 'aus', real = null, refuses = false, isFull = false } = {}) {
  const page = await (context ?? await openContext(browser, device)).newPage();
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.wrong.push(message.text()); });
  if (!WEBKIT) { await page.setViewport(device); await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); }
  await beforeLoad(page, prepare, { kept, tips, real, refuses, isFull, keys: ['schafkopf.table.v1', 'schafkopf.settings.v1', REAL_KEY] });
  page.device = device;
  await page.goto(site.url);
  await page.waitForSelector('main .hand button');
  return page;
}
/** Words as large as a phone's settings make them. */
async function enlarge(page, pixels) {
  if (WEBKIT) return page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, pixels);
  const client = await page.createCDPSession();
  return client.send('Page.setFontSizes', { fontSizes: { standard: pixels, fixed: pixels } });
}

// ---- The sheet.
/** Where the middle of a button is that says this, in the group with that name or anywhere on the sheet. Where the sheet scrolls it is brought into sight. A finger there has
 * to hit it. */
const placeOf = (page, words, group = null) => page.evaluate(([words, group]) => {
  const said = element => element.textContent.trim().replace(/\s+/g, ' '), called = element => element.getAttribute('aria-label') ?? said(document.getElementById(element.getAttribute('aria-labelledby')));
  const sheet = document.querySelector('dialog[open]'), around = group ? [...sheet.querySelectorAll('[role="group"]')].find(one => called(one) === group) : sheet;
  const button = [...around?.querySelectorAll('button') ?? []].find(one => [one.getAttribute('aria-label') ?? said(one), one.querySelector('span')?.textContent].includes(words) && one.checkVisibility({ visibilityProperty: true }));
  if (!button) throw new Error(`there is no "${words}"${group ? ` for "${group}"` : ''}`);
  if (button.closest('.content')) button.scrollIntoView({ block: 'nearest' });
  const { x, y, width, height } = button.getBoundingClientRect(), place = [x + width / 2, y + height / 2], hit = document.elementFromPoint(...place);
  if (!button.contains(hit)) throw new Error(`"${words}" lies under ${hit?.outerHTML.slice(0, 80)}`);
  return place;
}, [words, group]);
const touch = (page, place) => (page.device.hasTouch ? page.touchscreen.tap(...place) : page.mouse.click(...place));
const tap = async (page, words, group) => touch(page, await placeOf(page, words, group));
/** Two taps on one place, as close upon each other as a trembling finger makes them. */
async function doubleTap(page, words) {
  const place = await placeOf(page, words);
  await touch(page, place);
  await touch(page, place);
}
/** What stands over the buttons: the line, how it adds up, what each of the four gets and has, and what that is called. */
const shown = page => page.$eval('dialog[open] .result', result => {
  const said = element => element.textContent.trim(), [heading, ...four] = result.querySelectorAll('li');
  return { says: said(result.querySelector('.says')), sum: said(result.querySelector('.sum')), paid: four.map(one => said(one.querySelector('strong'))), totals: four.map(one => said(one.lastElementChild).split(' ').at(-1)),
    called: [...heading.children].filter(word => word.checkVisibility({ visibilityProperty: true })).map(said).join(' ') };
});
/** Until the line says this. */
const says = (page, words) => until(page, words => document.querySelector('dialog[open] .says')?.textContent.trim() === words, words, 5000);
/** What the hidden line has to say, for whoever does not see the sheet. */
const isHeard = page => page.$eval('dialog[open] [role="status"]', line => line.textContent);
/** What stands in the field for the Augen, and what of it the next digit takes the place of. */
const field = page => page.$eval('dialog[open] input', ({ value, selectionStart, selectionEnd }) => [value, value.slice(selectionStart, selectionEnd)]);
const kept = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), REAL_KEY);
const isOpen = page => page.evaluate(() => document.querySelector('dialog[open]') !== null);
async function type(page, digits) {
  await touch(page, await middle(page, 'dialog[open] input'));
  await page.keyboard.type(String(digits));
  await page.keyboard.press('Enter');
}
/** Through the settings and the sheet for help. */
async function openPrice(page) {
  await ownPress();
  await touch(page, await middle(page, 'header .menu'));
  await page.waitForSelector('dialog[open] .help button');
  await ownPress();
  await touch(page, await middle(page, 'dialog[open] .help button'));
  await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
  await ownPress();
  await tap(page, PRICE);
  await page.waitForSelector(`dialog[open][aria-label="${PRICE}"]`);
  await atRest(page);
  await ownPress();
}

/** The button that adds a game, and answers the question whether all shall go. */
const LAST = 'dialog[open] .buttons > button';

/** Every kind of game, won and lost, and all that can count. */
const GAMES = [{ declarer: 2, kind: 'ruf', partner: 3, points: 71, runs: 3, kontra: true }, { declarer: 0, kind: 'wenz', points: 28, runs: 2 }, { declarer: 1, kind: 'solo', points: 120, schwarz: true }, { declarer: 1, kind: 'ruf', partner: 0, points: 60 },
  { declarer: 3, kind: 'solo', tout: true, all: false, runs: 4, kontra: true, re: true }, { declarer: 2, kind: 'wenz', tout: true, all: true }, { declarer: 0, kind: 'sie' }].map(game => ({ ...UNTOLD, ...game }));
const costs = told => price(RULES, told).price, sumUp = all => all.reduce((sum, { paid }) => sum.map((total, place) => total + paid[place]), [0, 0, 0, 0]);
/** Taps a game in from the top down, as it stands on the sheet. */
async function tapIn(page, { declarer, kind, partner, points, runs, tout, schwarz, all, kontra, re }) {
  await tap(page, SEATS[declarer], ASKED.declarer);
  await tap(page, KINDS[kind], ASKED.kind);
  if (partner !== null) await tap(page, SEATS[partner], ASKED.partner);
  if (tout) { await tap(page, SWITCHES.tout); await tap(page, all ? JA : NEIN, ASKED.all); }
  if (points !== null) await type(page, points);
  for (let count = kind === 'wenz' ? 2 : 3; count <= runs; count++) await tap(page, stepOf('runs', true));
  for (const [part, isOn] of Object.entries({ schwarz, kontra, re })) if (isOn) await tap(page, SWITCHES[part]);
}
/** The sheet shows what the engine says this game comes to, over the totals without it, and in the line that or what has just been done. */
async function showsPriceOf(page, told, totals, news = null) {
  const found = costs(told);
  assert.deepEqual(await shown(page), { says: news ?? outcome(found), sum: sumOf(found), paid: found.paid.map(signed), totals: totals.map(signed), called: BEFORE }, JSON.stringify(told));
}
/** Nothing is told, and these totals stand there. */
const showsNothingOver = async (page, totals, news) => assert.deepEqual(await shown(page), { says: news, sum: '', paid: ['', '', '', ''], totals: totals.map(signed), called: STANDING });

try {
  for (const [device, text] of [[SMALL, 16], [PHONE, 16], [SIDE, 16], [SMALL, 32], [SIDE, 32]]) {
    const where = `${device.width}x${device.height}${text > 16 ? '-large' : ''}`;
    await check(`every kind of game is tapped in, comes to what the engine says, is written down and taken back, at ${where}`, async () => {
      const page = await open({ device });
      await enlarge(page, text);
      const table = await record(page);
      await openPrice(page);
      const written = [];
      for (const [index, told] of GAMES.entries()) {
        await tapIn(page, told);
        await showsPriceOf(page, told, sumUp(written));
        await atRest(page);
        await page.screenshot({ path: `${pictures}${where}-${index + 1}.png` });
        await tap(page, WRITE);
        written.push({ told, paid: costs(told).paid });
        assert.deepEqual(await kept(page), { format: 1, totals: sumUp(written), bills: written });
        await showsNothingOver(page, sumUp(written), 'Aufgeschrieben');
      }
      // Loaded again all of it is there, and what was written last can still be taken back, one game after another. Each lies on the sheet then, and is dropped before the next.
      await page.reload();
      await page.waitForSelector('main .hand button');
      await enlarge(page, text);
      await openPrice(page);
      assert.deepEqual((await shown(page)).totals, sumUp(written).map(signed));
      while (written.length) {
        const { told } = written.pop();
        await ownPress();
        await tap(page, BACK);
        await showsPriceOf(page, told, sumUp(written), 'Zurückgenommen');
        await ownPress();
        await tap(page, BACK);
        await showsNothingOver(page, sumUp(written), 'Eingabe geleert');
      }
      assert.deepEqual(await kept(page), { format: 1, totals: [0, 0, 0, 0], bills: [] });
      assert.deepEqual([await record(page), page.wrong], [table, []], 'the evening at the table is what it was');
    });
  }

  await check('it is found in the sheet for help, on or off, and the deal at the table waits behind it with all the time for Kontra', async () => {
    for (const tips of ['aus', 'wunsch']) {
      const page = await open({ kept: ASKS_KONTRA, tips });
      await until(page, () => document.querySelector('.time'));
      const before = await record(page);
      // Two of the six seconds go by.
      await wait(2000);
      await openPrice(page);
      await tapIn(page, GAMES[0]);
      await tap(page, WRITE);
      // Longer than anybody has time for an answer.
      await wait(7000);
      assert.deepEqual(await record(page), before, tips);
      await tap(page, CLOSE);
      await until(page, () => !document.querySelector('dialog[open]'));
      assert.equal(await page.$eval('main > .line', line => line.textContent), LINE.kontra);
      // Whoever was at another table has forgotten the question, and gets the whole time once more.
      const lasted = await page.evaluate(played => new Promise(done => {
        const since = performance.now(), timer = setInterval(() => {
          const time = performance.now() - since;
          if (time < 9000 && JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length === played) return;
          clearInterval(timer);
          done(time);
        }, 50);
      }), before.moves.length);
      assert.ok(lasted > 4500 && lasted < 9000, `${Math.round(lasted)} ms for an answer`);
      assert.deepEqual([(await record(page)).moves[before.moves.length], page.wrong], [NO, []], 'and goes on as if nothing had been');
    }
  });

  await check('a press on what cannot be, or on "Aufschreiben" too early, says why, and nothing changes', async () => {
    const page = await open({ device: SMALL });
    await openPrice(page);
    // The same words are heard each time, for which the hidden line has to be empty in between.
    for (const time of ['first', 'second']) {
      await tap(page, WRITE);
      assert.deepEqual([(await shown(page)).says, await isHeard(page)], [ASKED.declarer, ASKED.declarer], time);
      await until(page, () => document.querySelector('dialog[open] [role="status"]').textContent === '', null, 5000);
    }
    await tapIn(page, GAMES[0]);
    const before = await shown(page);
    for (const [words, why] of [[SWITCHES.tout, 'Tout nur bei Wenz und Solo'], [SWITCHES.schwarz, 'Schwarz nur bei 0 oder 120 Augen']]) {
      await tap(page, words);
      assert.deepEqual(await shown(page), { ...before, says: why });
      await says(page, before.says);
    }
    await tap(page, SWITCHES.kontra);
    await tap(page, SWITCHES.re);
    assert.equal((await shown(page)).says, 'Re gibt es nur nach Kontra');
    await touch(page, await middle(page, 'dialog[open] input'));
    await page.keyboard.type('121');
    assert.deepEqual([(await shown(page)).says, await field(page)], ['Es gibt nur 120 Augen', ['71', '71']], 'what was told before stands there again, for the next digit to take its place');
    await page.keyboard.type('90');
    assert.deepEqual(await field(page), ['90', '']);
    await page.keyboard.press('Enter');
    // Who has just been told to have played is nobody's partner any more.
    await tap(page, SEATS[3], ASKED.declarer);
    await tap(page, WRITE);
    assert.deepEqual([(await shown(page)).says, await kept(page), page.wrong], [ASKED.partner, null, []]);
  });

  await check('Schwarz and the Augen go together in whatever order they are told, digit by digit too', async () => {
    const page = await open(), is = async (points, isSchwarz) => assert.deepEqual([(await field(page))[0], await page.$$eval('dialog[open] .content [aria-pressed="true"]', all => all.map(one => one.textContent.trim()))], [points, [SEATS[1], KINDS.solo, ...(isSchwarz ? [SWITCHES.schwarz] : [])]]);
    await openPrice(page);
    await tap(page, SEATS[1], ASKED.declarer);
    await tap(page, KINDS.solo, ASKED.kind);
    const schwarz = async () => { await ownPress(); await tap(page, SWITCHES.schwarz); };
    // From the top down: won, and then Schwarz.
    await tap(page, stepOf('points', true));
    await schwarz();
    await is('120', true);
    await type(page, 120);
    await is('120', true);
    await showsPriceOf(page, { ...UNTOLD, declarer: 1, kind: 'solo', points: 120, schwarz: true }, [0, 0, 0, 0]);
    // Tapped by mistake it leaves nothing behind.
    await tap(page, BACK);
    await tap(page, SEATS[1], ASKED.declarer);
    await tap(page, KINDS.solo, ASKED.kind);
    await schwarz();
    await schwarz();
    await is('', false);
    assert.deepEqual(page.wrong, []);
  });

  await check('what is told and not written goes before any game that was written, and that is seen', async () => {
    const page = await open({ device: SMALL }), told = { ...UNTOLD, declarer: 1, kind: 'ruf', partner: 2, points: 74 };
    /** What the button says that takes something back. */
    const backs = () => page.$eval('dialog[open] .pair .button', button => [...button.children].map(line => line.textContent.trim()));
    await openPrice(page);
    await tapIn(page, GAMES[1]);
    await tap(page, WRITE);
    const before = await kept(page);
    assert.deepEqual(await backs(), [BACK, `${SEATS[0]} −240`]);
    // Half a game, and a whole one.
    for (const part of [{ ...told, partner: null, points: null }, told]) {
      await ownPress();
      await tapIn(page, part);
      assert.deepEqual(await backs(), [BACK, CLEAR]);
      await tap(page, BACK);
      await showsNothingOver(page, costs(GAMES[1]).paid, 'Eingabe geleert');
      assert.deepEqual([await kept(page), await backs()], [before, [BACK, `${SEATS[0]} −240`]]);
    }
    await ownPress();
    await tap(page, BACK);
    await showsPriceOf(page, GAMES[1], [0, 0, 0, 0], 'Zurückgenommen');
    assert.deepEqual([await isHeard(page), page.wrong], ['28\u00a0Augen. 2\u00a0Laufende. Zurückgenommen', []]);
  });

  await check('where not all of the sheet is in sight the next game begins at its top again', async () => {
    const page = await open({ device: ENLARGED }), scrolled = () => page.$eval('dialog[open] .content', content => content.scrollTop);
    await openPrice(page);
    for (const leave of [WRITE, BACK]) {
      await tapIn(page, GAMES[0]);
      assert.ok(await scrolled() > 20, 'the last row is far down');
      await tap(page, leave);
      assert.equal(await scrolled(), 0, leave);
      await ownPress();
    }
    assert.deepEqual(page.wrong, []);
  });

  await check('a double tap writes one game down and takes one back, and quick taps on a number all count', async () => {
    const page = await open();
    await openPrice(page);
    const both = [];
    for (const told of GAMES.slice(0, 2)) {
      await tapIn(page, told);
      await doubleTap(page, WRITE);
      both.push({ told, paid: costs(told).paid });
      assert.deepEqual((await kept(page)).bills, both);
      await ownPress();
    }
    await doubleTap(page, BACK);
    assert.deepEqual((await kept(page)).bills, both.slice(0, 1));
    const more = await placeOf(page, stepOf('points', true));
    for (let taps = 0; taps < 5; taps++) await touch(page, more);
    assert.equal(await page.$eval('dialog[open] input', field => field.value), '33');
    assert.deepEqual(page.wrong, []);
  });

  // The driver of Safari's engine has no finger that stays.
  if (!WEBKIT) await check('a finger held on a number goes on, and stops where it is let go or where there is no more', async () => {
    const page = await open(), augen = () => page.$eval('dialog[open] input', field => Number(field.value));
    await openPrice(page);
    const more = await placeOf(page, stepOf('points', true)), hold = async (place, ms) => { await page.touchscreen.touchStart(...place); await wait(ms); await page.touchscreen.touchEnd(); };
    await hold(more, 1500);
    const first = await augen();
    // A slow machine lets go late, but long before there are no more.
    assert.ok(first > 65 && first < 120, `${first} Augen`);
    await wait(500);
    assert.equal(await augen(), first, 'and stays there');
    await touch(page, more);
    assert.equal(await augen(), first + 1, 'the next tap is one again');
    await type(page, 118);
    await hold(more, 1500);
    assert.deepEqual([await augen(), page.wrong], [120, []]);
  });

  await check('starting anew asks first, a double tap does not answer, and only then all of it is at nought', async () => {
    const page = await open({ device: SMALL }), table = await record(page);
    await openPrice(page);
    await tapIn(page, GAMES[0]);
    await tap(page, WRITE);
    const before = await kept(page);
    await doubleTap(page, RESTART);
    assert.deepEqual([(await shown(page)).says, await kept(page)], [RESTART_QUESTION, before]);
    await atRest(page);
    await page.screenshot({ path: `${pictures}anew.png` });
    await ownPress();
    await tap(page, CANCEL);
    assert.deepEqual(await kept(page), before);
    // Whoever leaves the question open is not asked again when he comes back.
    await tap(page, RESTART);
    await tap(page, CLOSE);
    await until(page, () => !document.querySelector('dialog[open]'));
    await openPrice(page);
    assert.equal((await shown(page)).says, '');
    await tap(page, RESTART);
    await ownPress();
    await touch(page, await middle(page, LAST));
    assert.deepEqual([await kept(page), (await shown(page)).totals, await record(page), page.wrong], [{ format: 1, totals: [0, 0, 0, 0], bills: [] }, ['0', '0', '0', '0'], table, []]);
  });

  await check('of two windows neither takes away what the other has written, and a move at the table of one leaves the sheet of the other open', async () => {
    const context = await openContext(browser, PHONE), first = await open({ context }), second = await open({ context });
    for (const page of [first, second]) { await page.bringToFront(); await openPrice(page); }
    const written = [];
    for (const [page, told] of [[second, GAMES[0]], [first, GAMES[1]], [second, GAMES[2]]]) {
      await page.bringToFront();
      await until(page, totals => [...document.querySelectorAll('dialog[open] .result li')].slice(1).every((one, place) => one.lastElementChild.textContent.trim().endsWith(totals[place])), sumUp(written).map(signed), 5000);
      await tapIn(page, told);
      await tap(page, WRITE);
      written.push({ told, paid: costs(told).paid });
      assert.deepEqual(await kept(page), { format: 1, totals: sumUp(written), bills: written });
    }
    assert.deepEqual([await first.$('.notice'), await second.$('.notice'), await record(first)], [null, null, WAITS]);
    // Half a game is told in one window as the other plays on at its table.
    const told = GAMES[3];
    await first.bringToFront();
    await tapIn(first, { ...told, points: null });
    await second.bringToFront();
    await tap(second, CLOSE);
    await second.waitForSelector(LEFT);
    await ownPress();
    await touch(second, await middle(second, LEFT));
    await until(second, () => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > 0);
    await first.bringToFront();
    // Its own table has stopped by now, and the game that is being told is still there, and can be written down.
    await wait(1000);
    assert.equal(await first.$('.notice'), null);
    await type(first, told.points);
    await showsPriceOf(first, told, sumUp(written));
    await tap(first, WRITE);
    written.push({ told, paid: costs(told).paid });
    assert.deepEqual(await kept(first), { format: 1, totals: sumUp(written), bills: written });
    await tap(first, CLOSE);
    await first.waitForSelector('.notice');
    assert.deepEqual([await first.$eval('.notice p', words => words.textContent), await second.$('.notice'), first.wrong, second.wrong], [OTHER_WINDOW, null, [], []]);
  });

  await check('where the browser keeps nothing, or has no more room, the evening goes on, and the sheet says that it is not kept', async () => {
    for (const how of [{ refuses: true, kept: null }, { isFull: true }]) {
      const page = await open(how), what = JSON.stringify(how), written = [];
      await openPrice(page);
      for (const told of GAMES.slice(0, 2)) {
        await tapIn(page, told);
        await showsPriceOf(page, told, sumUp(written));
        await tap(page, WRITE);
        written.push({ paid: costs(told).paid });
      }
      await says(page, NOT_SAVED);
      assert.deepEqual((await shown(page)).totals, sumUp(written).map(signed), what);
      await tap(page, CLOSE);
      await page.waitForSelector('main .hand button');
      assert.deepEqual([await isOpen(page), page.wrong], [false, []], what);
    }
  });

  await check('a broken record is no evening, and harms neither the next one nor that of the game', async () => {
    for (const real of ['{', '{"format":1,"totals":[1,2],"bills":7}', '{"format":1,"totals":[20,20,-20,-20],"bills":[{"told":{"kind":"ramsch"},"paid":[20,20,-20,-20]}]}']) {
      const page = await open({ real }), isPartly = real.includes('ramsch');
      await openPrice(page);
      assert.deepEqual((await shown(page)).totals, (isPartly ? [20, 20, -20, -20] : [0, 0, 0, 0]).map(signed), real);
      if (isPartly) await tap(page, BACK);
      assert.deepEqual((await shown(page)).totals, ['0', '0', '0', '0'], real);
      await tapIn(page, GAMES[0]);
      await tap(page, WRITE);
      assert.deepEqual([(await kept(page)).totals, await record(page), page.wrong], [costs(GAMES[0]).paid, WAITS, []], real);
    }
  });

  await check('an evening that a newer version has written is left alone, and the page asks for that version', async () => {
    const real = JSON.stringify({ format: 2, totals: [-140, -20, 120, 40], evening: 'in another way' }), page = await open({ real }), menu = () => page.$eval('header .menu', menu => menu.getAttribute('aria-label'));
    assert.equal(await menu(), MENU(false));
    await openPrice(page);
    await showsNothingOver(page, [0, 0, 0, 0], NOT_SAVED);
    await tapIn(page, GAMES[0]);
    await tap(page, WRITE);
    await tap(page, CLOSE);
    await until(page, () => !document.querySelector('dialog[open]'));
    assert.deepEqual([await menu(), await page.evaluate(key => localStorage.getItem(key), REAL_KEY), await record(page), page.wrong], [MENU(true), real, WAITS, []]);
  });

  // The browser itself may ask for the worker, to see whether there is a newer one. In Safari's engine it asks for the page as well now and then, while it wakes the worker
  // that has it (offline-check.mjs).
  if (!WEBKIT) await check('it needs no network and no connection: once the page is on the device nothing is asked for, also after it was loaded again in flight mode', async () => {
    const page = await open(), written = [];
    await untilStored(page, (await inventory()).always);
    asked.length = 0;
    for (const told of GAMES.slice(4, 6)) {
      await openPrice(page);
      await tapIn(page, told);
      await showsPriceOf(page, told, sumUp(written));
      await tap(page, WRITE);
      written.push({ told, paid: costs(told).paid });
      assert.deepEqual([await kept(page), asked.filter(name => name !== 'sw.js'), await page.$eval('main', main => main.dataset.network)], [{ format: 1, totals: sumUp(written), bills: written }, [], 'off']);
      await page.setOfflineMode(true);
      await page.reload();
      await page.waitForSelector('main .hand button');
    }
    assert.deepEqual(page.wrong, []);
  });

  if (!WEBKIT) await check('on a laptop the keys are enough: Tab goes through all of it, the Augen are typed or stepped, and Escape closes', async () => {
    const page = await open({ device: LAPTOP }), focused = () => page.evaluate(() => { const { activeElement: on } = document; return on.getAttribute('aria-label') ?? (on.matches('input') ? 'input' : on.textContent.trim()); });
    await openPrice(page);
    const goTo = async words => { for (let tabs = 0; await focused() !== words; tabs++) { assert.ok(tabs < 40, `no Tab leads to "${words}"`); await page.keyboard.press('Tab'); } };
    for (const words of [SEATS[1], KINDS.solo]) { await goTo(words); await page.keyboard.press('Enter'); }
    await goTo('input');
    await page.keyboard.type('88');
    for (const arrow of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown']) await page.keyboard.press(arrow);
    await goTo(stepOf('runs', true));
    await page.keyboard.press('Space');
    await goTo(SWITCHES.kontra);
    await page.keyboard.press('Space');
    const told = { ...UNTOLD, declarer: 1, kind: 'solo', points: 90, runs: 3, kontra: true };
    await showsPriceOf(page, told, [0, 0, 0, 0]);
    await atRest(page);
    await page.screenshot({ path: `${pictures}laptop.png` });
    await goTo(WRITE);
    await page.keyboard.press('Enter');
    assert.deepEqual((await kept(page)).bills, [{ told, paid: costs(told).paid }]);
    // Whoever does not see it has heard each of these.
    assert.equal(await isHeard(page), (await shown(page)).says);
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('dialog[open]'));
    assert.deepEqual([(await record(page)).moves, page.wrong], [[], []]);
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the bill for real cards', `${results}price-report.json`);
}
