/** Photographs every picture of the gallery in four windows, a small phone, a common one, a laptop and a phone on its side, into
 * test-results/pictures, with the first set of cards, and some of them with each other set, in a folder of its own. In each it checks that nothing scrolls, leaves the window, is covered or cut, that every button is large enough for a
 * finger and that the words can be read, and that a list or a sheet which goes on beyond its edge shows it; and with text twice as large that every button is still there. Nor may anything move in the settings, whoever is
 * chosen there to play against you and however it stands with them, or in the bill for real cards, whatever is told there; nor at the real table from one answer to the next, nor what one presses while the KI plays, nor anything as one is warned of a card, or as a deal is thrown in, or as one learns in the look back where the points come from that a card has cost. On a
 * phone all of that bill is in sight, in large text too, and so are all the cards that one can tap on at the real table. All cards of each set lie on pages of their own,
 * one for each size, where every card has to be whole, a trump seen without colour, and every veil and ring; and a hand and a trick are photographed as
 * finer and coarser screens show them. Phones draw and write in their own ways, so GitHub runs it in Chrome with Android's font, and on a Mac in
 * Safari's engine with that of the iPhone (.github/workflows/ci.yml), which ENGINE=webkit asks for. WINDOW=390x664 asks for one window, any:
 *   node scripts/pictures.mjs [picture ...] */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { COUNTED } from '../gallery/counts.js';
import { pictures, REAL, SIZES } from '../gallery/pictures.js';
import { THERE } from '../gallery/real-table.js';
import { SIDES } from '../gallery/side.js';
import { SETS } from '../src/cards/sets.js';
import { atRest, FONT, openWindow, WEBKIT, WINDOWS, wordsContrast } from './browser-harness.mjs';
import { look, lookAtCards, lookAtEdges, lookAtPictures } from './look.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), out = `${web}test-results/pictures/`;
// How many points a screen may have for one of the page besides two: many phones have three, and some that run Android a broken number, as laptops
// do. Safari knows no broken ones.
const RATIOS = WEBKIT ? { 390: [3], 1280: [1] } : { 390: [3, 2.625], 1280: [1, 1.5] };
const chosen = process.argv.slice(2);
const names = [...Object.keys(pictures), ...Object.keys(COUNTED), ...Object.keys(THERE), ...SIDES].filter(name => !chosen.length || chosen.includes(name));

// What shows cards in the hand, in a trick, in all tricks, in the settings, among the trumps, as small as they get, in the review, and in a line of words: that is enough
// to see that another set is at home everywhere.
const WITH_EACH_SET = ['speak', 'full', 'tricks', 'settings', 'said', 'review', 'more', 'tally', 'tally-late', 'out', 'there-turn', 'there-lead'], isPart = (name, id) => id === SETS[0].id || WITH_EACH_SET.includes(name);
/** The widths at which every card of the first set is looked at, and those of the others: the smallest, those of the hand, on either side of what a small
 * card is, and that of a trick. */
const sizesOf = id => (id === SETS[0].id ? SIZES : [24, 28, 36, 44, 59, 60, 96]);

/** Pictures in which each of these parts has the same place, in one window and one size of the words: whatever can be pressed in the settings, with each of the opponents;
 * the rows of the bill for real cards, whatever is told of the game; and at the real table all but what is asked, with tips and without them. On its side, and where the page is enlarged, the hand comes and goes there. While the KI plays for you all but the table itself stays. */
