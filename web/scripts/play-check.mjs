/** The built game under the finger, played in Chrome: whole deals in which everything is tapped twice and is one move all the same; a card that is
 * pushed up, or slid over; a tap on the table; the keys; two windows; and a browser that has kept the evening badly or not at all. What a press has
 * done is read from the saved record, which has every move. The cards come from a seed, another one in each run on GitHub, so that a failure can be
 * played again: SEED=7 node scripts/play-check.mjs */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { RULES } from '../src/lib/settings.js';
import { LINE, LOAD_UPDATE, MENU, NOT_SAVED } from '../src/lib/words.de.js';
import { atRest, browserChecks, launchChrome, ownPress } from './browser-harness.mjs';
import { dealOf, isCard, LEFT, middle, NO, record, RIGHT, waitsFor, yours } from './game-page.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url));
const SEED = Number(process.env.SEED || process.env.GITHUB_RUN_NUMBER || 1);
const { check, openContext, report } = browserChecks();
await mkdir(results, { recursive: true });
const site = await serveSite(), browser = await launchChrome();

/** A page of the game in a phone's window, with dice of its own and at this pace; at first with what is `kept` in the browser's storage, and where that
 * `refuses`, with none. */
async function openGame(context, { pace = 'flott', seed = SEED, window = [390, 664], touch = true, kept = null, refuses = false } = {}) {
  const page = await context.newPage(), wrong = [];
  page.on('pageerror', error => wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') wrong.push(message.text()); });
  await page.setViewport({ width: window[0], height: window[1], deviceScaleFactor: 2, isMobile: touch, hasTouch: touch });
  await page.evaluateOnNewDocument((seed, pace, kept, refuses) => {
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
    if (loads === 1) localStorage.setItem('schafkopf.settings.v1', JSON.stringify({ pace }));
    if (loads === 1 && kept) localStorage.setItem('schafkopf.table.v1', JSON.stringify(kept));
    if (refuses) Object.defineProperty(globalThis, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
  }, seed, pace, kept, refuses);
  await page.goto(site.url);
  await page.waitForSelector('main');
  return { page, wrong };
}

const OPEN_CARD = '.hand button:not([aria-disabled])', OPEN_GAME = '.naming button:not([aria-disabled]):not([role])', NEXT = 'dialog[open] .buttons button:last-child';
const wait = ms => new Promise(done => setTimeout(done, ms));
/** Waits until the game waits for you and takes a press, and says for what. */
async function asked(page) {
  await page.waitForFunction(() => document.querySelector('dialog[open], .naming, footer.wide button, .spot.outline'), { timeout: 60000, polling: 50 });
  await ownPress();
  return waitsFor(page);
}
const cardsPlayed = async page => (await record(page)).moves.filter(isCard).length;

const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
/** Two taps on one place, as close upon each other as a trembling finger makes them. */
async function doubleTap(page, selector) {
  const place = await middle(page, selector);
  await page.touchscreen.tap(...place);
  await page.touchscreen.tap(...place);
  await wait(60);
}

/** What the others hear and see of you: all but a no to Kontra or Re, which may go by itself. */
const told = async page => yours(await record(page)).filter(({ phase, move }) => move !== NO || phase === 'say');
/** Taps twice on what makes one move, or says one no. */
async function moveOnce(page, selector) {
  const evening = await record(page), before = await told(page), { phase } = dealOf(evening).view(), isQuietNo = selector === LEFT && phase !== 'say';
  if (selector === RIGHT && !evening.moves.length) await ownPress(true);
  await doubleTap(page, selector);
  assert.equal((await record(page)).deal, evening.deal);
  const after = await told(page), what = `a double tap on ${selector}, asked for ${phase}`;
  assert.deepEqual(after.slice(0, before.length), before);
  assert.equal(after.length - before.length, isQuietNo ? 0 : 1, `${what}, has made ${JSON.stringify(after.slice(before.length))}`);
  // Before the lead a no brings the first card at once, and with it the same question once more, which the second tap does not answer.
  if (isQuietNo) assert.equal(yours(await record(page)).length - yours(evening).length, 1, `${what}, has answered it, and nothing else`);
}
/** Looks at the last trick with a double tap, and goes back. */
async function lookBack(page) {
  await doubleTap(page, LEFT);
  assert.equal(await page.$$eval('.lying', cards => cards.length), 4, 'the last trick lies there, and not only for a moment');
  await ownPress();
  await tap(page, LEFT);
  await ownPress();
}

/** Taps twice whatever is asked, until the bill lies there or the cards have been thrown in. Now and then you play, too. */
async function playDeal(page) {
  const { deal } = await record(page);
  for (let step = 0, hasLooked = false; step < 60; step++) {
    const what = await asked(page), evening = await record(page);
    if (evening.deal !== deal) return 'thrown in';
    if (what === 'sheet') return 'bill';
    if (what === 'say') {
      await moveOnce(page, evening.moves.length % 3 === 0 ? RIGHT : LEFT);
    } else if (what === 'name') {
      await doubleTap(page, OPEN_GAME);
      assert.equal(await page.$eval(OPEN_GAME, game => game.getAttribute('aria-pressed')), 'true', 'a game tapped twice stays picked');
      await ownPress();
      await moveOnce(page, RIGHT);
    } else {
      if (!hasLooked && await page.$(LEFT)) {
        await lookBack(page);
        hasLooked = true;
      }
      await moveOnce(page, OPEN_CARD);
    }
  }
  throw new Error('the deal does not end');
}

try {
  await check(`two deals by touch, in which everything is tapped twice (seed ${SEED})`, async () => {
    const { page, wrong } = await openGame(await openContext(browser));
    await asked(page);
    await doubleTap(page, 'header .menu');
    await ownPress();
    assert.equal(await waitsFor(page), 'sheet', 'the second tap does not close the settings again');
    await tap(page, NEXT);
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    for (let bills = 0, deals = 0; bills < 2; deals++) {
      assert.ok(deals < 14, 'two of fourteen deals are played');
      if (await playDeal(page) !== 'bill') continue;
      bills++;
      const { totals, deal } = await record(page);
      await doubleTap(page, NEXT);
      const after = await record(page);
      assert.deepEqual([after.deal, yours(after)], [deal + 1, []], 'one deal further, and nothing said in it');
      assert.equal(after.totals.reduce((sum, total) => sum + total, 0), 0, 'what is won and lost adds up to nothing');
      assert.notDeepEqual(after.totals, totals, 'the bill is added');
    }
    assert.deepEqual(wrong, []);
  });

  await check('a card pushed up goes in one stroke, one let go lower falls back, and a finger that slides lifts the next', async () => {
    const { page, wrong } = await openGame(await openContext(browser));
    for (let what = await asked(page); what !== 'card'; what = await asked(page)) await tap(page, what === 'sheet' ? NEXT : LEFT);
    const before = await cardsPlayed(page), [x, y] = await middle(page, OPEN_CARD), lifted = () => page.$$eval('[data-lifted]', cards => cards.map(card => card.getAttribute('aria-label')));
    const push = async (across, up) => {
      const steps = Math.max(5, Math.ceil(Math.abs(across) / 15));
      await page.touchscreen.touchStart(x, y);
      for (let step = 1; step <= steps; step++) await page.touchscreen.touchMove(x + across * step / steps, y - up * step / steps);
      await page.touchscreen.touchEnd();
      await wait(60);
    };
    await push(0, 25);
    const first = await lifted();
    assert.deepEqual([await cardsPlayed(page), first.length], [before, 1], 'it stays lifted, and is not played');
    const open = await page.$$eval(OPEN_CARD, cards => cards.map(card => { const box = card.getBoundingClientRect(); return [box.x + box.width / 2, card.getAttribute('aria-label')]; }));
    // Level, and rising by 20 degrees as a thumb does that turns.
    for (const [at, name] of open.length > 1 ? [open[1], open.at(-1)] : []) for (const rise of [0, .36]) {
      await push(at - x, (at - x) * rise);
      assert.equal(await cardsPlayed(page), before);
      assert.deepEqual(await lifted(), [name], `the card that the finger came to is lifted, ${rise ? 'rising' : 'level'}`);
    }
    await push(0, 60);
    assert.equal(await cardsPlayed(page), before + 1);
    assert.deepEqual(wrong, []);
  });

  await check('a tap on the table ends the pause, a double one no other, and it answers nothing', async () => {
    const { page, wrong } = await openGame(await openContext(browser), { pace: 'ruhig' });
    await asked(page);
    const tapTable = async () => {
      const [x, y] = await middle(page, '.table');
      for (let taps = 0; taps < 2; taps++) await page.touchscreen.tap(x, y + 40);
      await ownPress();
    };
    const { moves } = await record(page);
    await tapTable();
    assert.deepEqual((await record(page)).moves, moves, 'a question stays');
    await tap(page, LEFT);
    const from = Date.now();
    for (let word = 1; word <= 3; word++) {
      await tapTable();
      assert.equal((await record(page)).moves.length, moves.length + 1 + word, 'one word of the others for each double tap');
    }
    assert.ok(Date.now() - from < 4000, 'sooner than they come by themselves');
    assert.deepEqual(wrong, []);
  });

  await check('a deal by keys alone, on a wide screen', async () => {
    const { page, wrong } = await openGame(await openContext(browser), { window: [1280, 720], touch: false });
    for (let step = 0, what = await asked(page); step < 80 && what !== 'sheet'; step++, what = await asked(page)) {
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
    /** Plays in one window until the other has heard of it, and on to where the game waits. */
    const playUntilHeard = async ({ page }, other) => {
      await page.bringToFront();
      for (let step = 0; step < 30 && !await other.page.$('.notice'); step++) {
        const what = await asked(page);
        if (what === 'card') await doubleTap(page, OPEN_CARD);
        else if (what === 'name') { await tap(page, OPEN_GAME); await ownPress(); await tap(page, RIGHT); }
        else await tap(page, what === 'sheet' ? NEXT : LEFT);
        await wait(100);
      }
      await asked(page);
      await other.page.bringToFront();
      await other.page.waitForSelector('.notice', { timeout: 5000 });
      await atRest(other.page);
    };
    await playUntilHeard(second, first);
    await first.page.screenshot({ path: `${results}play-two-windows.png` });
    const { deal, moves } = await record(second.page);
    await tap(first.page, '.notice button');
    await first.page.waitForFunction(() => document.querySelector('main') && !document.querySelector('.notice'));
    const again = await record(first.page);
    assert.deepEqual([again.deal, again.moves.slice(0, moves.length)], [deal, moves], 'it goes on where the other one stood');
    await playUntilHeard(first, second);
    assert.deepEqual([...first.wrong, ...second.wrong], []);
  });

  const EVENING = { format: 1, rules: RULES, deal: 12, seat: 0, totals: [-80, 120, -220, 180], cards: Array.from({ length: 32 }, (_, card) => card), moves: [] };
  const line = page => page.$eval('main > .line', line => line.textContent), sheet = page => page.$eval('dialog[open]', dialog => dialog.innerText);
  const openSettings = async page => { await tap(page, 'header .menu'); await page.waitForSelector('dialog[open]'); await atRest(page); };

  await check('an evening whose moves cannot be read is dealt anew, and keeps its points', async () => {
    const { page, wrong } = await openGame(await openContext(browser), { kept: { ...EVENING, moves: [99] } });
    assert.equal(await asked(page), 'say');
    assert.equal(await line(page), LINE.anew);
    await page.screenshot({ path: `${results}play-dealt-anew.png` });
    const { deal, totals, moves, cards } = await record(page);
    assert.deepEqual([deal, totals, moves], [EVENING.deal, EVENING.totals, []]);
    assert.notDeepEqual(cards, EVENING.cards);
    await tap(page, LEFT);
    assert.notEqual(await line(page), LINE.anew, 'once you have spoken it is said no more');
    assert.deepEqual(wrong, []);
  });

  await check('what a newer version has kept stays as it is, and the page asks for that version', async () => {
    const kept = { ...EVENING, format: 2, cards: 'in another way' }, { page, wrong } = await openGame(await openContext(browser), { kept });
    await asked(page);
    await tap(page, LEFT);
    assert.equal(await page.$eval('header .menu', menu => menu.getAttribute('aria-label')), MENU(true));
    await openSettings(page);
    await page.screenshot({ path: `${results}play-newer.png` });
    for (const words of [LOAD_UPDATE, NOT_SAVED]) assert.ok((await sheet(page)).includes(words), words);
    assert.deepEqual(await record(page), kept);
    assert.deepEqual(wrong, []);
  });

  await check('a browser that keeps nothing is played in all the same, and the settings say so', async () => {
    const { page, wrong } = await openGame(await openContext(browser), { refuses: true });
    assert.equal(await asked(page), 'say');
    await tap(page, LEFT);
    await page.waitForSelector('[data-place="1"] .bubble', { timeout: 5000 });
    await openSettings(page);
    await page.screenshot({ path: `${results}play-unsaved.png` });
    assert.ok((await sheet(page)).includes(NOT_SAVED));
    assert.deepEqual(wrong, []);
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the game', `${results}play-report.json`);
}
