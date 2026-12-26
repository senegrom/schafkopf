/** The built game, played in Chrome: whole deals by touch, in which every double tap is one move and the page looks the same when it is loaded
 * again; by keys; and in two windows. What a press has done is read from the saved record, which has every move. The cards come from a seed,
 * another one in each run on GitHub, so that a failure can be played again: SEED=7 node scripts/play-check.mjs */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { browserChecks, launchChrome, ownPress } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url));
const SEED = Number(process.env.SEED || process.env.GITHUB_RUN_NUMBER || 1);
const { check, openContext, report } = browserChecks();
await mkdir(results, { recursive: true });
const site = await serveSite(), browser = await launchChrome();

/** A page of the game in a phone's window, with dice of its own and at this pace. */
async function openGame(context, { pace = 'flott', seed = SEED, window = [390, 664], touch = true } = {}) {
  const page = await context.newPage(), wrong = [];
  page.on('pageerror', error => wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') wrong.push(message.text()); });
  await page.setViewport({ width: window[0], height: window[1], deviceScaleFactor: 2, isMobile: touch, hasTouch: touch });
  await page.evaluateOnNewDocument((seed, pace) => {
    // Every time the page is loaded the dice are others, and in every run the same.
    const loads = Number(sessionStorage.getItem('loads') ?? 0) + 1;
    sessionStorage.setItem('loads', loads);
    let at = (seed * 2654435761 + loads * 40503) >>> 0;
    Math.random = () => {
      at = (at + 0x6d2b79f5) >>> 0;
      let t = Math.imul(at ^ (at >>> 15), 1 | at);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    if (!localStorage.getItem('schafkopf.settings.v1')) localStorage.setItem('schafkopf.settings.v1', JSON.stringify({ pace }));
  }, seed, pace);
  await page.goto(site.url);
  await page.waitForSelector('main');
  return { page, wrong };
}

const record = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.table.v1')));
const isCard = move => move < 32;
const cardsPlayed = async page => (await record(page)).moves.filter(isCard).length;

/** What the game waits for: 'sheet', 'name', 'say' or 'card', and null while the others move. */
const waitsFor = page => page.evaluate(() => {
  if (document.querySelector('dialog[open]')) return 'sheet';
  if (document.querySelector('.naming')) return 'name';
  if (document.querySelector('footer.wide button')) return 'say';
  return document.querySelector('.spot.outline') ? 'card' : null;
});
const asked = async page => {
  await page.waitForFunction(() => document.querySelector('dialog[open], .naming, footer.wide button, .spot.outline'), { timeout: 60000, polling: 50 });
  return waitsFor(page);
};
/** All that can be seen and read on the page, but for what runs down or moves. */
const seen = page => page.evaluate(() => [...document.querySelectorAll('main, dialog[open]')].map(part => ({
  words: part.innerText, cards: [...part.querySelectorAll('[aria-label]')].map(element => element.getAttribute('aria-label')),
  marks: [...part.querySelectorAll('.next, .outline, [data-ring], [data-lifted], [aria-disabled], [aria-pressed]')].map(element => element.className.toString().replace(/ ?svelte-\S+/g, '')),
})));

/** Waits until nothing moves any more but the line over a question. */
const atRest = page => page.waitForFunction(() => document.getAnimations().every(motion => motion.playState !== 'running' || motion.effect.target.matches('.time')), { polling: 50, timeout: 10000 });

const at = async (page, selector) => {
  const box = await page.$eval(selector, element => { const { x, y, width, height } = element.getBoundingClientRect(); return { x: x + width / 2, y: y + height / 2 }; });
  return [box.x, box.y];
};
const tap = async (page, selector) => page.touchscreen.tap(...await at(page, selector));
/** Two taps on one place, as close upon each other as a trembling finger makes them. */
const doubleTap = async (page, selector) => {
  const place = await at(page, selector);
  await page.touchscreen.tap(...place);
  await page.touchscreen.tap(...place);
};
const OPEN_CARD = '.hand button:not([aria-disabled])', LEFT = 'footer .left button', RIGHT = 'footer .right button';

/** Loads the page again and holds it to what was there. */
async function sameAfterLoading(page, what) {
  await atRest(page);
  const before = await seen(page), moves = (await record(page)).moves.length;
  await page.reload();
  await page.waitForSelector('main');
  await asked(page);
  await atRest(page);
  assert.deepEqual(await seen(page), before, `the page is another after loading it again (${what})`);
  assert.equal((await record(page)).moves.length, moves, `loading again has made a move (${what})`);
}

/** Answers whatever comes until the bill lies there, or the cards have been thrown in. */
async function playDeal(page, { reload = false, picture = '' } = {}) {
  const { deal } = await record(page), pictured = new Set();
  for (let step = 0; step < 60; step++) {
    const what = await asked(page);
    if ((await record(page)).deal !== deal) return 'thrown';
    if (picture && !pictured.has(what)) {
      pictured.add(what);
      await atRest(page);
      await page.screenshot({ path: `${results}play-${picture}-${what}.png` });
    }
    if (reload) await sameAfterLoading(page, what);
    if (what === 'sheet') return 'bill';
    await ownPress();
    const before = await cardsPlayed(page);
    if (what === 'card') {
      await doubleTap(page, OPEN_CARD);
      await new Promise(done => setTimeout(done, 60));
      assert.equal(await cardsPlayed(page), before + 1, 'a double tap plays one card');
    } else if (what === 'name') {
      await tap(page, '.naming button:not([aria-disabled]):not([role])');
      await ownPress();
      await doubleTap(page, RIGHT);
      await page.waitForFunction(() => !document.querySelector('.naming'));
    } else {
      // Now and then you play, too.
      const { moves } = await record(page);
      await doubleTap(page, moves.length % 3 === 0 && await page.$(RIGHT) ? RIGHT : LEFT);
      await new Promise(done => setTimeout(done, 60));
      assert.ok((await record(page)).moves.length > moves.length, 'a tap answers the question');
    }
  }
  throw new Error('the deal does not end');
}

try {
  await check(`two deals by touch, every double tap one move, and the same page after loading it again (seed ${SEED})`, async () => {
    const { page, wrong } = await openGame(await openContext(browser), { pace: 'normal' });
    let bills = 0;
    for (let deals = 0; bills < 2 && deals < 12; deals++) {
      if (await playDeal(page, { reload: bills === 0, picture: `deal-${deals + 1}` }) === 'thrown') continue;
      bills++;
      const { totals, deal } = await record(page);
      await atRest(page);
      await tap(page, 'dialog[open] .buttons button:first-child');
      await page.waitForSelector('dialog[open].tall', { timeout: 5000 });
      await atRest(page);
      await page.screenshot({ path: `${results}play-deal-${deals + 1}-tricks.png` });
      assert.equal(await page.$$eval('dialog[open] tbody tr', rows => rows.length), 8);
      await ownPress();
      await tap(page, 'dialog[open] .buttons button:last-child');
      await page.waitForFunction(() => !document.querySelector('dialog[open]'));
      const after = await record(page);
      assert.equal(after.deal, deal + 1);
      assert.equal(after.totals.reduce((sum, total) => sum + total, 0), 0, 'what is won and lost adds up to nothing');
      assert.notDeepEqual(after.totals, totals, 'the bill is added');
    }
    assert.equal(bills, 2, 'two deals were played');
    assert.deepEqual(wrong, []);
  });

  await check('a card is pushed up and played in one stroke, and one let go lower falls back', async () => {
    const { page, wrong } = await openGame(await openContext(browser));
    while (await asked(page) !== 'card') { await ownPress(); if (await waitsFor(page) === 'say') await tap(page, LEFT); else if (await waitsFor(page) === 'sheet') await tap(page, 'dialog[open] .buttons button:last-child'); }
    await ownPress();
    const before = await cardsPlayed(page), [x, y] = await at(page, OPEN_CARD);
    const push = async up => { await page.touchscreen.touchStart(x, y); for (let step = 1; step <= 5; step++) await page.touchscreen.touchMove(x, y - up * step / 5); await page.touchscreen.touchEnd(); };
    await push(25);
    assert.equal(await cardsPlayed(page), before);
    assert.equal(await page.$$eval('[data-lifted]', cards => cards.length), 1, 'it stays lifted');
    await push(60);
    assert.equal(await cardsPlayed(page), before + 1);
    assert.deepEqual(wrong, []);
  });

  await check('a deal by keys alone, on a wide screen', async () => {
    const { page, wrong } = await openGame(await openContext(browser), { window: [1280, 720], touch: false });
    for (let step = 0; step < 80 && await asked(page) !== 'sheet'; step++) {
      await ownPress();
      const what = await waitsFor(page);
      if (what === 'card') {
        const before = await cardsPlayed(page);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await page.waitForFunction(count => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.filter(move => move < 32).length > count, { polling: 30, timeout: 5000 }, before);
      } else if (what === 'say') {
        await page.focus(LEFT);
        await page.keyboard.press('Enter');
      }
    }
    assert.equal(await waitsFor(page), 'sheet', 'the bill lies there');
    assert.deepEqual(wrong, []);
  });

  await check('of two windows the one that plays goes on, and the other stops and says so', async () => {
    const context = await openContext(browser), first = await openGame(context), second = await openGame(context);
    await second.page.bringToFront();
    while (await asked(second.page) !== 'sheet' && !await first.page.$('.notice')) {
      await ownPress();
      const what = await waitsFor(second.page);
      if (what === 'card') await doubleTap(second.page, OPEN_CARD);
      else if (what === 'name') { await tap(second.page, '.naming button:not([aria-disabled]):not([role])'); await ownPress(); await tap(second.page, RIGHT); }
      else if (what === 'say') await tap(second.page, LEFT);
    }
    await first.page.bringToFront();
    await first.page.waitForSelector('.notice');
    await first.page.screenshot({ path: `${results}play-two-windows.png` });
    const { moves } = await record(second.page);
    await atRest(first.page);
    await tap(first.page, '.notice button');
    await first.page.waitForFunction(() => document.querySelector('main') && !document.querySelector('.notice'));
    assert.ok((await record(first.page)).moves.length >= moves.length, 'it goes on where the other stopped');
    assert.deepEqual([...first.wrong, ...second.wrong], []);
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the game', `${results}play-report.json`);
}
