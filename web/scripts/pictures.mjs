/** Photographs every picture of the gallery in four windows, a small phone, a common one, a laptop and a phone on its side, into
 * test-results/pictures, with each set of cards in a folder of its own. In each it checks that nothing scrolls, leaves the window, is covered or cut, that every button is large enough for a
 * finger and that the words can be read; and with text twice as large that every button is still there. All cards of each set lie on a page of their own,
 * where a trump has to be seen without colour, and every veil and ring. Phones draw and write in their own ways,
 * so GitHub runs it in Chrome with Android's font, and on a Mac in Safari's engine with that of the iPhone (.github/workflows/ci.yml), which
 * ENGINE=webkit asks for. WINDOW=390x664 asks for one window, any:
 *   node scripts/pictures.mjs [picture ...] */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { pictures } from '../gallery/pictures.js';
import { SETS } from '../src/cards/sets.js';
import { atRest, FONT, openWindow, WEBKIT, WINDOWS, wordsContrast } from './browser-harness.mjs';
import { look, lookAtCards, lookAtPictures } from './look.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), out = `${web}test-results/pictures/`;
const chosen = process.argv.slice(2);
const names = Object.keys(pictures).filter(name => !chosen.length || chosen.includes(name));

const wrong = [];
await rm(out, { recursive: true, force: true });
for (const { id } of SETS) await mkdir(`${out}${id}`, { recursive: true });
const server = await createServer({ root: web, logLevel: 'warn', server: { host: '127.0.0.1', port: 5199, strictPort: true, hmr: false } });
await server.listen();
const address = `http://127.0.0.1:5199/gallery.html`;

/** A page of a browser of its own that shows one picture after another, at rest. */
async function opened(size) {
  const { browser, page, text } = await openWindow(size), where = size.join('x');
  page.on('pageerror', error => wrong.push(`${where}: ${error.message}`));
  page.on('console', message => { if (['warn', 'warning', 'error'].includes(message.type()) && !message.text().startsWith('Canvas2D')) wrong.push(`${where}: ${message.text()}`); });
  const show = async (name, cards) => {
    await page.goto(`${address}?picture=${name}&cards=${cards}`, { waitUntil: WEBKIT ? 'networkidle' : 'networkidle0' });
    await page.waitForFunction(() => document.getElementById('app').childNodes.length > 0);
    await text(16);
    await page.evaluate(font => { document.body.style.fontFamily = `${font}, sans-serif`; }, FONT);
    // The line that runs down over a question stands still where it begins.
    await page.evaluate(() => { for (const motion of document.querySelector('.time')?.getAnimations() ?? []) { motion.pause(); motion.currentTime = 0; } });
    await atRest(page);
  };
  return { browser, page, show, text };
}

/** One picture, as it is and in large text: what is wrong with it. */
async function photograph({ page, show, text }, name, cards, where) {
  await show(name, cards);
  const shot = Buffer.from(await page.screenshot({ path: `${out}${cards}/${name}-${where}.png` }));
  const found = [...await page.evaluate(look, false), ...await page.evaluate(lookAtPictures, `data:image/png;base64,${shot.toString('base64')}`)];
  // The colours are the same everywhere, so it is enough to read them in one engine.
  const words = WEBKIT ? { ratio: Infinity } : await wordsContrast(page, await page.evaluate(() => ['.notice', 'dialog[open]', 'main'].find(over => document.querySelector(over))));
  if (words.ratio < 4.5) found.push(`"${words.text}" is only ${words.ratio.toFixed(2)} to 1, ${words.colour} on ${words.ground}`);
  await text(32);
  await atRest(page);
  found.push(...(await page.evaluate(look, true)).map(what => `in large text ${what}`));
  await page.screenshot({ path: `${out}${cards}/${name}-${where}-large.png` });
  return found;
}

/** All pictures in one window. */
async function photographAll(size) {
  const where = size.join('x'), shown = await opened(size);
  try {
    for (const { id } of SETS) for (const name of names) for (const what of await photograph(shown, name, id, where)) wrong.push(`${name} ${where} ${id}: ${what}`);
  } finally {
    await shown.browser.close();
  }
}

try {
  // A Chrome that hangs, as one does now and then on GitHub's Mac, says nothing of the page: a new one tries once more.
  for (const size of WINDOWS) await photographAll(size).catch(() => photographAll(size)).catch(error => wrong.push(error.stack));
  if (WINDOWS.some(([width]) => width === 1280) && (!chosen.length || chosen.includes('cards'))) {
    const { browser, page, show } = await opened([1900, 720]);
    for (const { id } of SETS) {
      await show('cards', id);
      await page.screenshot({ path: `${out}${id}/cards.jpg`, type: 'jpeg', quality: 90, fullPage: true });
      // A small card and a large one: as in a Rufspiel, and the same veiled.
      for (const size of [36, 96]) {
        const rows = [];
        for (const looks of [0, 1, 2, 3]) {
          const row = await page.$(`[data-row="${size}-${looks}"]`), shot = Buffer.from(await row.screenshot()).toString('base64');
          rows.push(await row.evaluate(lookAtCards, shot));
          wrong.push(...rows.at(-1).wrong.map(what => `cards ${size} wide, row ${looks}, ${id}: ${what}`));
        }
        if (rows[3].light > .5 * rows[1].light) wrong.push(`cards ${size} wide, ${id}: the veil is hardly seen`);
      }
    }
    await browser.close();
  }
} finally {
  await server.close();
}
await writeFile(`${out}report.json`, JSON.stringify(wrong, null, 2));
console.log(wrong.length ? `${wrong.length} to look at:\n${wrong.join('\n')}` : `${names.length} pictures of ${SETS.length} sets in ${WINDOWS.length} windows: nothing scrolls, leaves the window, is covered, cut or hard to read`);
if (wrong.length) process.exitCode = 1;
