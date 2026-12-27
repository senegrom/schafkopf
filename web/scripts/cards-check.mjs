/** The choice of the cards in the built game: a tap or a key changes the table at once, and the choice is there again when the page is loaded again and
 * without a connection. No set is loaded that nobody has chosen. Pictures that do not come leave the last cards in their place until they do, or at the
 * start the drawn ones, and a set that is no longer on the list the first one. A phone may be turned at any time, and have little room for what it draws. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SETS } from '../src/cards/sets.js';
import { RULES } from '../src/lib/settings.js';
import { ALL_TRICKS, DONE, PACES, SETTINGS } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { atRest, browserChecks, launchChrome, ownPress } from './browser-harness.mjs';
import { inventory, untilStored } from './inventory.mjs';
import { dealOf, gameButton, middle, NO, RIGHT, waitsFor, YES } from './game-page.mjs';
import { lookAtPictures } from './look.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url));
const { check, openContext, report } = browserChecks();
await mkdir(results, { recursive: true });
let away = false, isLost = false;
const PICTURE = /\.webp$/;
const asked = new Set(), { always, later, ofSet } = await inventory();
const site = await serveSite({ intercept: name => (asked.add(name), away || isLost && PICTURE.test(name) ? { status: 503 } : undefined) }), browser = await launchChrome();

const phone = (width, height, ratio = 2) => ({ width, height, deviceScaleFactor: ratio, isMobile: true, hasTouch: true });
/** A page of the game in a phone's window; at first with these settings and this evening. */
async function openGame(context, { settings = null, evening = null, size = [390, 664], ratio = 2 } = {}) {
  const page = await context.newPage(), wrong = [];
  page.on('pageerror', error => wrong.push(error.message));
  await page.setViewport(phone(...size, ratio));
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(given => { for (const [key, text] of given) if (text && !localStorage.getItem(key)) localStorage.setItem(key, text); },
    [['schafkopf.settings.v1', settings], ['schafkopf.table.v1', evening && JSON.stringify(evening)]]);
  await page.goto(site.url);
  await page.waitForSelector(evening ? 'main' : 'main .hand button', { timeout: 60000 });
  return { page, wrong };
}
const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
const openSettings = async page => { await tap(page, 'header .menu'); await page.waitForSelector(`dialog[open][aria-label="${SETTINGS}"]`); await atRest(page); await ownPress(); };
const close = async page => { await tap(page, `dialog[open] .buttons ::-p-text(${DONE})`); await page.waitForFunction(() => !document.querySelector('dialog')); await atRest(page); };
const shown = page => page.$eval('main', main => main.dataset.cards ?? null);
const chosen = page => page.$$eval('.set input', inputs => inputs.filter(input => input.checked).map(input => input.value));
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.settings.v1')));
const choice = id => `.set:has(input[value="${id}"])`;
/** Waits until the game and this set of cards are on the device. */
const isStored = async (page, set) => untilStored(page, [...always, ...await ofSet(set)]);
/** You speak first, and your hand is one for a Rufspiel. */
const EVENING = { format: 1, rules: RULES, deal: 12, seat: 0, totals: [-80, 120, -220, 180], cards: cards('HK H10 HA S8 EU EO GA SO G8 H9 SK S10 E8 EA H7 SU E7 E9 EK S7 E10 G10 H8 HO G9 GU GO SA G7 GK HU S9'), moves: [] };
/** Which cards of the hand are drawn from pictures. */
const printed = page => page.$$eval('.hand .card', cards => cards.map(card => card.querySelector('canvas') !== null));
/** How many colours the hand has on the screen. A print has far more than a drawing. */
async function colours(page) {
  const { x, y, width, height } = await (await page.$('.hand')).boundingBox();
  const shot = await page.screenshot({ encoding: 'base64', clip: { x, y, width, height } });
  return page.evaluate(async shot => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    return new Set(new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer)).size;
  }, shot);
}
/** The hand is drawn with this set, and looks like it where nothing lies over it. */
async function hasOnTable(page, set) {
  await page.waitForSelector(`main[data-cards="${set.id}"]`, { timeout: 20000 });
  await atRest(page);
  assert.deepEqual(await printed(page), Array(8).fill(Boolean(set.pictures)), set.id);
  if (await page.$('dialog[open]')) return;
  const count = await colours(page);
  assert.ok(set.pictures ? count > 8000 : count < 8000, `${set.id}: ${count} colours`);
}

