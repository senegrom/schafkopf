/** For now: the gallery and some of a deal in Safari's engine. */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright';
import { createServer } from 'vite';
import { pictures } from '../gallery/pictures.js';
import { serveSite } from './static-fixture-server.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), out = `${web}test-results/webkit/`, wrong = [];
const look = /function look\(large\) \{[\s\S]*?\n\}\n/.exec(readFileSync(new URL('pictures.mjs', import.meta.url), 'utf8'))[0];
await mkdir(out, { recursive: true });
const server = await createServer({ root: web, logLevel: 'warn', server: { host: '127.0.0.1', port: 5198, strictPort: true, hmr: false } });
await server.listen();
const browser = await webkit.launch();
console.log('WebKit', browser.version());
try {
  for (const [width, height] of [[390, 664], [320, 568], [568, 268], [1280, 720]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 761, hasTouch: width < 761, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', error => wrong.push(`${width}x${height}: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') wrong.push(`${width}x${height}: ${message.text()}`); });
    for (const name of Object.keys(pictures)) {
      await page.goto(`http://127.0.0.1:5198/gallery.html?picture=${name}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('main');
      await page.waitForTimeout(120);
      await page.screenshot({ path: `${out}${name}-${width}x${height}.png` });
      for (const what of await page.evaluate(`(${look})(false)`)) wrong.push(`${name} ${width}x${height}: ${what}`);
    }
    await context.close();
  }
  if (process.platform === 'darwin') throw new Error('the gallery alone');
  const site = await serveSite();
  const context = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), page = await context.newPage();
  page.on('pageerror', error => wrong.push(`the game: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') wrong.push(`the game: ${message.text()}`); });
  await page.goto(site.url);
  await page.waitForSelector('main', { timeout: 60000 });
  for (let step = 0; step < 14; step++) {
    await page.waitForSelector('dialog[open], .naming, footer.wide button, .spot.outline', { timeout: 60000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}play-${String(step).padStart(2, '0')}.png` });
    if (await page.$('dialog[open]')) await page.tap('dialog[open] .buttons button:last-child');
    else if (await page.$('.spot.outline')) {
      const before = await page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.filter(move => move < 32).length);
      await page.tap('.hand button:not([aria-disabled])');
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${out}play-${String(step).padStart(2, '0')}-lifted.png` });
      await page.tap('.hand button:not([aria-disabled])');
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.filter(move => move < 32).length);
      if (after !== before + 1) wrong.push(`the game: ${after - before} cards after two taps at step ${step}`);
    } else await page.tap('footer .left button');
  }
  await site.close();
} catch (error) {
  wrong.push(error.stack);
} finally {
  await browser.close();
  await server.close();
}
await writeFile(`${out}report.json`, JSON.stringify(wrong, null, 2));
console.log(wrong.length ? `${wrong.length} to look at:\n${wrong.join('\n')}` : 'nothing wrong in WebKit');
if (wrong.length) process.exitCode = 1;
