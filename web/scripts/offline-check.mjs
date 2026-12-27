/** The built site with its real service worker: it is stored by itself, starts
 * in flight mode after the browser was closed, and a new version waits for the
 * player. The server counts every request and can refuse, drop or replace any.
 * ENGINE=webkit asks for Safari's engine, as far as its driver can do this. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOAD_UPDATE, MENU, PAGE } from '../src/lib/words.de.js';
import { beforeLoad, browserChecks, CARDS_THERE, launchChrome, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), pictures = join(web, 'test-results');
const worker = await readFile(join(web, 'dist/sw.js'), 'utf8'), html = await readFile(join(web, 'dist/index.html'), 'utf8');
const LIST = /^const FILES = (.*);$/m, files = JSON.parse(LIST.exec(worker)[1]);
const count = new Map(), refused = [], replaced = new Map(), headers = {};
let away = false, dropped = null;
const site = await serveSite({ headers, intercept(name, request) {
  count.set(name, (count.get(name) ?? 0) + 1);
  if (name === dropped) request.socket.destroy();
  if (away) { refused.push(request.url.slice(new URL(site.url).pathname.length)); return { status: 503 }; }
  if (replaced.has(name)) return { body: replaced.get(name) };
} });
/** What stands behind the site's address when a page is opened here. */
const OPENED = '?from=home-screen';
/** All that the game and its worker have asked for in vain. Browsers may ask for the worker itself, to see whether there is a newer one. And
 * Safari's engine asks for the page that is opened, by its address, while a worker that is not running yet is started, and leaves the answer
 * aside once the worker has given its own (WebKit, ServiceWorkerFetchTask.cpp). The worker would ask for the page by its file's name. */
const askedInVain = () => refused.filter(address => address !== 'sw.js' && !(WEBKIT && address === OPENED));
/** The next version of the site: this one with another title. */
function publishNext() {
  const body = html.replace('</title>', ' 2</title>'), hash = createHash('sha256').update(body).digest('hex');
  replaced.set('index.html', body);
  replaced.set('sw.js', worker.replace(LIST, () => `const FILES = ${JSON.stringify(files.map(file => (file.url === 'index.html' ? { ...file, hash, bytes: Buffer.byteLength(body) } : file)))};`));
}

