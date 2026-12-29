/** The built game under the finger, played in Chrome or, with ENGINE=webkit, in Safari's engine: whole deals in which everything is tapped twice and is
 * one move all the same, and is looked back at from its bill; a slow double tap, and a hasty one after the bill; a card that is pushed up, or slid over; a tap on the table; the keys; two
 * windows; a new evening; and a browser that has kept the evening badly or not at all. What a press has done is read from the saved record, which has
 * every move. The cards come from a seed, another one in each run on GitHub, so that a failure can be played again: SEED=7 node scripts/play-check.mjs */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { RULES } from '../src/lib/settings.js';
import { LINE, LOAD_UPDATE, MENU, NOT_SAVED, OTHER_WINDOW, reviewOf } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { dealOf, isCard, LEFT, middle, NAME, NO, record, RIGHT, waitsFor, YES, yours } from './game-page.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url));
const SEED = Number(process.env.SEED || process.env.GITHUB_RUN_NUMBER || 1);
const { check, openContext, report } = browserChecks();
await mkdir(results, { recursive: true });
const site = await serveSite(), browser = await launchBrowser();
const PHONE = { width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, LAPTOP = { width: 1280, height: 720, deviceScaleFactor: 2, isMobile: false, hasTouch: false };

/** A page of the game in a window of its own, or in one more of this `context`, with dice of its own and at this pace; at first with what is `kept` in
 * the browser's storage, and where that `refuses`, with none. */
async function openGame({ context = null, device = PHONE, pace = 'flott', seed = SEED, kept = null, refuses = false } = {}) {
  const page = await (context ?? await openContext(browser, device)).newPage(), wrong = [];
  page.on('pageerror', error => wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') wrong.push(message.text()); });
  if (!WEBKIT) await page.setViewport(device);
  await beforeLoad(page, ({ seed, pace, kept, refuses }) => {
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
    // The engine's own player, whose moves hang on nothing but the cards; scripts/network-check.mjs plays against the network.
    if (loads === 1) localStorage.setItem('schafkopf.settings.v1', JSON.stringify({ pace, opponent: 'einfach' }));
    if (loads === 1 && kept) localStorage.setItem('schafkopf.table.v1', JSON.stringify(kept));
    if (refuses) Object.defineProperty(globalThis, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
  }, { seed, pace, kept, refuses });
  await page.goto(site.url);
  await page.waitForSelector('main');
  return { page, wrong };
}

const OPEN_CARD = '.hand button:not([aria-disabled])', OPEN_GAME = '.naming button:not([aria-disabled]):not([role])', NEXT = 'dialog[open] .buttons button:last-child';
const wait = ms => new Promise(done => setTimeout(done, ms));
/** Waits until the game waits for you and takes a press, and says for what. */
async function asked(page) {
  await until(page, () => document.querySelector('dialog[open], .naming, footer.wide button, .spot.outline'));
  await ownPress();
  return waitsFor(page);
}
const cardsPlayed = async page => (await record(page)).moves.filter(isCard).length;
const line = page => page.$eval('main > .line', line => line.textContent), sheet = page => page.$eval('dialog[open]', dialog => dialog.innerText);

const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
/** Two taps on one place, as close upon each other as a trembling finger makes them. */
async function doubleTap(page, selector) {
  const place = await middle(page, selector);
  await page.touchscreen.tap(...place);
  await page.touchscreen.tap(...place);
  await wait(60);
}

/** Runs in the page: presses twice what is in the middle of this place, `gap` milliseconds apart as a finger's two taps are heard there, and answers how
 * long the line over a question has run by then. */
async function pressTwice({ selector, gap }) {
  const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect(), at = { clientX: x + width / 2, clientY: y + height / 2 }, from = performance.now();
  const press = () => document.elementFromPoint(at.clientX, at.clientY).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...at }));
  press();
  await new Promise(done => setTimeout(done, Math.max(0, gap - 50)));
  while (performance.now() - from < gap);
  press();
  return document.querySelector('.time')?.getAnimations()[0]?.currentTime ?? null;
}