const isOff = name => !THERE[name].settings.realTips;
const STILL = [
  { names: ['settings', 'settings-large', 'settings-loading', 'settings-failed', 'settings-given-up', 'settings-simple'], parts: 'dialog[open] :is(button, a, label)' },
  { names: Object.keys(REAL), parts: 'dialog[open] :is(.anew, .four, .all, .stepper, .result, .result li, .pair)' },
  ...[false, true].map(isWithout => ({ names: Object.keys(THERE).filter(name => isOff(name) === isWithout), parts: 'main > :is(header, .line, .zone, .mine), .places > li, main > footer > div', onItsSide: 'main > header, .places > li, main > footer > div' })),
  { names: SIDES.filter(name => /^(longest-)?watch/.test(name)), parts: 'main > :is(header, .line, .hand, footer, .controls), .controls button', onItsSide: 'main > header, .controls, .controls button' },
  ...[['tip-turn', 'tip-thrown', 'warn-thrown'], ['again-warn', 'again-thrown-warn']].map(names => ({ names, parts: 'main > :is(header, .line, .table, .hand, footer)' })),
  { names: ['warn-kontra', 'warn-kontra-card'], parts: 'main > :is(header, .line, .table, .hand, footer), .hand .slot, .large > *, footer > div' },
  ...[['warn', 'warn-costs', 'warn-again', 'warn-tip'], ['tally-quiet', 'tally-warn']].map(names => ({ names, parts: 'main > :is(header, .line, .table, .hand, footer), .hand .slot, footer :is(.left, .you, .counts), .table .tally' })),
  ...[['review-seeking', 'review-found'], ['review-weighing', 'review-weighed']].map(names => ({ names, parts: '.past > *, .aside > *' })),
], places = new Map();
async function moved(page, name, where) {
  const still = STILL.find(({ names }) => names.includes(name)), place = `${still?.names[0]} ${where}`;
  if (!still) return [];
  const all = await page.evaluate(({ parts, onItsSide = parts }) => [...document.querySelectorAll(innerWidth < 308 || innerHeight < 501 && innerWidth > innerHeight ? onItsSide : parts)].map(one => { const { x, y } = one.getBoundingClientRect(); return { x, y, words: one.textContent.trim().slice(0, 40) }; }), still);
  if (!places.has(place)) places.set(place, [name, all]);
  const [first, before] = places.get(place), others = all.filter(({ x, y }, at) => !before[at] || Math.hypot(x - before[at].x, y - before[at].y) > .5);
  return others.length || all.length !== before.length ? [`${others.length} of ${all.length} parts are not where they are in ${first}, "${others[0]?.words}" for one is ${others[0]?.y.toFixed(1)} from the top`] : [];
}

const wrong = [];
await rm(out, { recursive: true, force: true });
for (const { id } of SETS) await mkdir(`${out}${id}`, { recursive: true });
const server = await createServer({ root: web, logLevel: 'warn', server: { host: '127.0.0.1', port: 5199, strictPort: true, hmr: false } });
await server.listen();
const address = `http://127.0.0.1:5199/gallery.html`;

/** A page of a browser of its own that shows one picture after another, at rest. */
async function opened(size, options) {
  const { browser, page, text } = await openWindow(size, options), where = size.join('x');
  page.on('pageerror', error => wrong.push(`${where}: ${error.message}`));
  page.on('console', message => { if (['warn', 'warning', 'error'].includes(message.type()) && !message.text().startsWith('Canvas2D')) wrong.push(`${where}: ${message.text()}`); });
  const show = async (name, cards, wide = '') => {
    await page.goto(`${address}?picture=${name}&cards=${cards}&size=${wide}`, { waitUntil: WEBKIT ? 'networkidle' : 'networkidle0' });
    await page.waitForFunction(() => document.querySelector('#app > :not(svg)'));
    await text(16);
    await page.evaluate(font => { document.body.style.fontFamily = `${font}, sans-serif`; }, FONT);
    // The line that runs down over a question stands still where it begins.
    await page.evaluate(() => { for (const motion of document.querySelector('.time')?.getAnimations() ?? []) { motion.pause(); motion.currentTime = 0; } });
    await atRest(page);
  };
  return { browser, page, show, text };
}

const shotOf = async (page, path) => `data:image/png;base64,${Buffer.from(await page.screenshot({ path })).toString('base64')}`;

/** Whether all of this picture has to be in sight, in large text too: what is told of a game with real cards and nobody sees any more goes into the next bill as well, and a card that
 * one has to look for keeps the whole table waiting. Only a page that is enlarged by half has no room for it, and in large text a laptop. */