const { check: run, report } = browserChecks(), browsers = new Set(), folders = [];
async function launch(userDataDir) {
  const browser = WEBKIT ? await (await import('playwright')).webkit.launchPersistentContext(userDataDir, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
    : await launchChrome({ userDataDir });
  browsers.add(browser);
  return browser;
}
const close = async browser => { browsers.delete(browser); await browser.close(); };
const profile = async () => { folders.push(await mkdtemp(join(tmpdir(), 'schafkopf-offline-'))); return folders.at(-1); };
const check = (name, body) => run(name, async () => {
  away = false; dropped = null; count.clear(); replaced.clear(); refused.length = 0;
  Object.assign(headers, { 'Cache-Control': 'no-store' });
  try { await body(); } finally { for (const browser of [...browsers]) await close(browser); }
});
async function open(browser, { offline = false, browserCache = false, opponent = 'einfach' } = {}) {
  const page = await browser.newPage();
  page.errors = [];
  page.on('pageerror', error => page.errors.push(error.message));
  // In Safari's engine only the server, which refuses everything, makes the flight mode.
  if (!WEBKIT) {
    await page.setViewport({ width: 390, height: 664, hasTouch: true, isMobile: true });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setCacheEnabled(browserCache);
    if (offline) await page.setOfflineMode(true);
  }
  // What the network needs is kept by the page itself, so most of these checks leave it out.
  await beforeLoad(page, opponent => localStorage.setItem('schafkopf.settings.v1', localStorage.getItem('schafkopf.settings.v1') ?? JSON.stringify({ opponent })), opponent);
  await page.goto(`${site.url}${OPENED}`, { waitUntil: 'domcontentloaded' });
  await started(page);
  return page;
}
const started = page => page.waitForSelector('main .hand button', { timeout: 60000 });
/** Your cards as they are read out, and all that is kept of the evening. */
const evening = page => page.evaluate(() => ({ cards: [...document.querySelectorAll('.hand button')].map(card => card.ariaLabel), record: JSON.parse(localStorage.getItem('schafkopf.table.v1')) }));
/** Waits until the whole game is on the device. The page is asked again and again from here: not every driver waits for a promise in it. */
async function stored(page) {
  const isStored = () => page.evaluate(async hashes => {
    if (!(await navigator.serviceWorker.getRegistration())?.active) return false;
    const cache = await caches.open('schafkopf-offline-v1:/schafkopf/');
    return (await Promise.all(hashes.map(hash => cache.match(new URL(`__offline_content__/${hash}`, location.href).href)))).every(Boolean);
  }, files.map(file => file.hash));
  for (const end = Date.now() + 60000; !await isStored(); await new Promise(done => setTimeout(done, 100))) assert.ok(Date.now() < end, 'the game is stored within a minute');
}

try {
  await mkdir(pictures, { recursive: true });
  await check('the whole game is stored by itself, and starts in flight mode after the browser was closed', async () => {
    const folder = await profile(), first = await launch(folder), page = await open(first), before = await evening(page);
    await stored(page);
    if (!WEBKIT) await (await page.createCDPSession()).send('Network.clearBrowserCache');
    await close(first);
    away = true; count.clear();
    const cold = await open(await launch(folder), { offline: true });
    assert.deepEqual(await evening(cold), before, 'the same cards');
    await cold.waitForSelector(CARDS_THERE);
    await cold.waitForSelector('footer.wide .left button', { timeout: 60000 });
    await ownPress();
    await cold.click('footer.wide .left button');
    await until(cold, count => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > count + 1, before.record.moves.length);
    await cold.screenshot({ path: join(pictures, 'offline-flight-mode.png') });
    assert.deepEqual([askedInVain(), cold.errors], [[], []]);
  });
  await check('the network is there in flight mode too, once it has come', async () => {
    const folder = await profile(), first = await launch(folder), page = await open(first, { opponent: 'stark' }), ready = 'main[data-network="ready"]';
    await page.waitForSelector(ready, { timeout: 60000 });
    await stored(page);
    await close(first);
    away = true; count.clear();
    const cold = await open(await launch(folder), { offline: true });
    await cold.waitForSelector(ready, { timeout: 60000 });
    assert.deepEqual([askedInVain(), cold.errors], [[], []]);
  });
  // Only Chrome's driver can switch the browser's own cache.
  if (!WEBKIT) await check('a first visit asks the server for each file once: the worker takes what the page has just loaded from the browser\'s cache', async () => {
    Object.assign(headers, { 'Cache-Control': 'max-age=600' }); // As GitHub Pages sends it.
    const page = await open(await launch(await profile()), { browserCache: true });
    await stored(page);
    // The page itself is loaded by its folder's address, not by its name.
    assert.deepEqual(files.filter(file => file.url !== 'index.html' && count.get(file.url) !== 1).map(file => [file.url, count.get(file.url) ?? 0]), []);
    assert.deepEqual(page.errors, []);
  });
  await check('a first visit whose connection fails for the worker is stored all the same, by itself', async () => {
    dropped = 'sw.js';
    const page = await open(await launch(await profile()));
    for (let turn = 0; !count.has('sw.js') && turn < 600; turn++) await new Promise(done => setTimeout(done, 100));
    dropped = null;
    await stored(page);
    assert.deepEqual(page.errors, []);
  });
  await check('files the browser has let go of are stored again as the connection comes back', async () => {
    const page = await open(await launch(await profile())), lost = files.filter(file => /\.(js|ico)$/.test(file.url));
    await stored(page);
    const before = new Map(count);
    await page.evaluate(async hashes => {
      const cache = await caches.open('schafkopf-offline-v1:/schafkopf/');
      for (const hash of hashes) await cache.delete(new URL(`__offline_content__/${hash}`, location.href).href);
      window.dispatchEvent(new Event('online'));
    }, lost.map(file => file.hash));
    await stored(page);
    for (const file of files) assert.equal(count.get(file.url) ?? 0, (before.get(file.url) ?? 0) + (lost.includes(file) ? 1 : 0), file.url);
  });
  await check('a new version waits for the player\'s word and for the other windows to close, and goes on with the same cards', async () => {
    const browser = await launch(await profile()), page = await open(browser), old = await page.title(), before = await evening(page);
    await stored(page);
    publishNext();
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    const menu = `header button[aria-label="${MENU(true)}"]`, load = 'dialog[open] .buttons button:first-child';
    await page.waitForSelector(menu, { timeout: 60000 });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await started(page);
    assert.equal(await page.title(), old, 'loading again brings nothing new by itself');
    const other = await open(browser);
    await page.bringToFront();
    await (await page.waitForSelector(menu, { timeout: 60000 })).click();
    await page.waitForSelector(load);
    assert.equal(await page.$eval(load, button => button.textContent.trim()), LOAD_UPDATE);
    await page.click(load);
    await until(page, words => document.querySelector('dialog[open] .note')?.textContent === words, PAGE.otherWindows);
    await page.screenshot({ path: join(pictures, 'offline-update.png') });
    assert.deepEqual([await page.title(), await other.title()], [old, old]);
    await other.close();
    await ownPress();
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }), page.click(load)]);
    await started(page);
    assert.equal(await page.title(), `${old} 2`);
    assert.deepEqual(await evening(page), before);
    await page.waitForSelector(`header button[aria-label="${MENU(false)}"]`);
    assert.deepEqual([page.errors, other.errors], [[], []]);
  });
} finally {
  for (const browser of [...browsers]) await close(browser);
  await site.close();
  for (const folder of folders) await rm(folder, { recursive: true, force: true });
  await report('offline checks', join(pictures, 'offline-report.json'));
}
