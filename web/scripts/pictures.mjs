/** Photographs every picture of the gallery in four windows, a small phone, a common one, a laptop and a phone on its side, into
 * test-results/pictures. In each it checks that nothing scrolls, leaves the window, is covered or cut, that every button is large enough for a
 * finger and that the words can be read; and with text twice as large that every button is still there. Phones draw and write in their own ways,
 * so GitHub runs it in Chrome with Android's font, and on a Mac in Safari's engine with that of the iPhone (.github/workflows/ci.yml), which
 * ENGINE=webkit asks for. WINDOW=390x664 asks for one window, any:
 *   node scripts/pictures.mjs [picture ...] */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { pictures } from '../gallery/pictures.js';
import { atRest, launchChrome, wordsContrast } from './browser-harness.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), out = `${web}test-results/pictures/`;
const WINDOWS = (process.env.WINDOW || '320x568 390x664 1280x720 568x268').split(' ').map(window => window.split('x').map(Number));
const WEBKIT = process.env.ENGINE === 'webkit', FONT = WEBKIT ? 'system-ui' : 'Roboto';
const chosen = process.argv.slice(2);
const names = Object.keys(pictures).filter(name => !chosen.length || chosen.includes(name));

/** What is wrong with the picture on the screen, as sentences. Runs in the page. With `large` text only the buttons are asked about. */
function look(large) {
  const wrong = new Set(), all = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, mayScroll = large || innerHeight < 501;
  const over = document.querySelector('.notice') ?? document.querySelector('dialog[open]') ?? document.querySelector('main');
  const called = element => `"${(element.getAttribute('aria-label') || element.textContent.trim() || element.className || element.tagName).slice(0, 40)}"`;
  const within = (inner, outer, beside, above = beside) => inner.left >= outer.left - beside && inner.right <= outer.right + beside && inner.top >= outer.top - above && inner.bottom <= outer.bottom + above;
  const shown = element => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !element.closest('.visually-hidden, .hurry');
  const free = (element, box, points) => points.every(([x, y]) => {
    const hit = document.elementFromPoint(box.left + x * box.width, box.top + y * box.height);
    return hit && (element.contains(hit) || hit.contains(element));
  });
  // What lets a press through is seen all the same, so for this look everything takes one.
  const solid = document.head.appendChild(document.createElement('style'));
  solid.textContent = '* { pointer-events: auto !important } .hurry, .visually-hidden { pointer-events: none !important }';

  const page = document.scrollingElement;
  if (page.scrollWidth > innerWidth || page.scrollHeight > innerHeight) wrong.add(`the page is ${page.scrollWidth} x ${page.scrollHeight} and scrolls`);
  for (const element of over.querySelectorAll('*')) {
    const { overflowX, overflowY } = getComputedStyle(element);
    if (element instanceof SVGElement || !shown(element)) continue;
    // Only a sheet in a low window may scroll, as on a phone on its side, and one in large text.
    if (element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(overflowY) && !(element.matches('.content') && mayScroll)) wrong.add(`${element.className} scrolls, ${element.scrollHeight} in ${element.clientHeight}`);
    if (element.scrollWidth > element.clientWidth + 1 && overflowX !== 'visible' && !large) wrong.add(`${called(element)} is cut, ${element.scrollWidth} in ${element.clientWidth}`);
  }

  for (const button of over.querySelectorAll('button, a[href], label')) {
    if (!shown(button)) continue;
    const box = button.getBoundingClientRect(), card = button.closest('.hand');
    if (button.closest('.content') && !within(box, button.closest('.content').getBoundingClientRect(), 1)) continue;
    if (!within(box, all, .5)) wrong.add(`the button ${called(button)} leaves the window`);
    if (!free(button, box, [[.5, .5], [.12, .15], [.88, .15], [.12, .85], [.88, .85]])) wrong.add(`the button ${called(button)} is covered`);
    if (!card && Math.min(box.width, box.height) < 43.9) wrong.add(`the button ${called(button)} is only ${box.width.toFixed(1)} x ${box.height.toFixed(1)}`);
  }

  // A box may not grow over its neighbour.
  const boxes = [...over.querySelectorAll('.seat, .bubble, .naming, .you, .line')].filter(element => shown(element) && element.getClientRects().length).map(element => [element, element.getBoundingClientRect()]);
  for (const [element, box] of boxes) {
    if (!within(box, all, .5)) wrong.add(`${called(element)} leaves the window`);
    for (const [other, its] of boxes) if (element !== other && box.left < its.right - .5 && box.right > its.left + .5 && box.top < its.bottom - .5 && box.bottom > its.top + .5) wrong.add(`${called(element)} lies on ${called(other)}`);
  }

  const walker = document.createTreeWalker(over, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const parent = text.parentElement, held = parent.closest('button, a, .seat, .bubble, .you, .line, header, .sheet') ?? parent;
    const holder = getComputedStyle(held).display === 'contents' ? held.parentElement : held;
    if (!text.textContent.trim() || !shown(parent) || large && !parent.closest('button, a, label')) continue;
    const range = document.createRange(), content = parent.closest('.content')?.getBoundingClientRect();
    range.selectNodeContents(text);
    for (const box of range.getClientRects()) {
      if (content && mayScroll && !within(box, content, 1)) continue;
      const words = `"${text.textContent.trim().slice(0, 40)}"`;
      if (!within(box, all, .5)) wrong.add(`${words} leaves the window`);
      if (!within(box, holder.getBoundingClientRect(), .5, 3)) wrong.add(`${words} is wider or higher than what holds it`);
      if (!free(parent, box, [[.03, .5], [.5, .5], [.97, .5]])) wrong.add(`${words} is covered`);
    }
  }

  if (!large) for (const card of over.querySelectorAll('.card')) {
    if (!shown(card)) continue;
    const box = card.getBoundingClientRect(), ring = card.dataset.ring ? 3 : 0;
    if (!within({ left: box.left - ring, right: box.right + ring, top: box.top - ring, bottom: box.bottom + ring }, all, .5)) wrong.add(`a card leaves the window at ${box.left.toFixed()} ${box.top.toFixed()}`);
    if (!free(card.closest('.lying, button') ?? card, box, [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]])) wrong.add(`a card is covered at ${box.left.toFixed()} ${box.top.toFixed()}`);
  }
  solid.remove();
  return [...wrong];
}

