/** The built site with its real service worker: it is stored by itself, starts
 * in flight mode after the browser was closed, and a new version waits for the
 * player. The server counts every request and can refuse, drop or replace any. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserChecks, launchChrome } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), pictures = join(web, 'test-results');
const worker = await readFile(join(web, 'dist/sw.js'), 'utf8'), html = await readFile(join(web, 'dist/index.html'), 'utf8');
const LIST = /^const FILES = (.*);$/m, files = JSON.parse(LIST.exec(worker)[1]);
const count = new Map(), refused = [], replaced = new Map(), headers = {};
let away = false, dropped = null;
const site = await serveSite({ headers, intercept(name, request) {
  count.set(name, (count.get(name) ?? 0) + 1);
  if (name === dropped) request.socket.destroy();
  if (away) { refused.push(name); return { status: 503 }; }
  if (replaced.has(name)) return { body: replaced.get(name) };
} });
/** The next version of the site: this one with another title. */
function publishNext() {
  const body = html.replace('</title>', ' 2</title>'), hash = createHash('sha256').update(body).digest('hex');
  replaced.set('index.html', body);
  replaced.set('sw.js', worker.replace(LIST, () => `const FILES = ${JSON.stringify(files.map(file => (file.url === 'index.html' ? { ...file, hash, bytes: Buffer.byteLength(body) } : file)))};`));
}

const { check: run, report } = browserChecks(), browsers = new Set(), folders = [];
async function launch(userDataDir) {
  const browser = await launchChrome({ userDataDir });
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
async function open(browser, { offline = false, browserCache = false } = {}) {
  const page = await browser.newPage();
  page.errors = [];
  page.on('pageerror', error => page.errors.push(error.message));
  await page.setViewport({ width: 390, height: 664, hasTouch: true, isMobile: true });
  await page.setCacheEnabled(browserCache);
  if (offline) await page.setOfflineMode(true);
  await page.goto(`${site.url}?from=home-screen`, { waitUntil: 'domcontentloaded' });
  await started(page);
  return page;
}
const started = page => page.waitForSelector('[data-ready=true]', { timeout: 60000 });
const stored = page => page.waitForFunction(async hashes => {
  if (!(await navigator.serviceWorker.getRegistration())?.active) return false;
  const cache = await caches.open('schafkopf-offline-v1:/schafkopf/');
  return (await Promise.all(hashes.map(hash => cache.match(new URL(`__offline_content__/${hash}`, location.href).href)))).every(Boolean);
}, { timeout: 60000, polling: 100 }, files.map(file => file.hash));

try {
  await mkdir(pictures, { recursive: true });
  await check('the whole game is stored by itself, and starts in flight mode after the browser was closed', async () => {
    const folder = await profile(), first = await launch(folder), page = await open(first);
    await stored(page);
    await (await page.createCDPSession()).send('Network.clearBrowserCache');
    await close(first);
    away = true; count.clear();
    const cold = await open(await launch(folder), { offline: true });
    await cold.screenshot({ path: join(pictures, 'offline-flight-mode.png') });
    // The browser may ask for the worker itself; the game must not ask for anything.
    assert.deepEqual([refused.filter(name => name !== 'sw.js'), cold.errors], [[], []]);
  });
  await check('a first visit asks the server for each file once: the worker takes what the page has just loaded from the browser\'s cache', async () => {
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
  await check('a new version waits for the player\'s word and for the other windows to close, and is there after it', async () => {
    const browser = await launch(await profile()), page = await open(browser), old = await page.title();
    await stored(page);
    publishNext();
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await page.waitForSelector('.menu i', { timeout: 60000 });
    await page.screenshot({ path: join(pictures, 'offline-update.png') });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await started(page);
    assert.equal(await page.title(), old, 'loading again brings nothing new by itself');
    const other = await open(browser);
    await page.bringToFront();
    // The menu has a dot, and behind it stands the button.
    const button = 'dialog[open] .buttons .main';
    await page.waitForSelector('.menu i', { timeout: 60000 });
    await page.click('.menu');
    await (await page.waitForSelector(button)).click();
    await page.waitForSelector('dialog[open] .note', { timeout: 60000 });
    assert.deepEqual([await page.title(), await other.title()], [old, old]);
    await other.close();
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }), page.click(button)]);
    await started(page);
    assert.equal(await page.title(), `${old} 2`);
    await page.waitForFunction(() => !document.querySelector('.menu i'), { timeout: 60000 });
    assert.deepEqual([page.errors, other.errors], [[], []]);
  });
} finally {
  for (const browser of [...browsers]) await close(browser);
  await site.close();
  for (const folder of folders) await rm(folder, { recursive: true, force: true });
  await report('offline checks', join(pictures, 'offline-report.json'));
}
