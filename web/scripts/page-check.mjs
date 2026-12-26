/** The site as it is published: it starts at /schafkopf/, asks nobody else for
 * anything and misses no file, and it is pictured at the four sizes. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { atRest, browserChecks, launchChrome } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const pictures = fileURLToPath(new URL('../test-results/', import.meta.url));
const { check, openContext, report } = browserChecks();
await mkdir(pictures, { recursive: true });
const site = await serveSite(), browser = await launchChrome();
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
      await page.waitForFunction(() => document.getElementById('app').childNodes.length > 0, { timeout: 60000 });
      await atRest(page);
      await page.screenshot({ path: `${pictures}page-${width}x${height}.png` });
      assert.deepEqual(wrong, []);
    });
  }
} finally {
  await browser.close();
  await site.close();
  await report('page checks', `${pictures}page-report.json`);
}
