/** Tips in the built game, in Chrome, given by the network that it has. For every kind of decision, in both phones and on its side, a tip is what the strong
 * opponent would do there, and neither plays nor lifts anything; the time for Kontra stands while you look at one; the others move no later for it; and the
 * red button that comes where "Tipp" was takes no press at first, nor does what comes where somebody taps on the table. Where the network was measured to err
 * too often there is no tip. Help is offered in the first three deals, chosen in its sheet, and loads the network for whoever plays against simple opponents.
 * The pictures are written to test-results/tips. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { brokenBy, customsIn } from '../src/lib/customs.js';
import { errsTooOften, worseIn } from '../src/lib/measured.js';
import { strong as strongBy } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import { GUIDE, HELP, HELP_OFFER, KI, LINE, MORE, noTip, TIP, tipFor } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until } from './browser-harness.mjs';
import { cardButton, dealOf, gameButton, isCard, KONTRA, LEFT, middle, NAME, NO, record, RIGHT, YES } from './game-page.mjs';
import { POSITIONS } from './help-positions.mjs';
import { prepared } from './measure-help.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}tips/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
/** What the server does with the network: holds it until `goOn`, or refuses it. */
let held = null, lost = false;
const site = await serveSite({ async intercept(name) {
  if (name !== FILES.network.url) return undefined;
  await held?.promise;
  return lost ? { status: 503 } : undefined;
} });
const browser = await launchBrowser(), network = await networkInNode(), strong = strongBy(network), { signal } = new AbortController();
const strongMove = evening => { const deal = dealOf(evening); return strong(deal, signal).finally(() => deal.free()); };
/** Whether that is no tip because the network was measured to err too often there, or nobody could tell. */
const isHeldBack = (evening, move) => { const deal = dealOf(evening), view = deal.view(), breaks = brokenBy(customsIn(view, deal.question()), move); deal.free(); return errsTooOften(breaks, worseIn('network'), view); };

// ---- The deals: the hands by seat, from the one who speaks first, your seat, and what has been said and played.
const PHONE = [390, 664], SIZES = [[320, 568], PHONE, [568, 268]], LAPTOP = [1280, 720];
const eveningOf = ({ seat, hands, moves = [] }) => ({ format: 1, rules: RULES, deal: 12, seat, totals: [-80, 120, -220, 180], cards: cards(hands.join(' ')), moves });
/** The evening some moves later, as soon as the game is where `isThere` wants it: everybody has moved as the engine's own player, who says no Kontra. */
function onTo(evening, isThere) {
  const deal = dealOf(evening);
  try {
    for (let step = 0; step < 60; step++) {
      if (isThere(deal.view(), deal)) return { ...evening, moves: deal.record().moves };
      deal.play(deal.plain(.5));
    }
  } finally { deal.free(); }
  throw new Error('the deal never comes there');
}
const RUFSPIEL = { seat: 0, hands: ['HK H10 HA S8 EU EO GA SO', 'G8 H9 SK S10 E8 EA H7 SU', 'E7 E9 EK S7 E10 G10 H8 HO', 'G9 GU GO SA G7 GK HU S9'] };
const SOLO = { seat: 1, hands: ['EA G8 GU S9 EU HU S7 SA', 'EO EK G10 HO E8 E9 GO GA', 'H9 HA SO S10 E7 H7 S8 SK', 'G7 H8 HK H10 E10 G9 GK SU'] };
// Resi speaks first and plays with the Schellen-Sau, which Sepp has.
const RESI = { seat: 3, hands: ['GU GO H8 S8 E7 E8 GA HO', 'HU HA SU SA E9 EO EK SK', 'EA G7 G10 HK EU E10 H7 H10', 'S7 S9 SO S10 G8 G9 GK H9'] }, RESI_PLAYS = [YES, NO, NO, NO, NAME + 2];
/** What is asked of you, each once. */
const ASKED = {
  say: eveningOf(RUFSPIEL),
  name: eveningOf({ ...RUFSPIEL, moves: [YES, NO, NO, NO] }),
  kontra: eveningOf({ ...RESI, moves: RESI_PLAYS }),
  re: eveningOf({ ...RUFSPIEL, moves: [YES, NO, NO, NO, NAME + 2, NO, NO, KONTRA] }),
  tout: onTo(eveningOf({ ...SOLO, moves: [YES, YES, YES, YES, NO, NO, NO, NAME + 9, KONTRA] }), ({ phase }, deal) => phase === 'tout' && deal.turn() === 0),
  card: onTo(eveningOf({ ...RESI, moves: RESI_PLAYS }), ({ phase, last }, deal) => phase === 'play' && last && deal.turn() === 0 && deal.choices().length > 2),
};
/** You have named your game, and somebody says Kontra a moment later. */
const NAMED = onTo(eveningOf({ seat: 0, hands: ['G8 G9 GU H9 GO HU HA SA', 'E9 EK HK S8 EU G7 G10 SK', 'E8 GK GA S9 E10 EA H7 SU', 'E7 EO H10 S7 H8 HO SO S10'] }), ({ game }) => game);
/** Nobody plays, if you do not either. */
const THROWN = eveningOf({ seat: 1, hands: ['E9 GO H9 S7 E7 EA GU H7', 'G9 GA S8 S10 EO G7 HO HA', 'EU G8 HU SA E10 G10 H8 HK', 'GK S9 SU SK E8 EK H10 SO'] });

