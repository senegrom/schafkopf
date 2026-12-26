/** For one look, not to stay: the service worker in Safari's engine. */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright';
import { LOAD_UPDATE, MENU, PAGE } from '../src/lib/words.de.js';
import { serveSite } from './static-fixture-server.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), out = join(web, 'test-results/webkit');
await mkdir(out, { recursive: true });
const worker = await readFile(join(web, 'dist/sw.js'), 'utf8'), html = await readFile(join(web, 'dist/index.html'), 'utf8');
const LIST = /^const FILES = (.*);$/m, files = JSON.parse(LIST.exec(worker)[1]);
const count = new Map(), refused = [], replaced = new Map(), headers = { 'Cache-Control': 'max-age=600' };
let away = false;
const site = await serveSite({ headers, intercept(name) {
  count.set(name, (count.get(name) ?? 0) + 1);
  if (away) { refused.push(name); return { status: 503 }; }
  if (replaced.has(name)) return { body: replaced.get(name) };
} });
const wait = ms => new Promise(done => setTimeout(done, ms));
let folder = await mkdtemp(join(tmpdir(), 'webkit-'));
const launch = async () => webkit.launchPersistentContext(folder, { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
async function open(context) {
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', error => page.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.errors.push(message.text()); });
  await page.goto(`${site.url}?from=home-screen`);
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  return page;
}
const state = page => page.evaluate(async hashes => {
  const registration = await navigator.serviceWorker?.getRegistration();
  const cache = await caches.open('schafkopf-offline-v1:/schafkopf/');
  const held = (await Promise.all(hashes.map(hash => cache.match(new URL(`__offline_content__/${hash}`, location.href).href)))).filter(Boolean).length;
  return { worker: Boolean(navigator.serviceWorker), active: registration?.active?.state, waiting: Boolean(registration?.waiting), controlled: Boolean(navigator.serviceWorker?.controller), held, of: hashes.length };
}, files.map(file => file.hash));
const evening = page => page.evaluate(() => ({ cards: [...document.querySelectorAll('.hand button')].map(card => card.ariaLabel), moves: JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length }));
let wrong = 0;
const say = (name, ok, more) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`, more === undefined ? '' : JSON.stringify(more)); if (!ok) wrong++; };
const until = async (what, met, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(200)) { const now = await met(); if (now) return now; } console.log(`never: ${what}`); return null; };
try {
  let context = await launch(), page = await open(context);
  console.log('WebKit', context.browser()?.version(), await page.evaluate(() => navigator.userAgent));
  await until('stored', async () => { const now = await state(page); return now.active === 'activated' && now.held === now.of; });
  say('the game is stored', (await state(page)).held === files.length, await state(page));
  say('each file asked of the server once', true, files.filter(file => file.url !== 'index.html' && count.get(file.url) !== 1).map(file => [file.url, count.get(file.url) ?? 0]));
  const before = await evening(page);
  say('no errors', !page.errors.length, page.errors);
  await context.close();
  away = true; refused.length = 0;
  context = await launch(); page = await open(context);
  say('it starts with the server gone, with the same cards', JSON.stringify(await evening(page)) === JSON.stringify(before), { refused, now: await state(page) });
  await page.waitForSelector('footer.wide .left button'); await wait(500);
  await page.tap('footer.wide .left button');
  say('and plays on', Boolean(await until('moves', async () => (await evening(page)).moves > 1)), page.errors);
  await page.screenshot({ path: join(out, 'offline.png') });
  await context.close();

  away = false;
  folder = await mkdtemp(join(tmpdir(), 'webkit-'));
  context = await launch(); page = await open(context);
  await until('stored', async () => { const now = await state(page); return now.active === 'activated' && now.held === now.of; });
  const kept = await evening(page), old = await page.title();
  const body = html.replace('</title>', ' 2</title>'), hash = createHash('sha256').update(body).digest('hex');
  replaced.set('index.html', body);
  replaced.set('sw.js', worker.replace(LIST, () => `const FILES = ${JSON.stringify(files.map(file => (file.url === 'index.html' ? { ...file, hash, bytes: Buffer.byteLength(body) } : file)))};`));
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  const menu = `header button[aria-label="${MENU(true)}"]`;
  say('a new version is said', Boolean(await page.waitForSelector(menu, { timeout: 60000 }).catch(() => null)), await state(page));
  await page.reload(); await page.waitForSelector('main .hand button');
  say('loading again brings nothing new', await page.title() === old, await page.title());
  const other = await open(context);
  await page.bringToFront();
  await page.tap(menu); await wait(500);
  await page.tap(`dialog[open] .buttons button:has-text("${LOAD_UPDATE}")`);
  say('refused for the other window', Boolean(await page.waitForSelector(`dialog[open] :text("${PAGE.otherWindows}")`, { timeout: 20000 }).catch(() => null)));
  await page.screenshot({ path: join(out, 'update.png') });
  await other.close(); await wait(500);
  await page.tap(`dialog[open] .buttons button:has-text("${LOAD_UPDATE}")`);
  await until('the new title', async () => (await page.title().catch(() => '')) === `${old} 2`);
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  say('the new version runs with the same cards', await page.title() === `${old} 2` && JSON.stringify(await evening(page)) === JSON.stringify(kept), await page.title());
  say('no errors', !page.errors.length, page.errors);
  await context.close();
} catch (error) { wrong++; console.log(error.stack); }
await site.close();
console.log(wrong ? `${wrong} wrong` : 'nothing wrong');
process.exit(wrong ? 1 : 0);
