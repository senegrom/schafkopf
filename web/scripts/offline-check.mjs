/** The built site with its real service worker: it is stored by itself, starts
 * in flight mode after the browser was closed, and a new version waits for the
 * player and brings along the networks that were used last. The server counts
 * every request and can refuse, drop or replace any.
 * ENGINE=webkit asks for Safari's engine, as far as its driver can do this. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TWELVE } from '../gallery/reviews.js';
import { FILES as PLAYED } from '../network/files.js';
import { adviceFrom } from '../src/lib/advise.js';
import { RULES } from '../src/lib/settings.js';
import { LOAD_UPDATE, MENU, MORE, PAGE } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { reckonerInNode } from '../tests/fixtures/reckoner-in-node.js';
import { beforeLoad, browserChecks, CARDS_THERE, launchChrome, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { dealOf } from './game-page.mjs';
import { inventory, untilStored } from './inventory.mjs';
import { serveSite } from './static-fixture-server.mjs';

const web = fileURLToPath(new URL('../', import.meta.url)), pictures = join(web, 'test-results');
const html = await readFile(join(web, 'dist/index.html'), 'utf8'), { worker, always: files } = await inventory();
const LIST = /^const FILES = (.*);$/m;
const count = new Map(), refused = [], replaced = new Map(), headers = {};
const gone = new Set();
let away = false, dropped = null;
const site = await serveSite({ headers, intercept(name, request) {
  count.set(name, (count.get(name) ?? 0) + 1);
  if (name === dropped) request.socket.destroy();
  if (away) { refused.push(request.url.slice(new URL(site.url).pathname.length)); return { status: 503 }; }
  if (gone.has(name)) return { status: 404 };
  if (replaced.has(name)) return { body: replaced.get(name) };
} });
/** What stands behind the site's address when a page is opened here. */
const OPENED = '?from=home-screen';
/** All that the game and its worker have asked for in vain. Browsers may ask for the worker itself, to see whether there is a newer one. And
 * Safari's engine asks for the page that is opened, by its address, while a worker that is not running yet is started, and leaves the answer
 * aside once the worker has given its own (WebKit, ServiceWorkerFetchTask.cpp). The worker would ask for the page by its file's name. */
const askedInVain = () => refused.filter(address => address !== 'sw.js' && !(WEBKIT && address === OPENED));
const sha = body => createHash('sha256').update(body).digest('hex');
/** The next version of the site: this one with another title and, where some are given by their names, with other networks in place of its own, which the
 * server then has no longer. */
async function publishNext(networks = {}) {
  const bodies = { 'index.html': html.replace('</title>', ' 2</title>') };
  const renamed = text => Object.entries(networks).reduce((text, [name, { sha256, url }]) => text.replaceAll(PLAYED[name].sha256, sha256).replaceAll(PLAYED[name].url, url), text);
  for (const { url } of files) {
    const text = url.endsWith('.js') ? await readFile(join(web, 'dist', url), 'utf8') : '';
    if (renamed(text) !== text) bodies[url] = renamed(text);
  }
  for (const [name, { url, body }] of Object.entries(networks)) {
    assert.ok(Object.keys(bodies).length > 1, 'the page names its networks');
    replaced.set(url, body);
    gone.add(PLAYED[name].url);
  }
  for (const [url, body] of Object.entries(bodies)) replaced.set(url, body);
  const list = files.map(file => (file.url in bodies ? { ...file, hash: sha(bodies[file.url]), bytes: Buffer.byteLength(bodies[file.url]) } : file));
  replaced.set('sw.js', renamed(worker).replace(LIST, () => `const FILES = ${JSON.stringify(list)};`));
}
/** Another network that plays: this one with the last bit of its first weight turned. Where that lies says lib/network-pack.js. */
async function anotherNetwork(name) {
  const { url } = PLAYED[name], body = /^https:/.test(url) ? Buffer.from(await (await fetch(url)).arrayBuffer()) : await readFile(join(web, url));
  body[8 + 8 * body.readUInt32LE(4) + body.readUInt32LE(8)] ^= 1;
  return { body, sha256: sha(body), url: `network/${name}-${sha(body).slice(0, 12)}.bin` };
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
  away = false; dropped = null; gone.clear(); count.clear(); replaced.clear(); refused.length = 0;
  Object.assign(headers, { 'Cache-Control': 'no-store' });
  try { await body(); } finally { for (const browser of [...browsers]) await close(browser); }
});
async function open(browser, { offline = false, browserCache = false, opponent = 'einfach', tips = 'aus' } = {}) {
  const page = await browser.newPage();
  page.errors = []; page.said = [];
  page.on('pageerror', error => page.errors.push(error.message));
  page.on('console', message => page.said.push(message.text()));
  // In Safari's engine only the server, which refuses everything, makes the flight mode.
  if (!WEBKIT) {
    await page.setViewport({ width: 390, height: 664, hasTouch: true, isMobile: true });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setCacheEnabled(browserCache);
    if (offline) await page.setOfflineMode(true);
  }
  // What the network needs is kept by the page itself, so most of these checks leave it out. What the engine's worker has counted out is noted.
  await beforeLoad(page, settings => {
    localStorage.setItem('schafkopf.settings.v1', localStorage.getItem('schafkopf.settings.v1') ?? JSON.stringify(settings));
    window.counted = [];
    const { postMessage } = Worker.prototype;
    Worker.prototype.postMessage = function post(data, ...rest) {
      if (data.what === 'best') this.addEventListener('message', ({ data: { answer } }) => window.counted.push(answer), { once: true });
      return postMessage.call(this, data, ...rest);
    };
  }, { opponent, tips });
  await page.goto(`${site.url}${OPENED}`, { waitUntil: 'domcontentloaded' });
  await started(page);
  return page;
}
const started = page => page.waitForSelector(':is(main .hand button, dialog[open] .price)', { timeout: 60000 });
/** Until the network of the opponents is there, or the one that gives the tips. Where it does not come this says what there is to be seen of it. Now and then
 * Safari's engine leaves a worker standing on its way, for no reason that shows. The page lets it go after a minute and a half and tries again, which is too long
 * to wait for here: so then, and then alone, it is loaded once more, but not in silence. */