try {
  await check('a tap on a set changes the table at once, and it is there again when the page is loaded again', async () => {
    const { page, wrong } = await openGame(await openContext(browser));
    await hasOnTable(page, SETS[0]);
    for (const set of [...SETS.slice(1), SETS[0]]) {
      await openSettings(page);
      await tap(page, choice(set.id));
      await hasOnTable(page, set);
      assert.deepEqual([await chosen(page), (await kept(page)).cards], [[set.id], set.id]);
      assert.equal(await page.$eval('.by span:not(.hidden)', line => line.textContent), set.by);
      await atRest(page);
      await page.screenshot({ path: `${results}cards-chosen-${set.id}.png` });
      await close(page);
      await page.screenshot({ path: `${results}cards-table-${set.id}.png` });
      await page.reload();
      await page.waitForSelector('main .hand button', { timeout: 60000 });
      await hasOnTable(page, set);
      await openSettings(page);
      assert.deepEqual(await chosen(page), [set.id]);
      await close(page);
    }
    assert.deepEqual(wrong, []);
  });

  await check('the keys choose too, and a screen reader hears each set by its name and who drew it', async () => {
    const { page, wrong } = await openGame(await openContext(browser));
    await openSettings(page);
    const tree = await page.accessibility.snapshot({ interestingOnly: false }), radios = [];
    const walk = node => { if (node.role === 'radio') radios.push([node.name, node.description, node.checked]); node.children?.forEach(walk); };
    walk(tree);
    assert.deepEqual(radios, SETS.map((set, index) => [set.name, set.by, index === 0]));
    await page.focus('.set input:checked');
    await page.keyboard.press('ArrowRight');
    await hasOnTable(page, SETS[1]);
    const focused = () => page.evaluate(() => document.activeElement.value || document.activeElement.textContent.trim());
    assert.deepEqual([await chosen(page), await focused()], [[SETS[1].id], SETS[1].id]);
    // The sheet keeps the focus: before the choice comes the last button, and after that the choice again.
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    assert.equal(await focused(), DONE);
    await page.keyboard.press('Tab');
    assert.equal(await focused(), SETS[1].id);
    await page.keyboard.press('ArrowLeft');
    await hasOnTable(page, SETS[0]);
    assert.deepEqual(wrong, []);
  });

  await check('the chosen cards lie on the table from its first moment, once they are on the device', async () => {
    const { page, wrong } = await openGame(await openContext(browser));
    await isStored(page, SETS[0]);
    await page.evaluateOnNewDocument(() => {
      window.others = 0;
      new MutationObserver(() => { const main = document.querySelector('main'); if (main && !main.dataset.cards) window.others++; }).observe(document, { subtree: true, childList: true, attributes: true });
    });
    for (let time = 0; time < 3; time++) {
      await page.reload();
      await hasOnTable(page, SETS[0]);
      assert.equal(await page.evaluate(() => window.others), 0, 'the drawn ones were there first');
    }
    assert.deepEqual(wrong, []);
  });

  await check('who only sets the pace has chosen no cards', async () => {
    const { page } = await openGame(await openContext(browser));
    await openSettings(page);
    await tap(page, `.paces ::-p-text(${PACES.flott})`);
    assert.deepEqual(await kept(page), { pace: 'flott' });
  });

  await check('a phone that is turned before a game is named, or after, shows the cards as if it had not been', async () => {
    const { page, wrong } = await openGame(await openContext(browser), { settings: '{"pace":"flott"}', evening: { ...EVENING, moves: [YES, NO, NO, NO] }, size: [844, 390] });
    await hasOnTable(page, SETS[0]);
    /** The hand once it is your turn to play, as it was drawn. */
    const hand = async () => {
      for (let tries = 0; await waitsFor(page) !== 'card'; tries++) { assert.ok(tries < 100, 'your turn does not come'); await new Promise(done => setTimeout(done, 100)); }
      await atRest(page);
      return page.$$eval('.hand canvas', all => all.map(canvas => canvas.toDataURL()));
    };
    await page.setViewport(phone(390, 844));
    await tap(page, gameButton(2));
    await ownPress();
    await tap(page, RIGHT);
    for (const size of [[390, 844], [844, 390]]) {
      await page.setViewport(phone(...size));
      const turned = await hand();
      await page.screenshot({ path: `${results}cards-turned-${size.join('x')}.png` });
      await page.reload();
      await hasOnTable(page, SETS[0]);
      const loaded = await hand();
      assert.deepEqual([turned.length, turned.map((card, at) => card === loaded[at])], [8, Array(8).fill(true)], size.join(' x '));
    }
    assert.deepEqual(wrong, []);
  });

  await check('all tricks lie there whole where a browser has little room for what it draws', async () => {
    const deal = dealOf(EVENING), shots = [];
    while (deal.turn() >= 0) deal.play(deal.plain(.5));
    // Plenty; what Chrome takes on a phone with less than 2 GB; and so little that it leaves out words and buttons, but no card.
    for (const room of [512, 96, 16]) {
      const own = await launchChrome({ args: [`--force-gpu-mem-available-mb=${room}`] });
      try {
        const { page, wrong } = await openGame(own, { evening: { ...EVENING, moves: deal.record().moves }, ratio: 3 });
        await page.waitForSelector('dialog[open]');
        await ownPress();
        await tap(page, `dialog[open] .buttons ::-p-text(${ALL_TRICKS})`);
        await page.waitForSelector(`dialog[open][aria-label="${ALL_TRICKS}"]`);
        await atRest(page);
        shots.push(Buffer.from(await page.screenshot({ path: `${results}cards-room-${room}.png` })));
        assert.deepEqual([await page.$$eval('dialog[open] canvas', all => all.length), await page.evaluate(lookAtPictures, `data:image/png;base64,${shots.at(-1).toString('base64')}`)], [32, []], `${room} MB`);
        assert.deepEqual(wrong, []);
      } finally {
        await own.close();
      }
    }
    assert.ok(shots[1].equals(shots[0]), 'a weak phone shows the sheet as any other does');
  });

  await check('what is no longer on the list, or cannot be read, is the first set', async () => {
    for (const cards of ['a set that is no more', 7, null]) {
      const { page, wrong } = await openGame(await openContext(browser), { settings: JSON.stringify({ pace: 'flott', cards }) });
      await hasOnTable(page, SETS[0]);
      await openSettings(page);
      assert.deepEqual(await chosen(page), [SETS[0].id]);
      assert.deepEqual(wrong, []);
    }
  });

  await check('where the pictures do not come the drawn cards stand in, and they come by themselves as soon as they can be had', async () => {
    isLost = true;
    const set = SETS.find(set => set.pictures), { page, wrong } = await openGame(await openContext(browser), { settings: JSON.stringify({ cards: set.id }) });
    await new Promise(done => setTimeout(done, 1000));
    assert.deepEqual([await shown(page), new Set(await printed(page)).has(true)], [null, false]);
    await atRest(page);
    await page.screenshot({ path: `${results}cards-stand-in.png` });
    isLost = false;
    await hasOnTable(page, set);
    assert.deepEqual(wrong, []);
  });

  await check('only the chosen set is loaded, and one that was chosen before is there without a connection; for any other the last cards stay until there is one', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'schafkopf-cards-')), own = await launchChrome({ userDataDir: folder }), [first, second, third] = SETS, drawn = SETS.at(-1);
    const choose = async (page, set) => { await openSettings(page); await tap(page, choice(set.id)); };
    try {
      asked.clear();
      const { page } = await openGame(own), others = new Set(later.map(({ url }) => url));
      await isStored(page, first);
      for (const { url } of await ofSet(first)) others.delete(url);
      assert.deepEqual([...asked].filter(name => others.has(name)), [], 'nobody has chosen another set');
      await choose(page, second);
      await hasOnTable(page, second);
      await isStored(page, second);
      for (const { url } of await ofSet(second)) others.delete(url);
      assert.deepEqual([...asked].filter(name => others.has(name)), [], 'nor a third one');
      await close(page);
      away = true;
      await page.setOfflineMode(true);
      for (const set of [drawn, second, first]) {
        await choose(page, set);
        await hasOnTable(page, set);
        await page.reload();
        await page.waitForSelector('main .hand button', { timeout: 60000 });
        await hasOnTable(page, set);
        await page.screenshot({ path: `${results}cards-offline-${set.id}.png` });
      }
      await choose(page, third);
      await new Promise(done => setTimeout(done, 1500));
      assert.deepEqual([await chosen(page), await shown(page)], [[third.id], first.id], 'the last cards stay');
      away = false;
      await page.setOfflineMode(false);
      await hasOnTable(page, third);
    } finally {
      away = false;
      await own.close();
      await rm(folder, { recursive: true, force: true });
    }
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the choice of cards', `${results}cards-report.json`);
}
