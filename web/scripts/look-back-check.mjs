/** The review and the lines of the bill under the finger, the mouse and the keys, in Chrome, on the gallery's page: its deals are all known, so what is held to here is what
 * the screen does by itself, whoever plays, asks and counts behind it. What should be drawn at each step says the page's own `pastOf`, which the tests hold to the words. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { pictures } from '../gallery/pictures.js';
import { pastOf } from '../src/lib/past.js';
import { partMeans, STEPS } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { atRest, browserChecks, launchBrowser, ownPress, until } from './browser-harness.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), results = `${web}test-results/`;
await mkdir(results, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
const server = await createServer({ root: web, logLevel: 'warn', server: { host: '127.0.0.1', port: 5198, strictPort: true, hmr: false } });
await server.listen();
const browser = await launchBrowser();
const SMALL = { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, SIDE = { ...SMALL, width: 568, height: 268 }, LAPTOP = { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false, hasTouch: false };

/** A picture of the gallery that can be touched, in a window of its own. */
async function open(name, device = SMALL) {
  const page = await (await openContext(browser)).newPage();
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (['warn', 'warning', 'error'].includes(message.type())) page.wrong.push(message.text()); });
  await page.setViewport(device);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(`http://127.0.0.1:5198/gallery.html?picture=${name}`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('dialog[open]');
  await atRest(page);
  await ownPress();
  return page;
}
const middle = (page, selector, nth = 0) => page.$$eval(selector, (all, nth) => { const { x, y, width, height } = all.at(nth).getBoundingClientRect(); return [x + width / 2, y + height / 2]; }, nth);
const tap = async (page, selector, nth) => { await page.touchscreen.tap(...await middle(page, selector, nth)); await wait(60); };
/** What stands there: where the strip is, and all that is said of it. */
const shown = page => page.evaluate(() => [document.querySelector('.strip').getAttribute('aria-valuetext'), ...[...document.querySelectorAll('.says')].map(one => one.innerText.trim())]);
const { held: { review }, network } = pictures.review, columns = pastOf(review, null, network).columns;
/** The same of this column, and of a card that is asked about there, as the page has to draw it. */
function of(nth, asked = null) {
  const { spoken, says } = pastOf({ ...review, on: columns[nth].step }, asked, network);
  return [spoken, ...says.map(({ about, words }) => `${about} ${words}`.trim())];
}