async function isThere(page, which) {
  const isReady = () => page.waitForSelector(`main[data-${which}="ready"]`, { timeout: 60000 });
  try { await isReady(); } catch (error) {
    const seen = await page.evaluate(async () => {
      const { network, ki } = document.querySelector('main').dataset, held = await (await caches.open('schafkopf-network-v1:/schafkopf/')).keys();
      document.querySelector('.ask button')?.click();
      await new Promise(done => setTimeout(done, 200));
      return { network, ki, line: document.querySelector('main > .line').textContent, pieces: held.length, controlled: Boolean(navigator.serviceWorker?.controller) };
    });
    const told = `after a minute ${JSON.stringify(seen)}, the server was asked ${JSON.stringify([...count].filter(([name]) => name.startsWith('network/')))}, and the page has said ${JSON.stringify(page.said)}`;
    if (!WEBKIT || seen[which] !== 'loading' || page.stood) throw new Error(told, { cause: error });
    page.stood = true;
    console.log(`${told}; loaded once more`);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await started(page);
    await isReady();
  }
}
const plays = page => isThere(page, 'network'), advises = page => isThere(page, 'ki');
/** Until a new version waits, which the page is told to look for. */
async function looksForNext(page) {
  await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  await page.waitForSelector(NEXT_WAITS, { timeout: 60000 });
}
// Whoever has help on is told so there too.
const NEXT_WAITS = `header :is(${[false, true].map(help => `button[aria-label="${MENU(true, help)}"]`)})`, LOAD = 'dialog[open] .buttons button:first-child';
/** Your cards as they are read out, and all that is kept of the evening. */
const evening = page => page.evaluate(() => ({ cards: [...document.querySelectorAll('.hand button')].map(card => card.ariaLabel), record: JSON.parse(localStorage.getItem('schafkopf.table.v1')) }));
/** Waits until the whole game is on the device. */
const stored = page => untilStored(page, files);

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
    const folder = await profile(), first = await launch(folder), page = await open(first, { opponent: 'klein' });
    await plays(page);
    await stored(page);
    await close(first);
    away = true; count.clear();
    const cold = await open(await launch(folder), { offline: true });
    await plays(cold);
    assert.deepEqual([askedInVain(), cold.errors], [[], []]);
  });
  await check('whoever plays against the simple opponents has his tips in flight mode too, also for a card that the engine counts out in its worker, the same one in every browser', async () => {
    // You speak first, and have a hand to play with. Some tricks later there is a card to be counted out.
    const asked = { format: 1, rules: RULES, deal: 12, seat: 0, totals: [0, 0, 0, 0], cards: cards('HK H10 HA S8 EU EO GA SO G8 H9 SK S10 E8 EA H7 SU E7 E9 EK S7 E10 G10 H8 HO G9 GU GO SA G7 GK HU S9'), moves: [] };
    const folder = await profile(), first = await launch(folder), page = await open(first, { tips: 'wunsch' });
    await advises(page);
    await stored(page);
    await page.evaluate(evening => localStorage.setItem('schafkopf.table.v1', JSON.stringify(evening)), asked);
    await close(first);
    away = true; count.clear();
    const cold = await open(await launch(folder), { offline: true });
    await advises(cold);
    await until(cold, () => document.querySelector('.ask button:not([aria-disabled])'));
    await ownPress();
    await cold.click('.ask button');
    await until(cold, more => document.querySelector('.flag') && document.querySelector('.ask button').textContent.trim() === more, MORE, 20000);
    assert.deepEqual([askedInVain(), cold.errors, (await evening(cold)).record.moves, await cold.evaluate(() => window.counted.length)], [[], [], [], 0]);
    const deal = dealOf(asked);
    while (deal.turn() !== 0 || !deal.position()) deal.play(deal.plain(.5));
    const { moves } = deal.record(), wanted = [], reckoner = { ...reckonerInNode, best: async (...asked) => { const counted = await reckonerInNode.best(...asked); wanted.push(counted); return counted; } };
    await adviceFrom({ network: await networkInNode('large'), reckoner })(deal, { rank: 1, signal: new AbortController().signal });
    deal.free();
    await cold.evaluate(evening => localStorage.setItem('schafkopf.table.v1', JSON.stringify(evening)), { ...asked, moves });
    await cold.reload({ waitUntil: 'domcontentloaded' });
    await started(cold);
    await advises(cold);
    await until(cold, () => document.querySelector('.ask button:not([aria-disabled])'));
    await ownPress();
    await cold.click('.ask button');
    await until(cold, more => document.querySelector('.flag') && document.querySelector('.ask button').textContent.trim() === more, MORE, 20000);
    assert.deepEqual(await cold.evaluate(() => window.counted), wanted, 'as in Node');
    assert.deepEqual([askedInVain(), cold.errors, (await evening(cold)).record.moves], [[], [], moves]);
  });
  await check('a deal that is over is looked back at in flight mode too: its cards are counted out, and the KI says what it would have done, though nothing else needs it', async () => {
    const { kept: { deal, seat, cards, moves }, steps } = TWELVE, over = { format: 1, rules: RULES, deal, seat, totals: [0, 0, 0, 0], cards, moves };
    const folder = await profile(), first = await launch(folder), page = await open(first, { tips: 'wunsch' });
    await advises(page);
    await stored(page);
    await page.evaluate(([evening, settings]) => { localStorage.setItem('schafkopf.table.v1', evening); localStorage.setItem('schafkopf.settings.v1', settings); }, [over, { opponent: 'einfach', tips: 'aus' }].map(one => JSON.stringify(one)));
    await close(first);
    away = true; count.clear();
    const cold = await open(await launch(folder), { offline: true }), found = () => cold.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.deals.v1')).at(-1).found);
    await cold.waitForSelector('dialog[open] .price', { timeout: 60000 });
    await ownPress();
    await cold.click('dialog[open] .buttons button:nth-child(2)');
    await cold.waitForSelector('dialog[open] .past');
    await until(cold, () => JSON.parse(localStorage.getItem('schafkopf.deals.v1')).at(-1).found?.steps.every(({ like, costs }) => like && costs), null, 120000)
      .catch(async error => { throw new Error(`after two minutes there is ${JSON.stringify(await found())}, and the page has said ${JSON.stringify(cold.said)}`, { cause: error }); });
    assert.deepEqual((await found()).steps.map(({ reached, costs }) => [reached?.length ?? 0, costs.length > 0]), steps.map(({ reached, costs }) => [reached?.length ?? 0, costs !== null]));
    await cold.screenshot({ path: join(pictures, 'offline-review.png') });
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
    await publishNext();
    await looksForNext(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await started(page);
    assert.equal(await page.title(), old, 'loading again brings nothing new by itself');
    const other = await open(browser);
    await page.bringToFront();
    await (await page.waitForSelector(NEXT_WAITS, { timeout: 60000 })).click();
    await page.waitForSelector(LOAD);
    assert.equal(await page.$eval(LOAD, button => button.textContent.trim()), LOAD_UPDATE);
    await page.click(LOAD);
    await until(page, words => document.querySelector('dialog[open] .note')?.textContent === words, PAGE.otherWindows);
    await page.screenshot({ path: join(pictures, 'offline-update.png') });
    assert.deepEqual([await page.title(), await other.title()], [old, old]);
    await other.close();
    await ownPress();
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }), page.click(LOAD)]);
    await started(page);
    assert.equal(await page.title(), `${old} 2`);
    assert.deepEqual(await evening(page), before);
    await page.waitForSelector(`header button[aria-label="${MENU(false)}"]`);
    assert.deepEqual([page.errors, other.errors], [[], []]);
  });
  // What somebody has used, one after another, and what the page has noted of it: nothing before there were two networks, and one name before two could be used at once.
  const SMALL = { opponent: 'klein' }, LARGE = { opponent: 'gross' }, BOTH = { opponent: 'klein', tips: 'wunsch' }, USES = new Map([[SMALL, ['network']], [LARGE, ['large']], [BOTH, ['network', 'large']]]);
  for (const [used, note] of [[[SMALL], null], [[LARGE], 'large'], [[LARGE, SMALL], 'network'], [[BOTH], 'network large']]) await check(`a new version with other networks brings only those that were used last, and has them though its first start is in flight mode: ${used.map(one => USES.get(one).join(' and ')).join(', then ')}${note ? '' : ', without a note'}`, async () => {
    const last = USES.get(used.at(-1)), others = ['network', 'large'].filter(name => !last.includes(name)), ready = async (page, one) => { await plays(page); if (one.tips) await advises(page); };
    const page = await open(await launch(await profile()), used[0]), old = await page.title(), next = { network: await anotherNetwork('network'), large: await anotherNetwork('large') };
    /** Which files of a network are kept, in one piece or in many, and whether there is a note. */
    const held = async () => new Set(await page.evaluate(async () => (await (await caches.open('schafkopf-network-v1:/schafkopf/')).keys()).map(({ url }) => url.split('/__network__/')[1].split('/')[0])));
    const { runtime } = PLAYED, before = [runtime, ...used.flatMap(one => USES.get(one)).map(name => PLAYED[name])].map(({ sha256 }) => sha256);
    await ready(page, used[0]);
    for (const one of used.slice(1)) {
      await page.evaluate(settings => localStorage.setItem('schafkopf.settings.v1', JSON.stringify(settings)), one);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await started(page);
      await ready(page, one);
    }
    await stored(page);
    assert.deepEqual(await held(), new Set([...before, 'played']));
    const noted = () => page.evaluate(async () => (await (await caches.open('schafkopf-network-v1:/schafkopf/')).match(new URL('__network__/played', location.href))).text());
    assert.equal(await noted(), last.join(' '));
    if (!note) await page.evaluate(async () => { await (await caches.open('schafkopf-network-v1:/schafkopf/')).delete(new URL('__network__/played', location.href).href); });
    await publishNext(next);
    await looksForNext(page);
    // Until the new version takes over, the old one plays with its own, also when it is loaded again, and leaves the new one alone.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await started(page);
    await ready(page, used.at(-1));
    const come = last.map(name => next[name]);
    assert.deepEqual(await held(), new Set([...before, ...come.map(({ sha256 }) => sha256), 'played']));
    away = true;
    if (!WEBKIT) await page.setOfflineMode(true);
    await (await page.waitForSelector(NEXT_WAITS, { timeout: 60000 })).click();
    await page.waitForSelector(LOAD);
    await ownPress();
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }), page.click(LOAD)]);
    await started(page);
    await ready(page, used.at(-1));
    assert.deepEqual([await page.title(), await held()], [`${old} 2`, new Set([runtime.sha256, ...come.map(({ sha256 }) => sha256), 'played'])]);
    assert.deepEqual([come.map(({ url }) => count.get(url)), others.map(name => count.get(next[name].url)), askedInVain(), page.errors], [come.map(() => 1), others.map(() => undefined), [], []]);
  });
} finally {
  for (const browser of [...browsers]) await close(browser);
  await site.close();
  for (const folder of folders) await rm(folder, { recursive: true, force: true });
  await report('offline checks', join(pictures, 'offline-report.json'));
}