// ---- The page.
/** Runs in the page ahead of the game. It puts the evening and the settings where the game looks for them, once, with `isCutOff` as after a page that was closed
 * while the large network got ready, and notes when each move is kept. The page is one that nobody sees until comeBack(), so that nobody moves before the
 * network is there. */
function prepare({ evening, settings, isCutOff }) {
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    if (isCutOff) localStorage.setItem('schafkopf.starting.v1', 'yes');
    if (evening) localStorage.setItem('schafkopf.table.v1', JSON.stringify(evening));
    localStorage.setItem('schafkopf.settings.v1', JSON.stringify(settings));
  }
  window.kept = [];
  const { setItem } = Storage.prototype;
  Storage.prototype.setItem = function set(key, text) {
    if (key === 'schafkopf.table.v1') { const { deal, moves } = JSON.parse(text); window.kept.push({ at: performance.now(), deal, count: moves.length }); }
    return setItem.call(this, key, text);
  };
  let isHidden = true;
  Object.defineProperty(document, 'hidden', { get: () => isHidden });
  window.comeBack = () => { isHidden = false; document.dispatchEvent(new Event('visibilitychange')); };
}
async function open(evening, settings, { size = PHONE, context = null, isReady = settings.opponent !== 'einfach' || (settings.tips ?? 'aus') !== 'aus', isAway = false, isCutOff = false } = {}) {
  const page = await (context ?? await openContext(browser)).newPage(), isPhone = size !== LAPTOP;
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.wrong.push(message.text()); });
  await page.setViewport({ width: size[0], height: size[1], deviceScaleFactor: 2, isMobile: isPhone, hasTouch: isPhone });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await beforeLoad(page, prepare, { evening, settings: { pace: 'flott', twice: true, opponent: 'klein', offered: 3, offeredIn: null, ...settings }, isCutOff });
  await page.goto(site.url);
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  if (isReady) await page.waitForSelector('main[data-network="ready"]', { timeout: 60000 });
  if (!isAway) await page.evaluate(() => window.comeBack());
  return page;
}
const ASK = '.ask button', FLAG = '.flag:not(.share)', DONE = 'dialog[open] .buttons button:last-child';
const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
const words = (page, selector) => page.$eval(selector, element => element.textContent.trim()), line = page => words(page, 'main > .line');
const networkOf = page => page.$eval('main', main => main.dataset.network), count = (page, selector) => page.$$eval(selector, all => all.length), settingsOf = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.settings.v1')));
/** Until the button for a tip says this. */
const says = (page, wanted) => until(page, wanted => document.querySelector('.ask button')?.textContent.trim() === wanted, wanted, 10000);
/** Until there is something to ask for, and a press is one of its own. */
async function mayAsk(page) {
  await until(page, () => document.querySelector('.ask button:not([aria-disabled])'), null, 20000);
  await ownPress();
}
/** With a double tap, whose second half falls on what lies under that button, on a phone on its side the red one, and may answer nothing there. */
async function closeSheet(page) {
  await ownPress();
  const place = await middle(page, DONE);
  for (let times = 2; times > 0; times--) await page.touchscreen.tap(...place);
  await until(page, () => !document.querySelector('dialog[open]'));
  await ownPress();
}
/** Through the settings to the sheet for help. */
async function openHelp(page) {
  await ownPress();
  await tap(page, 'header .menu');
  await page.waitForSelector('dialog[open] .help button');
  await ownPress();
  await tap(page, 'dialog[open] .help button');
  await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
  await ownPress();
}
const NEVER = 'dialog[open] .when button:first-child', ON_REQUEST = 'dialog[open] .when button:nth-child(2)';
/** Where on the screen this move is made. */
const placeOf = (move, what) => (isCard(move) ? cardButton(move) : move === NO ? LEFT : what === 'name' ? gameButton(move - NAME) : RIGHT);