const isWhole = (name, [width, height]) => (name in REAL || name in THERE) && width >= 320 && (width < 761 || height < 501);
const outOfSight = page => page.evaluate(() => [...document.querySelectorAll('dialog[open] .content:has(> .price), main .keys')].flatMap(({ scrollHeight, clientHeight }) => (
  scrollHeight > clientHeight + 1 ? [`the sheet, or the cards to tap on, scrolls, ${scrollHeight} in ${clientHeight}`] : [])));

/** One picture, as it is and in large text: what is wrong with it. */
async function photograph({ page, show, text }, name, cards, size) {
  const where = size.join('x'), whole = isWhole(name, size);
  await show(name, cards);
  const shot = await shotOf(page, `${out}${cards}/${name}-${where}.png`);
  const found = [...await page.evaluate(look, false), ...(whole ? await outOfSight(page) : []), ...await page.evaluate(lookAtPictures, shot), ...await page.evaluate(lookAtEdges, shot), ...await moved(page, name, `${cards} ${where}`)];
  // The colours are the same everywhere, so it is enough to read them in one engine.
  // What the marks mean may lie over the review.
  const words = WEBKIT ? { ratio: Infinity } : await wordsContrast(page, await page.evaluate(() => ['.notice', 'dialog[open]:has([data-mark])', 'dialog[open]', 'main'].find(over => document.querySelector(over))));
  if (words.ratio < 4.5) found.push(`"${words.text}" is only ${words.ratio.toFixed(2)} to 1, ${words.colour} on ${words.ground}`);
  await text(32);
  await atRest(page);
  const large = await shotOf(page, `${out}${cards}/${name}-${where}-large.png`);
  found.push(...[...await page.evaluate(look, true), ...(whole ? await outOfSight(page) : []), ...await page.evaluate(lookAtEdges, large), ...await moved(page, name, `${cards} ${where} large`)].map(what => `in large text ${what}`));
  return found;
}

/** All pictures in one window. */
async function photographAll(size) {
  const where = size.join('x'), shown = await opened(size);
  try {
    for (const { id } of SETS) for (const name of names.filter(name => isPart(name, id))) for (const what of await photograph(shown, name, id, size)) wrong.push(`${name} ${where} ${id}: ${what}`);
  } finally {
    await shown.browser.close();
  }
}

try {
  // A Chrome that hangs, as one does now and then on GitHub's Mac, says nothing of the page: a new one tries once more.
  for (const size of WINDOWS) await photographAll(size).catch(() => photographAll(size)).catch(error => wrong.push(error.stack));
  if (WINDOWS.some(([width]) => width === 1280) && (!chosen.length || chosen.includes('cards'))) {
    const { browser, page, show } = await opened([1900, 1600], { ratio: 2 });
    for (const { id } of SETS) for (const size of sizesOf(id)) {
      await show('cards', id, size);
      const shot = await shotOf(page);
      wrong.push(...[...await page.evaluate(lookAtCards, shot), ...await page.evaluate(lookAtPictures, shot)].map(what => `cards ${size} wide, ${id}: ${what}`));
      await page.screenshot({ path: `${out}${id}/cards-${size}.jpg`, type: 'jpeg', quality: 90 });
    }
    await browser.close();
  }
  for (const [width, height] of WINDOWS) for (const ratio of chosen.length ? [] : RATIOS[width] ?? []) {
    const { browser, page, show } = await opened([width, height], { ratio });
    for (const { id } of SETS) for (const name of ['speak', 'full']) {
      await show(name, id);
      wrong.push(...(await page.evaluate(lookAtPictures, await shotOf(page, `${out}${id}/${name}-${width}x${height}-${ratio}x.png`))).map(what => `${name} with ${ratio} points for one, ${id}: ${what}`));
    }
    await browser.close();
  }
} finally {
  await server.close();
}
await writeFile(`${out}report.json`, JSON.stringify(wrong, null, 2));
console.log(wrong.length ? `${wrong.length} to look at:\n${wrong.join('\n')}` : `${names.length} pictures, some with ${SETS.length} sets, in ${WINDOWS.length} windows: nothing scrolls, leaves the window, is covered, cut or hard to read`);
if (wrong.length) process.exitCode = 1;