/** What the others hear and see of you: all but a no to Kontra or Re, which may go by itself. */
const told = async page => yours(await record(page)).filter(({ phase, move }) => move !== NO || phase === 'say');
/** Taps twice on what makes one move, or says one no. */
async function moveOnce(page, selector) {
  const evening = await record(page), before = await told(page), { phase } = dealOf(evening).view(), isQuietNo = selector === LEFT && phase !== 'say';
  if (selector === RIGHT && phase === 'say') await ownPress(true);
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

/** The deals that are over and kept, by their cards. */
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.deals.v1') ?? '[]').map(({ cards }) => cards.join()));
/** Looks back at the deal from its bill, every press a double tap: the second half of the first does nothing in the review, nor that of the last anything on the bill. */
async function review(page) {
  const evening = await record(page), at = () => page.$eval('.strip', strip => Number(strip.getAttribute('aria-valuenow'))), sheet = () => page.$eval('dialog[open]', sheet => sheet.getAttribute('aria-label')), bill = await sheet();
  await doubleTap(page, 'dialog[open] .buttons button:nth-child(2)');
  // Where no KI is on the device it is on offer.
  await until(page, () => document.querySelector('dialog[open] .strip') && document.querySelector('.offer button'), null, 10000);
  await ownPress();
  await page.touchscreen.tap(...await middle(page, '.column'));
  assert.deepEqual([await sheet(), await at()], [reviewOf(evening.deal), 1]);
  // To a step on either side everybody may tap as quickly as he likes.
  if (await page.$eval('.strip', strip => Number(strip.getAttribute('aria-valuemax'))) > 2) { await doubleTap(page, '.step:last-child button'); assert.equal(await at(), 3); }
  await ownPress();
  await doubleTap(page, '.back button');
  await until(page, () => document.querySelector('dialog[open] .price'), null, 5000);
  await wait(100);
  assert.deepEqual([await sheet(), await record(page)], [bill, evening], 'the bill lies there again, and nothing has happened');
  await ownPress();
}

/** Taps twice whatever is asked, until the bill lies there or the cards have been thrown in. Now and then you play, too. */
async function playDeal(page) {
  const { deal } = await record(page);
  for (let step = 0, hasLooked = false; step < 60; step++) {
    const what = await asked(page), evening = await record(page);
    if (evening.deal !== deal) return 'thrown in';
    assert.equal((await kept(page)).includes(evening.cards.join()), what === 'sheet', 'a deal is kept once it is over, and not before');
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
    const { page, wrong } = await openGame();
    await asked(page);
    await doubleTap(page, 'header .menu');
    await ownPress();
    assert.equal(await waitsFor(page), 'sheet', 'the second tap does not close the settings again');
    await tap(page, NEXT);
    await until(page, () => !document.querySelector('dialog[open]'));
    for (let bills = 0, deals = 0; bills < 2; deals++) {
      assert.ok(deals < 14, 'two of fourteen deals are played');
      if (await playDeal(page) !== 'bill') continue;
      bills++;
      await review(page);
      const { totals, deal } = await record(page);
      await doubleTap(page, NEXT);
      const after = await record(page);
      assert.deepEqual([after.deal, yours(after)], [deal + 1, []], 'one deal further, and nothing said in it');
      assert.equal(after.totals.reduce((sum, total) => sum + total, 0), 0, 'what is won and lost adds up to nothing');
      assert.notDeepEqual(after.totals, totals, 'the bill is added');
    }
    assert.deepEqual(wrong, []);
  });

  const EVENING = { format: 1, rules: RULES, deal: 12, seat: 0, totals: [-80, 120, -220, 180], cards: Array.from({ length: 32 }, (_, card) => card), moves: [] };
  // Resi speaks first and plays with the Schellen-Sau, which Sepp has.
  const RESI_PLAYS = { ...EVENING, seat: 3, cards: cards('GU GO H8 S8 E7 E8 GA HO HU HA SU SA E9 EO EK SK EA G7 G10 HK EU E10 H7 H10 S7 S9 SO S10 G8 G9 GK H9') };
  /** The same deal as the engine's own players end it, for you in this seat. */
  const playedOut = seat => {
    const deal = dealOf({ ...RESI_PLAYS, seat });
    while (deal.turn() >= 0) deal.play(deal.plain(.5));
    return { ...RESI_PLAYS, seat, moves: deal.record().moves };
  };

  await check('the second half of a double tap, however slow, answers no question that came with the first', async () => {
    for (const gap of [20, 200, 340, 380]) {
      const { page, wrong } = await openGame({ kept: { ...RESI_PLAYS, moves: [YES, NO, NO, NO, NAME + 2] } });
      assert.equal(await asked(page), 'say');
      const run = await page.evaluate(pressTwice, { selector: LEFT, gap }), evening = await record(page);
      assert.deepEqual([yours(evening).map(({ phase, move }) => [phase, move]).slice(1), await waitsFor(page), await line(page)], [[['kontra', NO]], 'say', LINE.stillKontra], `${gap} ms apart`);
      assert.ok(run !== null && run < gap + 60, `the line over the second question begins anew, and has not run for ${run} ms`);
      assert.deepEqual(wrong, []);
    }
  });

  await check('a single tap counts as soon as the buttons are there', async () => {
    const { page, wrong } = await openGame({ kept: RESI_PLAYS });
    await page.evaluate(async selector => {
      while (!document.querySelector(selector)) await new Promise(requestAnimationFrame);
      await new Promise(done => setTimeout(done, 100));
      document.querySelector(selector).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    }, `footer.wide ${LEFT.replace('footer ', '')}`);
    assert.deepEqual(yours(await record(page)), [{ phase: 'say', move: NO }]);
    assert.deepEqual(wrong, []);
  });

  await check('whoever taps on after the bill has not said that he plays', async () => {
    const { page, wrong } = await openGame({ kept: playedOut(1) });
    assert.equal(await asked(page), 'sheet');
    const hit = await page.evaluate(async selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect(), at = { clientX: x + width / 2, clientY: y + height / 2 }, hit = [];
      for (const from = performance.now(); performance.now() - from < 1300; await new Promise(done => setTimeout(done, 420))) {
        const under = document.elementFromPoint(at.clientX, at.clientY);
        hit.push(under.closest('footer .right') !== null);
        under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...at }));
      }
      return hit;
    }, NEXT);
    assert.ok(hit.includes(true), 'the button came under the finger');
    const evening = await record(page);
    assert.deepEqual([evening.deal, yours(evening)], [EVENING.deal + 1, []]);
    await ownPress(true);
    await tap(page, RIGHT);
    assert.deepEqual(yours(await record(page)), [{ phase: 'say', move: YES }], 'and then it is taken');
    assert.deepEqual(wrong, []);
  });

  // The driver of Safari's engine has no finger that moves, and on a Mac the Tab key goes past buttons.
  if (!WEBKIT) await check('a card pushed up goes in one stroke, one let go lower falls back, and a finger that slides lifts the next', async () => {
    const { page, wrong } = await openGame();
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
    const { page, wrong } = await openGame({ pace: 'ruhig' });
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

  if (!WEBKIT) await check('a deal by keys alone, on a wide screen', async () => {
    const { page, wrong } = await openGame({ device: LAPTOP });
    for (let step = 0, what = await asked(page); step < 80 && what !== 'sheet'; step++, what = await asked(page)) {
      if (what === 'card') {
        const before = await cardsPlayed(page);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await until(page, count => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.filter(move => move < 32).length > count, before, 5000);
      } else if (what === 'say') {
        // At the start over the two buttons of the bar, and later from the hand, to which the focus goes with every answer.
        for (let tabs = step ? 2 : 4; !await page.$eval(LEFT, button => button === document.activeElement); tabs--) {
          assert.ok(tabs > 0, 'the button is too many stops away');
          await page.keyboard.press('Tab');
        }
        await page.keyboard.press('Enter');
      }
    }
    assert.equal(await waitsFor(page), 'sheet', 'the bill lies there');
    assert.deepEqual(wrong, []);
  });

  if (!WEBKIT) await check('a number held down lifts its card, and pressed once more plays it', async () => {
    const { page, wrong } = await openGame({ device: LAPTOP, kept: { ...EVENING, seat: 0, cards: RESI_PLAYS.cards, moves: [YES, NO, NO, NO, NAME + 2] } });
    for (let what = await asked(page); what !== 'card'; what = await asked(page)) await page.click(LEFT);
    for (let press = 0; press < 5; press++) await page.keyboard.down('3');
    await page.keyboard.up('3');
    const yourCards = async () => yours(await record(page)).filter(({ phase }) => phase === 'play').length;
    assert.deepEqual([await yourCards(), await page.$$eval('.hand button', cards => cards.findIndex(card => card.matches('[data-lifted]')))], [0, 2]);
    await page.keyboard.press('3');
    assert.equal(await yourCards(), 1);
    assert.deepEqual(wrong, []);
  });

  await check('of two windows the one that plays goes on, and the other stops and says so', async () => {
    const context = await openContext(browser, PHONE), first = await openGame({ context }), second = await openGame({ context });
    /** Makes the move that the game waits for in this window. */
    const playOn = async ({ page }) => {
      const what = await asked(page);
      if (what === 'card') await doubleTap(page, OPEN_CARD);
      else if (what === 'name') { await tap(page, OPEN_GAME); await ownPress(); await tap(page, RIGHT); }
      else await tap(page, what === 'sheet' ? NEXT : LEFT);
      await wait(100);
    };
    /** Plays in one window until the other has heard of it, and on to where the game waits. */
    const playUntilHeard = async (one, other) => {
      const { page } = one;
      await page.bringToFront();
      for (let step = 0; step < 30 && !await other.page.$('.notice'); step++) await playOn(one);
      await asked(page);
      await other.page.bringToFront();
      await other.page.waitForSelector('.notice', { timeout: 5000 });
      await atRest(other.page);
    };
    await playUntilHeard(second, first);
    await first.page.screenshot({ path: `${results}play-two-windows.png` });
    for (const [one, other] of [[first, second], [second, first]]) {
      await one.page.bringToFront();
      const before = await record(one.page);
      await tap(one.page, '.notice button');
      await other.page.bringToFront();
      await other.page.waitForSelector('.notice', { timeout: 5000 });
      assert.equal(await other.page.$eval('.notice p', words => words.textContent), OTHER_WINDOW);
      // Both have the same record, and the one that takes the game over may just be loading again.
      assert.deepEqual(await record(other.page), before, 'the other one stops before it has made a move');
      await one.page.bringToFront();
      await until(one.page, () => document.querySelector('main') && !document.querySelector('.notice'));
      await playOn(one);
      const after = await record(one.page);
      assert.ok(after.deal > before.deal || after.moves.length > before.moves.length, 'and the game goes on here');
      if (after.deal === before.deal) assert.deepEqual(after.moves.slice(0, before.moves.length), before.moves);
    }
    assert.deepEqual([...first.wrong, ...second.wrong], []);
  });

  const openSettings = async page => { await tap(page, 'header .menu'); await page.waitForSelector('dialog[open]'); await atRest(page); };

  await check('what is set in one window holds in the other', async () => {
    const context = await openContext(browser, PHONE), first = await openGame({ context }), second = await openGame({ context });
    const paces = page => page.$$eval('.paces button', buttons => buttons.map(button => button.getAttribute('aria-pressed')));
    for (const { page } of [first, second]) { await page.bringToFront(); await asked(page); await openSettings(page); }
    assert.deepEqual(await paces(second.page), ['false', 'false', 'true']);
    await first.page.bringToFront();
    await tap(first.page, '.paces button');
    await second.page.bringToFront();
    await until(second.page, () => document.querySelector('.paces button').getAttribute('aria-pressed') === 'true', null, 5000);
    assert.deepEqual(await paces(second.page), ['true', 'false', 'false']);
    assert.deepEqual([...first.wrong, ...second.wrong], []);
  });

  await check('a new evening begins once it is asked for twice, at nought and with other cards', async () => {
    const { page, wrong } = await openGame({ kept: RESI_PLAYS });
    await asked(page);
    await openSettings(page);
    const before = await record(page), [first, last] = ['.pair button:first-child', '.pair button:last-child'];
    await doubleTap(page, first);
    assert.deepEqual([await record(page), await page.$$eval('.pair button', buttons => buttons.length)], [before, 2], 'the first press only asks');
    await ownPress();
    await tap(page, last);
    await until(page, () => !document.querySelector('dialog[open]'));
    const after = await record(page);
    assert.deepEqual([after.deal, after.seat, after.totals, after.moves], [1, 0, [0, 0, 0, 0], []]);
    assert.notDeepEqual(after.cards, before.cards);
    assert.equal(await asked(page), 'say', 'and goes on');
    assert.deepEqual(wrong, []);
  });

  await check('a page that the browser kept while another was shown goes on with the evening as it stands by now', async () => {
    const { page, wrong } = await openGame({ kept: RESI_PLAYS });
    await asked(page);
    await tap(page, LEFT);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    const { moves, ...evening } = await record(page);
    await wait(1500);
    assert.deepEqual((await record(page)).moves, moves, 'nobody plays on in a page that was left');
    const later = playedOut(3);
    await page.evaluate(text => localStorage.setItem('schafkopf.table.v1', text), JSON.stringify({ ...evening, moves: later.moves }));
    await Promise.all([page.waitForNavigation(), page.evaluate(() => { setTimeout(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); })]);
    assert.equal(await asked(page), 'sheet', 'the bill of the deal that was played out elsewhere');
    assert.deepEqual(wrong, []);
  });

  await check('an evening whose moves cannot be read is dealt anew, and keeps its points', async () => {
    const { page, wrong } = await openGame({ kept: { ...EVENING, moves: [99] } });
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
    const kept = { ...EVENING, format: 2, cards: 'in another way' }, { page, wrong } = await openGame({ kept });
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
    const { page, wrong } = await openGame({ refuses: true });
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