const wrong = [];
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const server = await createServer({ root: web, logLevel: 'warn', server: { host: '127.0.0.1', port: 5199, strictPort: true, hmr: false } });
await server.listen();
const address = `http://127.0.0.1:5199/gallery.html`;

/** A page in Chrome, and what sets the size of the words there as a phone's settings do. */
async function inChrome({ width, height }, phone) {
  const browser = await launchChrome({ protocolTimeout: 30000 }), page = await browser.newPage(), client = await page.createCDPSession();
  await page.setViewport({ width, height, deviceScaleFactor: phone ? 2 : 1.5, isMobile: phone, hasTouch: phone });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  return { browser, page, text: pixels => client.send('Page.setFontSizes', { fontSizes: { standard: pixels, fixed: pixels } }) };
}

/** The same in Safari's engine. Playwright brings it, which only the workflow installs. */
async function inWebKit(viewport, phone) {
  const { webkit } = await import('playwright'), browser = await webkit.launch();
  const context = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1.5, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' }), page = await context.newPage();
  return { browser, page, text: pixels => page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, pixels) };
}

/** A page of a browser of its own that shows one picture after another, at rest. */
async function opened([width, height]) {
  const { browser, page, text } = await (WEBKIT ? inWebKit : inChrome)({ width, height }, width < 1000);
  page.on('pageerror', error => wrong.push(`${width}x${height}: ${error.message}`));
  page.on('console', message => { if (['warn', 'warning', 'error'].includes(message.type()) && !message.text().startsWith('Canvas2D')) wrong.push(`${width}x${height}: ${message.text()}`); });
  const show = async name => {
    await page.goto(`${address}?picture=${name}`, { waitUntil: WEBKIT ? 'networkidle' : 'networkidle0' });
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
async function photograph({ page, show, text }, name, where) {
  await show(name);
  await page.screenshot({ path: `${out}${name}-${where}.png` });
  const found = await page.evaluate(look, false);
  // The colours are the same everywhere, so it is enough to read them in one engine.
  const words = WEBKIT ? { ratio: Infinity } : await wordsContrast(page, await page.evaluate(() => ['.notice', 'dialog[open]', 'main'].find(over => document.querySelector(over))));
  if (words.ratio < 4.5) found.push(`"${words.text}" is only ${words.ratio.toFixed(2)} to 1, ${words.colour} on ${words.ground}`);
  await text(32);
  await atRest(page);
  found.push(...(await page.evaluate(look, true)).map(what => `in large text ${what}`));
  await page.screenshot({ path: `${out}${name}-${where}-large.png` });
  return found;
}

/** All pictures in one window. */
async function photographAll(size) {
  const where = size.join('x'), shown = await opened(size);
  try {
    for (const name of names) for (const what of await photograph(shown, name, where)) wrong.push(`${name} ${where}: ${what}`);
  } finally {
    await shown.browser.close();
  }
}

try {
  // A Chrome that hangs, as one does now and then on GitHub's Mac, says nothing of the page: a new one tries once more.
  for (const size of WINDOWS) await photographAll(size).catch(() => photographAll(size)).catch(error => wrong.push(error.stack));
  if (WINDOWS.some(([width]) => width === 1280) && (!chosen.length || chosen.includes('cards'))) {
    const { browser, page, show } = await opened([1280, 720]);
    await show('cards');
    await page.screenshot({ path: `${out}cards.png`, fullPage: true });
    await browser.close();
  }
} finally {
  await server.close();
}
await writeFile(`${out}report.json`, JSON.stringify(wrong, null, 2));
console.log(wrong.length ? `${wrong.length} to look at:\n${wrong.join('\n')}` : `${names.length} pictures in ${WINDOWS.length} windows: nothing scrolls, leaves the window, is covered, cut or hard to read`);
if (wrong.length) process.exitCode = 1;