try {
  for (const device of [SMALL, SIDE]) await check(`the column under the finger is meant, also as it slides, at ${device.width} x ${device.height}`, async () => {
    const page = await open('review', device);
    assert.deepEqual(await shown(page), of(2));
    for (const nth of [5, 0, 7]) {
      await tap(page, '.column', nth);
      assert.deepEqual(await shown(page), of(nth), `column ${nth}`);
    }
    const [from, y] = await middle(page, '.column', 7), [to] = await middle(page, '.column', 3), seen = [];
    await page.touchscreen.touchStart(from, y);
    for (let step = 1; step <= 12; step++) {
      await page.touchscreen.touchMove(from + (to - from) * step / 12, y + 30 * step / 12);
      await wait(20);
      const [spoken] = await shown(page);
      if (seen.at(-1) !== spoken) seen.push(spoken);
    }
    await page.touchscreen.touchEnd();
    assert.deepEqual(seen, [7, 6, 5, 4, 3].map(nth => of(nth)[0]), 'one after another, though the finger has left the strip');
    // Beside the last column that one is meant.
    const [x] = await page.$eval('.column:last-child', column => [column.getBoundingClientRect().right]);
    await page.touchscreen.tap(Math.min(device.width - 2, x + 3), y);
    await wait(60);
    assert.deepEqual([await shown(page), page.wrong], [of(7), []]);
  });

  await check('a step to either side for every press, however quick, and none beyond the last', async () => {
    const page = await open('review'), on = '.step:last-child button', back = '.step.first button';
    for (let press = 0; press < 4; press++) await page.touchscreen.tap(...await middle(page, on));
    await wait(60);
    assert.deepEqual(await shown(page), of(6));
    for (let press = 0; press < 3; press++) await tap(page, back);
    const steps = () => page.$$eval('.step button', buttons => buttons.map(button => [button.textContent.trim(), button.hasAttribute('aria-disabled')]));
    assert.deepEqual([await shown(page), await steps()], [of(3), [[STEPS.back, false], [STEPS.on, false]]]);
    for (let press = 0; press < 6; press++) await tap(page, on);
    assert.deepEqual([await shown(page), await steps(), page.wrong], [of(7), [[STEPS.back, false], [STEPS.on, true]], []], 'no deal came after this one');
  });

  await check('a press on another card asks about it, on the same one again about the one that was played, and on a closed one nothing', async () => {
    const page = await open('review-other'), [HO, SU] = cards('HO SU'), ofCard = asked => of(3, asked).slice(1);
    const rings = () => page.$$eval('.yours button', all => all.map(card => [card.querySelector('[data-ring]') && 'ring', card.classList.contains('played') && 'lifted'].filter(Boolean).join(' ')));
    assert.deepEqual([(await shown(page)).slice(1), await rings()], [ofCard(HO), ['ring lifted', '', '', '', '', '']]);
    const place = await middle(page, '.yours button', 2);
    await page.touchscreen.tap(...place);
    await page.touchscreen.tap(...place);
    await wait(60);
    assert.deepEqual([(await shown(page)).slice(1), await rings()], [ofCard(SU), ['lifted', '', 'ring', '', '', '']], 'also with a double tap');
    await atRest(page);
    await page.screenshot({ path: `${results}look-back-asked.png` });
    await wait(400);
    await tap(page, '.yours button', 2);
    assert.deepEqual([(await shown(page)).slice(1), await rings()], [ofCard(HO), ['ring lifted', '', '', '', '', '']]);
    await tap(page, '.yours button', 5);
    assert.deepEqual([(await shown(page)).slice(1), await rings()], [ofCard(HO), ['ring lifted', '', '', '', '', '']]);
    // With its step the question is over.
    await tap(page, '.yours button', 2);
    await tap(page, '.column', 2);
    await tap(page, '.column', 3);
    assert.deepEqual([await shown(page), page.wrong], [of(3), []]);
  });

  await check('with the keys: the arrows go through the steps from anywhere, Tab comes to the strip and the cards, and Escape goes back to the bill', async () => {
    const page = await open('review', LAPTOP), focus = () => page.evaluate(() => document.activeElement.getAttribute('role') ?? document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim());
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await shown(page), of(3));
    await page.keyboard.press('Tab');
    assert.equal(await focus(), 'slider');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    assert.deepEqual([await shown(page), await focus()], [of(1), 'slider']);
    await page.keyboard.press('Tab');
    assert.match(await focus(), /^Eichel-Ober, Trumpf, gespielt/);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.deepEqual(await shown(page), [of(1)[0], ...of(1, cards('HO')[0]).slice(1)], 'Enter asks about the card');
    await page.keyboard.down('Control');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.up('Control');
    assert.equal((await shown(page))[0], of(1)[0], 'what belongs to the browser is left to it');
    await atRest(page);
    await page.screenshot({ path: `${results}look-back-keys.png` });
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('.past') && document.querySelector('dialog[open] .price'));
    assert.deepEqual(page.wrong, []);
  });

  await check('a line of the bill opens at a tap and closes at the next, a double one opens it all the same, and one at a time', async () => {
    const page = await open('bill-lost'), { bill } = pictures['bill-lost'].state, open_ = () => page.$$eval('.means', all => all.map(one => one.innerText.trim())), means = nth => bill.parts.map(({ what }, line) => (line === nth ? partMeans(what, bill) : ''));
    assert.deepEqual(await open_(), means(-1));
    const place = await middle(page, '.price button', 1);
    await page.touchscreen.tap(...place);
    await page.touchscreen.tap(...place);
    await wait(60);
    assert.deepEqual(await open_(), means(1));
    await wait(400);
    await tap(page, '.price button', 0);
    assert.deepEqual(await open_(), means(0));
    await wait(400);
    await tap(page, '.price button', 0);
    assert.deepEqual([await open_(), page.wrong], [means(-1), []]);
  });

  await check('what a line of the bill says comes into sight on a phone on its side too, and the second half of a double tap opens no other line', async () => {
    const page = await open('bill-lost', SIDE), place = await middle(page, '.price button', 2), sight = () => page.evaluate(() => {
      const content = document.querySelector('dialog[open] .content'), frame = content.getBoundingClientRect(), its = document.querySelector('[aria-expanded="true"]')?.parentElement.getBoundingClientRect();
      return { open: [...document.querySelectorAll('.price button')].findIndex(line => line.ariaExpanded === 'true'), scrolled: content.scrollTop > 0, isSeen: Boolean(its && its.top >= frame.top - .5 && its.bottom <= frame.bottom + .5) };
    });
    assert.deepEqual(await sight(), { open: -1, scrolled: false, isSeen: false });
    await page.touchscreen.tap(...place);
    await page.touchscreen.tap(...place);
    await wait(60);
    await page.screenshot({ path: `${results}look-back-line.png` });
    assert.deepEqual([await sight(), page.wrong], [{ open: 2, scrolled: true, isSeen: true }, []]);
  });

  await check('in large text the sentences of a step are read from the first, however far the last ones were scrolled', async () => {
    const page = await open('review'), down = () => page.$eval('.aside', aside => { aside.scrollTop = 30; return aside.scrollTop; }), at = () => page.$eval('.aside', aside => aside.scrollTop);
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    assert.equal(await down(), 30);
    await tap(page, '.step.first button');
    assert.deepEqual([await at(), await shown(page)], [0, of(1)]);
    assert.equal(await down(), 30);
    await tap(page, '.yours button', 1);
    assert.deepEqual([await at(), page.wrong], [0, []], 'and with a card that is asked about');
  });
} finally {
  await browser.close();
  await server.close();
  await report('checks of the review under the finger', `${results}look-back-report.json`);
}
