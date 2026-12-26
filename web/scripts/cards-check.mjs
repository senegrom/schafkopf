/** The choice of the cards in the built game: a tap or a key changes the table at once, and the choice is there again when the page is loaded again and
 * without a connection. Pictures that do not come leave the drawn cards in their place, and a set that is no longer on the list the first one. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SETS } from '../src/cards/sets.js';
import { DONE, SETTINGS } from '../src/lib/words.de.js';
import { atRest, browserChecks, launchChrome, ownPress } from './browser-harness.mjs';
import { middle } from './game-page.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url));
const { check, openContext, report } = browserChecks();
await mkdir(results, { recursive: true });
let away = false, isLost = false;
const PICTURE = /\.webp$/;
const site = await serveSite({ intercept: name => (away || isLost && PICTURE.test(name) ? { status: 503 } : undefined) }), browser = await launchChrome();

/** A page of the game in a phone's window; at first with these settings. */
async function openGame(context, { settings = null } = {}) {
  const page = await context.newPage(), wrong = [];
  page.on('pageerror', error => wrong.push(error.message));
  await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(settings => { if (settings && !localStorage.getItem('schafkopf.settings.v1')) localStorage.setItem('schafkopf.settings.v1', settings); }, settings);
  await page.goto(site.url);
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  return { page, wrong };
}
const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
const openSettings = async page => { await tap(page, 'header .menu'); await page.waitForSelector(`dialog[open][aria-label="${SETTINGS}"]`); await atRest(page); await ownPress(); };
const close = async page => { await tap(page, `dialog[open] .buttons ::-p-text(${DONE})`); await page.waitForFunction(() => !document.querySelector('dialog')); await atRest(page); };
const shown = page => page.$eval('main', main => main.dataset.cards ?? null);
const chosen = page => page.$$eval('.set input', inputs => inputs.filter(input => input.checked).map(input => input.value));
const kept = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.settings.v1')));
const choice = id => `.set:has(input[value="${id}"])`;
/** Whether what each card of the hand shows has pictures in it, and that they have come. */
const printed = page => page.$$eval('.hand .card', cards => cards.map(card => {
  const pictures = [...card.querySelectorAll('i')].map(part => /url\("([^"]+)"\)/.exec(getComputedStyle(part).backgroundImage)?.[1]);
  return pictures.length > 0 && pictures.every(url => performance.getEntriesByName(url).length > 0);
}));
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

  await check('what is no longer on the list, or cannot be read, is the first set', async () => {
    for (const cards of ['a set that is no more', 7, null]) {
      const { page, wrong } = await openGame(await openContext(browser), { settings: JSON.stringify({ pace: 'flott', cards }) });
      await hasOnTable(page, SETS[0]);
      await openSettings(page);
      assert.deepEqual(await chosen(page), [SETS[0].id]);
      assert.deepEqual(wrong, []);
    }
  });

  await check('where the pictures do not come the drawn cards stand in, and they come with the connection', async () => {
    isLost = true;
    const set = SETS.find(set => set.pictures), { page, wrong } = await openGame(await openContext(browser), { settings: JSON.stringify({ cards: set.id }) });
    await new Promise(done => setTimeout(done, 1000));
    assert.deepEqual([await shown(page), new Set(await printed(page)).has(true)], [null, false]);
    await atRest(page);
    await page.screenshot({ path: `${results}cards-stand-in.png` });
    isLost = false;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await hasOnTable(page, set);
    assert.deepEqual(wrong, []);
  });

  await check('every set is there without a connection', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'schafkopf-cards-')), own = await launchChrome({ userDataDir: folder });
    try {
      const { page } = await openGame(own);
      await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', { timeout: 60000, polling: 100 });
      away = true;
      await page.setOfflineMode(true);
      for (const set of [...SETS.slice(1), SETS[0]]) {
        await openSettings(page);
        await tap(page, choice(set.id));
        await close(page);
        await page.reload();
        await page.waitForSelector('main .hand button', { timeout: 60000 });
        await hasOnTable(page, set);
        await page.screenshot({ path: `${results}cards-offline-${set.id}.png` });
      }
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