try {
  for (const size of SIZES) await check(`a tip for everything that can be asked, at ${size.join(' x ')}: it is the strong opponent's move, and nothing is played or lifted by it`, async () => {
    const context = await openContext(browser), without = [];
    for (const [what, evening] of Object.entries(ASKED)) {
      const page = await open(evening, { tips: 'wunsch', shares: true }, { size, context });
      await mayAsk(page);
      assert.deepEqual([await words(page, ASK), await count(page, '.flag')], [TIP, 0], what);
      const before = await record(page), move = await strongMove(before), place = placeOf(move, what);
      await tap(page, ASK);
      if (isHeldBack(before, move)) {
        await until(page, words => document.querySelector('main > .line').textContent === words, noTip({ missing: 'weak', part: 1 }), 10000);
        assert.deepEqual([await count(page, '.flag'), await record(page), page.wrong], [0, before, []], what);
        without.push(what);
        await page.close();
        continue;
      }
      await says(page, MORE);
      assert.equal(await count(page, `${place} ${FLAG}`), 1, `${what}: the flag is on ${place}`);
      assert.equal(await count(page, FLAG), what === 'name' && move >= NAME + 13 ? 2 : 1, what);
      await atRest(page);
      await page.screenshot({ path: `${pictures}${what}-${size.join('x')}.png` });
      await ownPress();
      await tap(page, ASK);
      await page.waitForSelector('dialog[open]');
      assert.ok((await page.$eval('dialog[open]', sheet => sheet.getAttribute('aria-label'))).startsWith(tipFor('')), what);
      await atRest(page);
      await page.screenshot({ path: `${pictures}${what}-more-${size.join('x')}.png` });
      await closeSheet(page);
      assert.deepEqual([await record(page), await count(page, '[data-lifted]')], [{ ...before, tipped: true }, 0], `${what}: all is as it was, but for the note that there was a tip`);
      // And the tip can be taken.
      if (move === YES) await ownPress(true);
      await tap(page, place);
      if (isCard(move)) { await ownPress(); await tap(page, place); }
      if (what === 'name') { await ownPress(); await tap(page, RIGHT); }
      await until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, before.moves.length, 5000);
      assert.deepEqual((await record(page)).moves.slice(0, before.moves.length + 1), [...before.moves, move], what);
      assert.deepEqual(page.wrong, [], what);
      await page.close();
    }
    // A Re and a late Tout come up so seldom that perhaps nobody could tell of a network how good its answer is.
    assert.deepEqual(without.filter(what => !['re', 'tout'].includes(what)), []);
  });

  await check('the time for Kontra stands from the press to the answer, and with "immer" it begins as the tip is there', async () => {
    const left = page => page.$eval('.time', line => Math.round(line.getBoundingClientRect().width)), context = await openContext(browser);
    const isAnswered = (page, { moves }) => until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, moves.length, 8000);
    const asks = await open(ASKED.kontra, { tips: 'wunsch' }, { context });
    await mayAsk(asks);
    const whole = await left(asks), asked = await record(asks);
    await wait(1000);
    assert.ok(await left(asks) < whole, 'it runs until you ask');
    await tap(asks, ASK);
    await says(asks, MORE);
    const stood = await left(asks);
    await wait(7000);
    assert.deepEqual([await left(asks), (await record(asks)).moves, await line(asks)], [stood, asked.moves, LINE.kontra], 'longer than there is time for an answer');
    await tap(asks, LEFT);
    await isAnswered(asks, asked);
    assert.deepEqual(asks.wrong, []);
    // Of two windows only one plays.
    await asks.close();
    const always = await open(ASKED.kontra, { tips: 'immer' }, { context, isAway: true });
    // How long the line has run in the first frame that shows the tip.
    const ran = await always.evaluate(flag => new Promise(done => {
      const look = () => { const time = document.querySelector('.time'); if (time && document.querySelector(flag)) done(time.getAnimations()[0].currentTime); else requestAnimationFrame(look); };
      look();
      window.comeBack();
    }), FLAG);
    assert.ok(ran < 100, `the line has run for ${ran} ms`);
    const begun = await left(always), before = await record(always);
    await wait(1000);
    assert.ok(await left(always) < begun, 'and is not stopped by a tip that came by itself');
    await isAnswered(always, before);
    assert.equal((await record(always)).moves[before.moves.length], NO, 'silence is a no');
    assert.deepEqual(always.wrong, []);
  });

  await check('a tap for a tip that comes as a Kontra does answers nothing, and the next one does', async () => {
    const page = await open(NAMED, { tips: 'wunsch', pace: 'normal' }), doubled = async () => (await record(page)).moves.filter(move => move === KONTRA).length;
    await page.waitForSelector(`footer ${ASK}`);
    const hit = await page.evaluate(async selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect(), at = { clientX: x + width / 2, clientY: y + height / 2 };
      while (!document.querySelector('footer.wide .right button')) await new Promise(requestAnimationFrame);
      const button = document.elementFromPoint(at.clientX, at.clientY).closest('button');
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...at }));
      return button.classList.contains('costs');
    }, `footer ${ASK}`);
    assert.equal(hit, true, 'the red button is where "Tipp" was');
    await wait(200);
    assert.deepEqual([await doubled(), await line(page)], [1, LINE.re]);
    await ownPress();
    await tap(page, RIGHT);
    await until(page, () => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.filter(move => move === 57).length === 2, null, 5000);
    assert.deepEqual(page.wrong, []);
  });

  await check('whoever taps on the table to get on does not press what comes there with the last word of the others, and after a moment he can', async () => {
    const context = await openContext(browser), first = await open(eveningOf(RESI), { tips: 'wunsch' }, { context });
    await mayAsk(first);
    const [x, y] = await middle(first, ASK);
    await first.close();
    for (const [tips, gap] of [['aus', 380], ['aus', 500], ['aus', 700], ['wunsch', 380], ['wunsch', 500], ['wunsch', 700]]) {
      const page = await open(eveningOf(RESI), { tips, pace: 'ruhig', offered: 0 }, { context });
      // At the same place again and again, until the button has come there and is hit.
      const taps = await page.evaluate(async ({ x, y, gap }) => {
        for (let taps = 1; taps < 60; taps++) {
          const under = document.elementFromPoint(x, y);
          under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
          if (under.closest('.ask')) return taps;
          await new Promise(done => setTimeout(done, gap));
        }
        return null;
      }, { x, y, gap }), how = `tips ${tips}, a tap every ${gap} ms`;
      assert.ok(taps > 1, `${how}: the button came under the finger`);
      await wait(300);
      assert.deepEqual([await count(page, 'dialog[open]'), await words(page, ASK), (await settingsOf(page)).offered], [0, tips === 'aus' ? HELP_OFFER : TIP, tips === 'aus' ? 1 : 0], how);
      await wait(700);
      await tap(page, ASK);
      if (tips === 'aus') await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`, { timeout: 5000 });
      else await says(page, MORE);
      assert.deepEqual(page.wrong, [], how);
      await page.close();
    }
  });

  await check('with a tip at every question the others move no later than without', async () => {
    const context = await openContext(browser), runs = [];
    for (const tips of ['aus', 'immer']) {
      const page = await open(eveningOf(RESI), { tips, pace: 'normal' }, { context });
      for (;;) {
        await until(page, () => document.querySelector('dialog[open], footer.wide button, .spot.outline'), null, 20000);
        await ownPress();
        const evening = await record(page), deal = dealOf(evening);
        if (deal.turn() < 0) break;
        // Where the first card has come meanwhile you are asked once more.
        if (deal.turn() === 0) {
          const move = deal.plain(.5);
          await tap(page, placeOf(move, ''));
          if (isCard(move)) await tap(page, cardButton(move)).catch(() => {});
        }
        deal.free();
        await wait(50);
      }
      const evening = await record(page), kept = await page.evaluate(() => window.kept), deal = dealOf({ ...evening, moves: [] }), gaps = [], at = count => kept.find(one => one.count === count)?.at;
      // How long after what was heard last each of theirs came. After a no that nobody hears it hangs on you, too.
      let wasHeard = false;
      evening.moves.forEach((move, index) => {
        const isTheirs = deal.turn() !== 0, isHeard = move !== NO || deal.view().phase === 'say';
        deal.play(move);
        gaps.push(isTheirs && isHeard && wasHeard ? at(index + 1) - at(index) : null);
        wasHeard = isHeard;
      });
      deal.free();
      runs.push({ moves: evening.moves, gaps });
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    const [without, always] = runs;
    assert.deepEqual(always.moves, without.moves);
    const later = without.gaps.map((gap, index) => (gap === null ? null : always.gaps[index] - gap)).filter(gap => gap !== null), mean = later.reduce((sum, ms) => sum + ms, 0) / later.length;
    assert.ok(later.length > 15 && Math.abs(mean) < 40 && Math.max(...later) < 400, `${later.map(ms => Math.round(ms))}: on the whole, and none of them by itself`);
  });

  await check('help is offered at the first question of three deals, whoever loads the page again, and no more once somebody has looked at it', async () => {
    const context = await openContext(browser), isOffered = async page => { await until(page, () => document.querySelector('footer.wide button'), null, 20000); return (await count(page, ASK)) > 0 && await words(page, ASK) === HELP_OFFER; };
    for (const [offered, offeredIn] of [[undefined, undefined], [2, 11]]) {
      const page = await open(THROWN, { opponent: 'einfach', offered, offeredIn }, { context }), now = (offered ?? 0) + 1, counted = async () => { const { offered, offeredIn } = await settingsOf(page); return [offered, offeredIn]; };
      assert.deepEqual([await isOffered(page), await counted()], [true, [now, 12]], `after ${offered ?? 0} deals it is counted as soon as it is there`);
      await page.reload();
      await page.waitForSelector('main .hand button', { timeout: 60000 });
      await page.evaluate(() => window.comeBack());
      assert.deepEqual([await isOffered(page), await counted()], [true, [now, 12]], 'in the same deal it is there again, and counted once');
      await ownPress();
      await tap(page, LEFT);
      await until(page, () => JSON.parse(localStorage.getItem('schafkopf.table.v1')).deal > 12, null, 20000);
      assert.deepEqual([await isOffered(page), await counted()], now < 3 ? [true, [now + 1, 13]] : [false, [3, null]], 'the next deal, in which you speak first');
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    const page = await open(THROWN, { opponent: 'einfach', offered: 0 }, { context });
    assert.equal(await isOffered(page), true);
    await tap(page, ASK);
    await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
    await closeSheet(page);
    assert.deepEqual([await count(page, ASK), (await settingsOf(page)).offered], [0, 3]);
  });

  await check('tips are chosen in the sheet for help, which says what they load and how far it is, and hold at once', async () => {
    held = {};
    held.promise = new Promise(goOn => { held.goOn = goOn; });
    const page = await open(ASKED.say, { opponent: 'einfach' }, { isReady: false }), stands = () => words(page, 'dialog[open] .stands'), size = Math.ceil((FILES.runtime.travels + FILES.network.travels) / 1e6);
    try {
      await until(page, () => document.querySelector('footer.wide button'));
      await openHelp(page);
      assert.equal(await networkOf(page), 'off');
      await tap(page, ON_REQUEST);
      const begun = performance.now(), after = ms => wait(Math.max(0, begun + ms - performance.now()));
      await until(page, first => document.querySelector('dialog[open] .stands').textContent === first, KI.first(size), 5000);
      await atRest(page);
      await page.screenshot({ path: `${pictures}choose-first.png` });
      await after(3200);
      assert.equal(await stands(), KI.first(size), 'for four seconds');
      await after(5000);
      assert.equal(await stands(), KI.loading(FILES.runtime.bytes / (FILES.runtime.bytes + FILES.network.bytes)));
      await closeSheet(page);
      // Until it is there a press says how far it is.
      await tap(page, ASK);
      assert.match(await line(page), new RegExp(noTip({ missing: 'loading', part: 0 }).replace('0', '\\d+')));
      await page.screenshot({ path: `${pictures}choose-loading.png` });
    } finally { held.goOn(); held = null; }
    await page.waitForSelector('main[data-network="ready"]', { timeout: 60000 });
    await mayAsk(page);
    await tap(page, ASK);
    await says(page, MORE);
    assert.equal(await count(page, `${placeOf(await strongMove(ASKED.say), 'say')} ${FLAG}`), 1);
    // Off again nobody needs the network.
    await openHelp(page);
    await tap(page, NEVER);
    await page.waitForSelector('main[data-network="off"]');
    await ownPress();
    await tap(page, 'dialog[open] .buttons button:first-child');
    await page.waitForSelector(`dialog[open][aria-label="${GUIDE}"]`);
    await closeSheet(page);
    assert.deepEqual([await count(page, ASK), await count(page, '.flag'), (await record(page)).moves, (await settingsOf(page)).tips, page.wrong], [0, 0, [], 'aus', []]);
  });

  await check('where the network does not come there is no tip, and the line says why', async () => {
    lost = true;
    try {
      const page = await open(ASKED.say, { tips: 'wunsch' }, { isReady: false });
      await page.waitForSelector('main[data-network="failed"]', { timeout: 60000 });
      await page.waitForSelector(ASK);
      await ownPress();
      assert.equal(await page.$eval(ASK, button => button.getAttribute('aria-disabled')), 'true');
      await tap(page, ASK);
      assert.equal(await line(page), noTip({ missing: 'failed', part: 0 }));
      await page.screenshot({ path: `${pictures}failed.png` });
      await until(page, words => document.querySelector('main > .line').textContent === words, LINE.speak, 5000);
      assert.deepEqual((await record(page)).moves, []);
    } finally { lost = false; }
  });

  await check('where the KI was measured to err too often there is no tip and the line says why, and where it keeps to the same custom there is one', async () => {
    /** Of the positions in which it was measured the first whose tip is held back, or is not, though a custom of this kind is about it. */
    const first = async (isHeld, isOne) => {
      for (const position of POSITIONS) {
        const { moves, all } = prepared(position), evening = { ...eveningOf({ seat: position.seat - 1, hands: [], moves }), cards: all }, deal = dealOf(evening), view = deal.view();
        const customs = customsIn(view, deal.question()), move = await strong(deal, signal), breaks = brokenBy(customs, move);
        deal.free();
        if (isOne(position, customs, view) && errsTooOften(breaks, worseIn('network'), view) === isHeld) return { evening, move, kind: position.kind };
      }
      return null;
    };
    const weak = noTip({ missing: 'weak', part: 1 }), isFaint = page => page.$eval(ASK, button => button.getAttribute('aria-disabled') === 'true');
    const card = await first(true, ({ kind }, customs, { phase }) => phase === 'play' && customs.some(custom => custom.kind === kind)), word = await first(true, (_, customs, { phase }) => phase === 'kontra');
    // Of a network that errs nowhere there is nothing to be held back.
    if (!card) return assert.deepEqual(worseIn('network'), []);
    for (const [what, held] of Object.entries({ card, word })) {
      if (!held) continue;
      const page = await open(held.evening, { tips: 'wunsch', shares: true }), before = await record(page);
      await mayAsk(page);
      await tap(page, ASK);
      await until(page, words => document.querySelector('main > .line').textContent === words, weak, 10000);
      const came = performance.now();
      assert.deepEqual([await words(page, ASK), await isFaint(page), await count(page, '.flag'), await count(page, 'dialog[open]')], [TIP, true, 0, 0], what);
      await atRest(page);
      await page.screenshot({ path: `${pictures}weak-${what}.png` });
      const time = () => page.$eval('main', main => main.querySelector('.time')?.getBoundingClientRect().width ?? null), left = await time();
      await until(page, words => document.querySelector('main > .line').textContent !== words, weak, 5000);
      assert.ok(performance.now() - came > 1200, `${what}: it can be read, though the pause after the last word ends meanwhile`);
      await ownPress();
      await tap(page, ASK);
      await until(page, words => document.querySelector('main > .line').textContent === words, weak, 1000);
      assert.deepEqual([await time(), await record(page)], [left, before], `${what}: another press says it again, and nothing has happened`);
      // One plays on as ever.
      const place = placeOf(held.move, what);
      await ownPress();
      await tap(page, place);
      if (isCard(held.move)) { await ownPress(); await tap(page, place); }
      await until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, before.moves.length, 5000);
      assert.deepEqual([(await record(page)).moves[before.moves.length], page.wrong], [held.move, []], what);
      await page.close();
    }
    const good = await first(false, ({ kind }, customs) => kind === card.kind && customs.some(custom => custom.kind === kind));
    if (!good) return undefined;
    const page = await open(good.evening, { tips: 'wunsch' });
    await mayAsk(page);
    await tap(page, ASK);
    await says(page, MORE);
    assert.deepEqual([await count(page, `${placeOf(good.move, 'card')} ${FLAG}`), page.wrong], [1, []], `${good.kind}: a tip that keeps to it is shown`);
    return undefined;
  });

  await check('a large network over which the page was closed is not brought back by a choice of tips, but by that of the opponents', async () => {
    const page = await open(ASKED.say, { opponent: 'gross' }, { isReady: false, isCutOff: true });
    await until(page, () => document.querySelector('footer.wide button'));
    for (const choice of [ON_REQUEST, NEVER, ON_REQUEST]) {
      await openHelp(page);
      await tap(page, choice);
      await wait(300);
      assert.deepEqual([await networkOf(page), page.workers().length], ['failed', 0]);
      assert.equal(await words(page, 'dialog[open] .stands'), choice === NEVER ? '' : KI.givenUp());
      await closeSheet(page);
    }
    await tap(page, ASK);
    assert.equal(await line(page), noTip({ missing: 'failed', part: 0 }));
    await tap(page, 'header .menu');
    await page.waitForSelector('dialog[open] .choice button');
    await ownPress();
    await tap(page, 'dialog[open] .choice button:first-child');
    await page.waitForSelector('main[data-network="ready"]', { timeout: 60000 });
    await closeSheet(page);
    await mayAsk(page);
    await tap(page, ASK);
    // Whether it has a tip there or errs too often, it has been asked.
    await until(page, ([more, weak]) => document.querySelector('.ask button').textContent.trim() === more || document.querySelector('main > .line').textContent === weak, [MORE, noTip({ missing: 'weak', part: 1 })], 10000);
    assert.deepEqual(page.wrong, []);
  });

  await check('T asks for a tip, G opens what stands behind it and Escape closes that, and none of them plays', async () => {
    const page = await open(ASKED.card, { tips: 'wunsch' }, { size: LAPTOP }), { moves } = await record(page);
    await mayAsk(page);
    await page.keyboard.press('g');
    assert.equal(await count(page, 'dialog[open]'), 0, 'there is nothing behind it yet');
    await page.keyboard.press('t');
    await says(page, MORE);
    await page.keyboard.press('t');
    await page.keyboard.press('g');
    await page.waitForSelector('dialog[open]');
    await atRest(page);
    await page.screenshot({ path: `${pictures}laptop-more.png` });
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('dialog[open]'));
    assert.deepEqual([(await record(page)).moves, await count(page, '[data-lifted]'), page.wrong], [moves, 0, []]);
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the tips', `${results}tip-report.json`);
}
