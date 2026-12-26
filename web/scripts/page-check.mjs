/** The site as it is published: it starts at /schafkopf/, asks nobody else for
 * anything and misses no file, and it is pictured at the four sizes. Where its
 * script or its engine is lost on the way, it says so and can be loaded again. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PAGE } from '../src/lib/words.de.js';
import { atRest, browserChecks, CARDS_THERE, launchChrome } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const pictures = fileURLToPath(new URL('../test-results/', import.meta.url));
const { check, openContext, report } = browserChecks();
await mkdir(pictures, { recursive: true });
let lost = null;
const site = await serveSite({ intercept: name => (lost?.test(name) ? { status: 503 } : undefined) }), browser = await launchChrome();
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
  for (const [what, file, words, button] of [['script', /\.js$/, '#boot-words', '#boot-reload'], ['engine', /\.wasm$/, '.notice p', '.notice button']]) {
    await check(`a page whose ${what} is lost on the way says so, and starts once it is loaded again`, async () => {
      const page = await (await openContext(browser)).newPage();
      await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      lost = file;
      try {
        await page.goto(site.url);
        await page.waitForSelector(button, { visible: true, timeout: 20000 });
        await atRest(page);
        await page.screenshot({ path: `${pictures}page-no-${what}.png` });
        assert.deepEqual([await page.$eval(words, element => element.textContent), await page.$eval(button, element => element.textContent.trim())], [PAGE.failed, PAGE.reload]);
      } finally { lost = null; }
      await page.click(button);
      await page.waitForSelector('main .hand button', { timeout: 60000 });
    });
  }
} finally {
  await browser.close();
  await site.close();
  await report('page checks', `${pictures}page-report.json`);
}
