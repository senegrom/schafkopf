/** The site as it is published: it starts at /schafkopf/, asks nobody else for
 * anything and misses no file, and it is pictured at the four sizes. Where its
 * script, its style or its engine is lost on the way or does not come, it says
 * so and can be loaded again; and a browser that cannot play it reads that. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PAGE } from '../src/lib/words.de.js';
import { atRest, browserChecks, CARDS_THERE, launchChrome } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const pictures = fileURLToPath(new URL('../test-results/', import.meta.url));
const { check, openContext, report } = browserChecks();
await mkdir(pictures, { recursive: true });
/** The file that is lost, and one that is held back until `come` is called. */
let lost = null, held = null, come = () => {};
const site = await serveSite({ intercept: async name => {
  if (held?.test(name)) await new Promise(done => { come = done; });
  return lost?.test(name) ? { status: 503 } : undefined;
} }), browser = await launchChrome();
try {
  for (const [width, height] of [[320, 568], [390, 664], [1280, 720], [568, 268]]) {
    await check(`the page starts at ${width} x ${height}`, async () => {
      const page = await (await openContext(browser)).newPage(), wrong = [];
      page.on('pageerror', error => wrong.push(error.message));
      page.on('console', message => { if (['warn', 'error'].includes(message.type())) wrong.push(message.text()); });
      page.on('requestfailed', request => wrong.push(`failed: ${request.url()}`));
      page.on('response', response => { if (response.status() >= 400) wrong.push(`${response.status()} ${response.url()}`); });
      page.on('request', request => { if (!request.url().startsWith(site.url) && !request.url().startsWith('data:')) wrong.push(`elsewhere: ${request.url()}`); });
      await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: width < 761, hasTouch: width < 761 });
      await page.goto(site.url, { waitUntil: 'networkidle0' });
      await page.waitForSelector('main .hand button', { timeout: 60000 });
      await page.waitForSelector(CARDS_THERE);
      await atRest(page);
      await page.screenshot({ path: `${pictures}page-${width}x${height}.png` });
      assert.deepEqual(wrong, []);
    });
  }
  const openPhone = async () => {
    const page = await (await openContext(browser)).newPage();
    await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    return page;
  };
  for (const [what, file, words, button] of [['script', /\.js$/, '#boot-words', '#boot-reload'], ['style', /\.css$/, '#boot-words', '#boot-reload'], ['engine', /\.wasm$/, '.notice p', '.notice button']]) {
    await check(`a page whose ${what} is lost on the way says so, and starts once it is loaded again`, async () => {
      const page = await openPhone();
      lost = file;
      try {
        await page.goto(site.url);
        await page.waitForSelector(button, { visible: true, timeout: 20000 });
        await atRest(page);
        await page.screenshot({ path: `${pictures}page-no-${what}.png` });
        assert.deepEqual([await page.$eval(words, element => element.textContent), await page.$eval(button, element => element.textContent.trim())], [PAGE.failed, PAGE.reload]);
        assert.equal(await page.$('main'), null, 'and no game lies under it');
      } finally { lost = null; }
      await page.click(button);
      await page.waitForSelector('main .hand button', { timeout: 60000 });
    });
  }
  await check('while the engine is on its way the page can be loaded again after ten seconds, and the game begins as soon as it is there', async () => {
    const page = await openPhone();
    held = /\.wasm$/;
    try {
      await page.goto(site.url, { waitUntil: 'domcontentloaded' });
      await new Promise(done => setTimeout(done, 5000));
      assert.equal(await page.$eval('#boot-reload', button => button.checkVisibility()), false);
      await page.waitForSelector('#boot-reload', { visible: true, timeout: 10000 });
      assert.equal(await page.$eval('#boot-words', words => words.textContent), PAGE.loading);
      await page.screenshot({ path: `${pictures}page-waits.png` });
    } finally { held = null; come(); }
    await page.waitForSelector('main .hand button', { timeout: 60000 });
    assert.equal(await page.$eval('#boot', boot => boot.checkVisibility()), false);
  });
  for (const [what, words, without] of [['measure for the table', '#boot-words', () => { const { supports } = CSS; CSS.supports = (...asked) => !asked.join().includes('cqw') && supports.apply(CSS, asked); }],
    ['WebAssembly', '.notice p', () => { delete globalThis.WebAssembly; }]]) {
    await check(`a browser that has no ${what} is told that it cannot open the game`, async () => {
      const page = await openPhone();
      await page.evaluateOnNewDocument(without);
      await page.goto(site.url);
      await page.waitForFunction((words, unable) => document.querySelector(words)?.textContent === unable, { timeout: 20000 }, words, PAGE.unable);
      await new Promise(done => setTimeout(done, 1000));
      assert.equal(await page.$('main'), null);
    });
  }
} finally {
  await browser.close();
  await site.close();
  await report('page checks', `${pictures}page-report.json`);
}
