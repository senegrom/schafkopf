/** The networks of the built game, in Chrome. The one of the table comes once, is checked and kept, and makes every move of the other three, with the engine at
 * its side; it is there without a connection; where it does not come, or not whole, the engine's own player moves and the settings say so; and the choice of the
 * opponents lets it go and brings it back, or brings the large one, of which nothing is asked for before, and which a phone that has closed the page over it
 * does not load again by itself. With tips the large one is there beside it. The moves are held against the same network in Node. The cards of the large one the
 * engine counts out from the second trick on, in a worker of its own, or where that one does not come the last tricks on the page.
 * How long an answer of either takes, how long the engine counts for a card of each trick, and how long it takes over a deal with open cards, is measured too, also
 * with the processor slowed down four and six times, as on a phone; the times are written to test-results/network-times.json. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as reviews from '../gallery/reviews.js';
import { FILES } from '../network/files.js';
import { adviceFrom } from '../src/lib/advise.js';
import { helped, strong } from '../src/lib/players.js';
import { RULES } from '../src/lib/settings.js';
import { KI, OPPONENTS, SETTINGS, STRONG } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { reckonerInNode } from '../tests/fixtures/reckoner-in-node.js';
import { atRest, browserChecks, launchChrome, ownPress } from './browser-harness.mjs';
import { cardButton, dealOf, gameButton, isCard, KONTRA, LEFT, middle, NAME, NO, record, RIGHT, waitsFor, YES } from './game-page.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url));
const { check: run, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
await mkdir(results, { recursive: true });
const network = await networkInNode(), ki = await networkInNode('large'), small = helped(network), large = strong(adviceFrom({ network: ki, reckoner: reckonerInNode })), NETWORKS = [FILES.network.url, FILES.large.url];
/** What the settings say while the opponents that are chosen play, unless they are the strong ones. */
const COSTS = STRONG.costs(FILES.large.bytes);

/** What the server is asked for, and what it does with the files of the network: refuse them, hold them until `goOn`, send others, or break the connection
 * once after so many bytes. `without` is the beginning of a name that it does not have. */
const count = new Map(), refused = [], replaced = new Map(), parts = [];
let away = false, lost = false, held = null, cut = null, without = null;
const site = await serveSite({ headers: { 'Cache-Control': 'no-store' }, async intercept(name, { headers }) {
  count.set(name, (count.get(name) ?? 0) + 1);
  if (away || lost && name.startsWith('network/') || without && name.startsWith(without)) { refused.push(name); return { status: 503 }; }
  if (NETWORKS.includes(name)) {
    parts.push(headers.range ?? 'all');
    if (!held?.file || held.file.url === name) await held?.promise;
    if (cut) { const answer = { cut }; cut = null; return answer; }
  }
  return replaced.has(name) ? { body: replaced.get(name) } : undefined;
} });
/** Has the server hold the networks, or this file of them, until `held.goOn`. */
const hold = (file = null) => { held = { file }; held.promise = new Promise(goOn => { held.goOn = goOn; }); };
const browsers = new Set(), folders = [];
async function launch(options) {
  const browser = await launchChrome(options);
  browsers.add(browser);
  return browser;
}
const check = (name, body) => run(name, async () => {
  [away, lost, held, cut, without] = [false, false, null, null, null];
  count.clear(); replaced.clear(); refused.length = parts.length = 0;
  try { await body(); } finally { held?.goOn(); for (const browser of browsers) await browser.close(); browsers.clear(); }
});
const asked = file => count.get(file.url) ?? 0;

// Hands by seat, from the one who speaks first, and your seat. You play as the engine's careful player would. In the first deal Resi says Kontra against
// you, in the second she plays and answers your partner's Kontra with a Re, and in the third you play a Solo and are asked for a Tout after a Kontra.
const DEALS = {
  kontra: { seat: 1, hands: ['E10 GA SO SA E8 E9 G7 HU', 'H7 S8 S9 SK GU H9 HA SU', 'G9 GO HO H10 E7 EU H8 S7', 'EK EA G8 G10 EO GK HK S10'] },
  re: { seat: 3, hands: ['EA G8 H9 S7 EO GO HO SU', 'E10 G7 GA S9 E8 G9 S8 SK', 'GK HK HA SA E7 H8 H10 SO', 'E9 EU G10 S10 EK GU H7 HU'] },
};
const eveningOf = ({ seat, hands, moves = [] }) => ({ format: 1, rules: RULES, deal: 1, seat, totals: [0, 0, 0, 0], cards: cards(hands.join(' ')), moves });

/** Runs in the page ahead of the game: the evening and the settings where the game looks for them, once; how long each answer of the network takes, and each card
 * that is counted out; a page that nobody sees, until comeBack() says that somebody does, or from goAway() on; and with `isStuck` a network of which it never
 * hears that it is ready. */
function prepare({ evening, settings, isAway, isStuck }) {
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    if (evening) localStorage.setItem('schafkopf.table.v1', JSON.stringify(evening));
    if (!localStorage.getItem('schafkopf.settings.v1')) localStorage.setItem('schafkopf.settings.v1', JSON.stringify(settings));
  }
  window.answers = [];
  const { postMessage } = Worker.prototype;
  Worker.prototype.postMessage = function post(data, ...rest) {
    if (data.id !== undefined) {
      // Each worker numbers its own.
      if (!this.mine) this.addEventListener('message', ({ data: { id } }) => { const answer = this.mine.get(id); if (answer) answer.ms = performance.now() - answer.at; });
      this.mine ??= new Map();
      const answer = { what: data.what ?? 'network', at: performance.now() };
      this.mine.set(data.id, answer);
      window.answers.push(answer);
    }
    return postMessage.call(this, data, ...rest);
  };
  const { set } = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage');
  if (isStuck) Object.defineProperty(Worker.prototype, 'onmessage', { set(hear) { set.call(this, event => { if (!event.data.ready) hear(event); }); } });
  let isHidden = isAway;
  Object.defineProperty(document, 'hidden', { get: () => isHidden });
  const see = isSeen => { isHidden = !isSeen; document.dispatchEvent(new Event('visibilitychange')); };
  Object.assign(window, { comeBack: () => see(true), goAway: () => see(false) });
}
/** A page of the game on a phone, with this deal; with `isAway` it stands still until somebody comes back to it. */
async function open(browser, { deal = null, opponent = 'klein', tips = 'aus', isAway = false, isStuck = false, offline = false } = {}) {
  const page = await browser.newPage();
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(prepare, { evening: deal && eveningOf(deal), settings: { pace: 'flott', twice: false, opponent, tips }, isAway, isStuck });
  if (offline) await page.setOfflineMode(true);
  await page.goto(site.url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  return page;
}
/** Until it stands so with the network of the opponents, and with the one that gives the tips. Where it does not come to that this says what there is to be seen: which files are
 * being loaded, and which wait for that, and how many pieces are kept, if the browser's cache still answers. */
const stands = (page, state, tips = null) => page.waitForSelector(`main[data-network="${state}"]${tips ? `[data-ki="${tips}"]` : ''}`, { timeout: 60000 }).catch(async error => {
  const seen = await page.evaluate(async name => {
    const { held, pending } = await navigator.locks.query(), files = locks => locks.map(lock => lock.name.split('/').at(-1).slice(0, 12));
    const pieces = await Promise.race([caches.open(name).then(cache => cache.keys()).then(({ length }) => length), new Promise(done => { setTimeout(done, 2000, 'no answer'); })]);
    return { ...document.querySelector('main').dataset, held: files(held), pending: files(pending), pieces };
  }, `schafkopf-network-v1:${cacheOf}`);
  throw new Error(`a minute later there is ${JSON.stringify(seen)}`, { cause: error });
});
const comeBack = page => page.evaluate(() => window.comeBack());
const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));

/** Plays on until `isDone` says so of the evening, and makes the moves of the engine's careful player for you. */
async function play(page, isDone) {
  for (let step = 0; step < 4000; step++) {
    const evening = await record(page), what = await waitsFor(page);
    if (await isDone(evening, what)) return evening;
    if (!what) { await wait(25); continue; }
    if (what === 'sheet') { await ownPress(); await tap(page, 'dialog[open] .buttons button:last-child'); continue; }
    await ownPress();
    const now = await record(page), deal = dealOf(now);
    if (deal.turn() !== 0) continue;
    const move = deal.plain(.5);
    if (move === YES) await ownPress(true);
    if (what === 'name') await tap(page, gameButton(move - NAME));
    if (isCard(move)) await tap(page, cardButton(move)).catch(() => {});
    else if (await page.$(RIGHT) || move === NO) await tap(page, move === NO ? LEFT : RIGHT);
    await wait(40);
  }
  throw new Error('it does not go on');
}
/** The moves of the other three in this deal, each with the one the network makes there, with the engine at its side. */
async function theirMoves({ moves, ...evening }, player = small) {
  const deal = dealOf({ ...evening, moves: [] }), made = [], { signal } = new AbortController();
  for (const move of moves) {
    if (deal.turn() !== 0) made.push([move, await player(deal, signal)]);
    deal.play(move);
  }
  return made;
}
const isBill = (_, what) => what === 'sheet';

/** Until the settings say this of the network. */
const says = (page, words) => page.waitForFunction(words => document.querySelector('.stands').textContent === words, { timeout: 60000 }, words);
/** Opens the settings, photographs them, and says how it stands with the network there. */
async function settings(page, name) {
  await ownPress();
  await tap(page, 'header .menu');
  await page.waitForSelector(`dialog[open][aria-label="${SETTINGS}"]`);
  await atRest(page);
  if (name) await page.screenshot({ path: join(results, `network-${name}.png`) });
  return page.$eval('.stands', line => line.textContent);
}
/** Where everything stands in the settings that can be pressed, and the line. */
const places = page => page.$$eval('dialog[open] :is(button, label, a, .stands)', all => all.map(element => { const { x, y, width, height } = element.getBoundingClientRect(); return [x, y, width, height]; }));
const pick = async (page, opponent) => {
  await ownPress();
  await (await page.waitForSelector(`dialog[open] .choice ::-p-text(${OPPONENTS[opponent]})`)).tap();
};

const cacheOf = '/schafkopf/', keyOf = file => new URL(`__network__/${file.sha256}`, site.url).href;
const isKept = (page, file) => page.evaluate(async (cache, key) => Boolean(await (await caches.open(`schafkopf-network-v1:${cache}`)).match(key)), cacheOf, keyOf(file));
/** Until every piece of this file is kept. */
const isWhole = (page, file) => page.waitForFunction(async (name, key, bytes) => {
  const cache = await caches.open(name);
  let from = 0;
  for (let piece; from < bytes && (piece = await (await cache.match(from ? `${key}/${from}` : key))?.blob()); from += piece.size);
  return from === bytes;
}, { timeout: 60000, polling: 100 }, `schafkopf-network-v1:${cacheOf}`, keyOf(file), file.bytes);
/** Until these networks are noted, by their names in network/files.js, as those that a new version brings. */
const isNoted = (page, name) => page.waitForFunction(async (cache, name) => await (await (await caches.open(`schafkopf-network-v1:${cache}`)).match(new URL('__network__/played', location.href)))?.text() === name,
  { timeout: 10000, polling: 100 }, cacheOf, name);
/** Opens the settings, chooses these opponents and closes them again. */
async function pickIn(page, opponent) {
  await tap(page, 'dialog[open] .buttons button:last-child').catch(() => {});
  await settings(page);
  await pick(page, opponent);
  await tap(page, 'dialog[open] .buttons button:last-child');
}
/** Until the page has so many workers: what a network that was let go has held is free again. */
async function areWorkers(page, number) {
  for (let turn = 0; page.workers().length !== number && turn < 100; turn++) await wait(50);
  assert.equal(page.workers().length, number);
}
/** Until the whole game is stored for play without a connection. */
const isStored = page => page.waitForFunction(async () => {
  const { active } = await navigator.serviceWorker.getRegistration() ?? {};
  if (!active) return false;
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise(done => { port1.onmessage = ({ data }) => done(data.value); });
  active.postMessage({ type: 'SCHAFKOPF_SAVED' }, [port2]);
  return answer;
}, { timeout: 60000, polling: 200 });

/** Cards of the strong opponents to be counted out, with the trick in which they are played: every one of a few deals, by what their network says of the other hands;
 * and those that took longest of thousands, which stand in tests/fixtures/long-cards.json, most with every deal as likely, and some by what the network said there. */
async function cardsToCount() {
  const TRICKS = ['second trick', 'third trick', 'fourth trick', 'fifth trick', 'sixth trick', 'seventh trick'], asks = [], how = { rank: 0, signal: new AbortController().signal };
  const trickOf = deal => TRICKS[deal.view().won.reduce((sum, won) => sum + won, 0) - 1];
  for (const deal of Object.values(DEALS)) {
    const game = dealOf(eveningOf(deal));
    while (game.turn() >= 0) {
      const { move } = await adviceFrom({ network: ki, reckoner: { wake() {}, async best(position, order, hands) { asks.push({ trick: trickOf(game), position, order, hands: hands && [...hands] }); return reckonerInNode.best(position, order, hands); } } })(game, how);
      game.play(move);
    }
    game.free();
  }
  for (const { cards, moves, order, hands = null } of JSON.parse(await readFile(new URL('../tests/fixtures/long-cards.json', import.meta.url)))) {
    const game = dealOf({ rules: RULES, seat: 0, cards, moves }), { mask } = game.question();
    asks.push({ trick: `${trickOf(game)}, the longest`, position: game.position(), order: order ?? [...mask.keys()].filter(move => mask[move]), hands });
    game.free();
  }
  return asks;
}

const times = {}, longest = new Map();
/** How long the answers of its network took on this page, in milliseconds, or the cards that were counted out. */
const took = (page, wanted = 'network') => page.evaluate(wanted => window.answers.filter(({ what, ms }) => what === wanted && ms !== undefined).map(({ ms }) => ms), wanted);
/** The workers of this page that count. */
const counters = page => page.workers().filter(worker => worker.url().includes('/reckoner.worker-'));
function summary(ms) {
  const sorted = ms.toSorted((a, b) => a - b), at = part => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))]);
  return { answers: sorted.length, median: at(.5), ninetieth: at(.9), slowest: at(1) };
}

try {
  await check('the network makes every move of the other three, says Kontra and Re, and is loaded once', async () => {
    const browser = await launch();
    let answers = 0;
    for (const [name, deal] of Object.entries(DEALS)) {
      const page = await open(browser, { deal, isAway: true });
      await stands(page, 'ready');
      await comeBack(page);
      const evening = await play(page, isBill), theirs = await theirMoves(evening);
      assert.deepEqual(theirs.filter(([made, wanted]) => made !== wanted), [], name);
      const said = evening.moves.filter(move => move === KONTRA).length;
      assert.ok(said >= (name === 're' ? 2 : 1), `${name}: ${said} times Kontra or Re`);
      const answered = await took(page);
      answers += answered.length;
      times[`at the table, ${name}`] = summary(answered);
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    assert.ok(answers > 40);
    assert.deepEqual([asked(FILES.network), asked(FILES.runtime)], [1, 1], 'the second page finds it kept');
  });

  await check('a card of the strong opponents is counted out within two and a half seconds, also with the processor slowed down six times, and each device finds the same', async () => {
    const assets = await readdir(new URL('../dist/assets/', import.meta.url)), [counter, engine] = ['reckoner.worker-', 'schafkopf_bg-'].map(name => assets.find(file => file.startsWith(name))), worker = `${site.url}assets/${counter}`;
    // As below, the script runs in a page of its own. It looks for the engine beside its own address, which is that page's here.
    replaced.set(engine, await readFile(new URL(`../dist/assets/${engine}`, import.meta.url)));
    const asks = await cardsToCount(), wanted = [];
    for (const { position, order, hands } of asks) wanted.push(await reckonerInNode.best(position, order, hands && Float32Array.from(hands)));
    for (const slowed of [1, 4, 6]) {
      const browser = await launch(), page = await browser.newPage();
      await page.goto(`${site.url}LICENSE.txt`);
      if (slowed > 1) await page.emulateCPUThrottling(slowed);
      // The first card has the engine compiled.
      const { start, found } = await page.evaluate(async (worker, asks) => {
        let heard = () => {};
        window.postMessage = data => heard(data);
        const begun = performance.now();
        await import(worker);
        const ask = message => new Promise((done, fail) => {
          const begun = performance.now();
          heard = data => (data.error ? fail(new Error(data.error)) : done({ answer: data.answer, ms: performance.now() - begun }));
          window.onmessage({ data: message });
        });
        const found = [], one = ({ position, order, hands }, id) => ask({ id, what: 'best', ...position, order, hands: hands && Float32Array.from(hands) });
        await one(asks[0], 0);
        const start = performance.now() - begun;
        for (const [at, asked] of asks.entries()) found.push(await one(asked, at + 1));
        return { start, found };
      }, worker, asks);
      const byTrick = {};
      for (const [at, { ms }] of found.entries()) (byTrick[asks[at].trick] ??= []).push(ms);
      times[`a card counted out, ${slowed > 1 ? `slowed down ${slowed} times` : 'at its own speed'}`] = { start: Math.round(start), ...Object.fromEntries(Object.entries(byTrick).map(([trick, ms]) => [trick, summary(ms)])) };
      assert.deepEqual(found.map(({ answer }) => answer), wanted, 'the same cards as in Node');
      longest.set(slowed, Math.max(...found.map(({ ms }) => ms)));
      assert.ok(longest.get(slowed) < 2500, `${slowed}: ${JSON.stringify(times)}`);
      await browser.close();
    }
  });

  await check('an answer comes long before the careful player would move in its place, also with the processor slowed down, and a card of the strong opponents with all that is counted for it within three seconds', async () => {
    const assets = await readdir(new URL('../dist/assets/', import.meta.url)), [worker, loader] = ['network.worker-', 'ort-wasm-'].map(name => `${site.url}assets/${assets.find(file => file.startsWith(name))}`);
    const questions = [], late = [];
    for (const deal of Object.values(DEALS)) {
      const game = dealOf(eveningOf(deal));
      while (game.turn() >= 0) {
        const { planes, mask } = game.question(), move = await network.ask(game);
        questions.push([[...planes], [...mask]]);
        const open = [...mask.keys()].filter(one => mask[one]);
        // The most is counted in the fourth trick, where four cards are left to play after this one.
        if (game.view().won.reduce((sum, won) => sum + won, 0) > 2 && open.length > 1) late.push({ ...game.record(), order: [move, ...open.filter(one => one !== move)] });
        game.play(move);
      }
    }
    // The engine alone, for a page without the game.
    for (const name of ['schafkopf.js', 'schafkopf_bg.wasm']) replaced.set(`engine/${name}`, await readFile(new URL(`../src/wasm/${name}`, import.meta.url)));
    // Chrome slows down the thread of a page, and none of a worker's, so here the worker's script runs in a page of its own. The large network, which takes
    // its time, gets every third question.
    for (const [name, asks] of [['network', questions], ['large', questions.filter((_, at) => at % 3 === 0)]]) for (const slowed of [1, 4, 6]) {
      const browser = await launch(), page = await browser.newPage();
      await page.goto(`${site.url}LICENSE.txt`);
      if (slowed > 1) await page.emulateCPUThrottling(slowed);
      const { ready, answers } = await page.evaluate(async (worker, loader, files, name, questions) => {
        let heard = () => {};
        window.postMessage = data => heard(data);
        await import(worker);
        const ask = message => new Promise((done, fail) => {
          const begun = performance.now();
          heard = data => { if (data.failed ?? data.error) fail(new Error(data.failed ?? data.error)); else if (data.loading === undefined) done(performance.now() - begun); };
          window.onmessage({ data: message });
        });
        // Once for the download, and again as on every later visit, with the files kept.
        const load = { files, name, base: document.baseURI, loader };
        await ask(load);
        const ready = await ask(load), answers = [];
        for (const [id, [planes, mask]] of questions.entries()) answers.push(await ask({ id, planes: Uint8Array.from(planes), mask: Uint8Array.from(mask) }));
        return { ready, answers };
      }, worker, loader, FILES, name, asks);
      // What the engine counts on the page's own thread, where nothing moves meanwhile: for the small network, and where the worker does not come.
      const counts = await page.evaluate(async (engine, late, rules) => {
        const { default: init, Deal } = await import(engine);
        await init();
        return late.map(({ cards, moves, order }) => {
          const deal = Deal.restore(rules, 0, cards, moves), begun = performance.now();
          deal.counted(order, new Float32Array(96));
          return performance.now() - begun;
        });
      }, `${site.url}engine/schafkopf.js`, late, RULES);
      times[`${name === 'large' ? 'the large one, ' : ''}${slowed > 1 ? `slowed down ${slowed} times` : 'at its own speed'}`] = { ...summary(answers), start: Math.round(ready), counting: summary(counts) };
      const { median, slowest } = summary(answers), most = median + (name === 'large' ? longest.get(slowed) : 0);
      // Now and then a machine stops for a second in one of the answers, which says nothing of the longest counting. So that is added to an answer as they mostly are.
      // GitHub's machines differ by a third: the same card and answer took from 1.6 to 2.5 seconds there. The page itself waits for five.
      assert.ok(slowest < 2500 && most < 3000, `${name} ${slowed}: ${Math.round(most)}, ${JSON.stringify(summary(answers))}`);
      assert.ok(counts.length > 10 && Math.max(...counts) < 400, `${slowed}: ${JSON.stringify(summary(counts))}`);
      await browser.close();
    }
  });

  await check('what the cards of a deal come to with open hands is counted out while one looks at the first of them, also with the processor slowed down', async () => {
    const assets = await readdir(new URL('../dist/assets/', import.meta.url)), worker = `${site.url}assets/${assets.find(file => file.startsWith('reckoner.worker-'))}`;
    // The cards of the first trick take by far the longest.
    const asks = Object.values(reviews).flatMap(({ kept: { seat, cards, moves }, steps }) => steps.flatMap(({ trick }, step) => (trick === null ? [] : [{ trick, asked: { what: 'reached', rules: RULES, seat, cards, moves, step } }])));
    for (const slowed of [1, 4, 6]) {
      // As with the networks the worker's script runs in a page, which is that script's own, since it finds the engine beside itself.
      const browser = await launch(), page = await browser.newPage();
      await page.goto(worker);
      if (slowed > 1) await page.emulateCPUThrottling(slowed);
      const took = await page.evaluate(async (worker, asks) => {
        let heard = () => {};
        window.postMessage = data => heard(data);
        await import(worker);
        const took = [];
        for (const [id, { asked }] of asks.entries()) {
          const begun = performance.now(), { answer, error } = await new Promise(done => { heard = done; window.onmessage({ data: { id, ...asked } }); });
          if (error || !answer) throw new Error(error ?? 'given up');
          took.push(performance.now() - begun);
        }
        return took;
      }, worker, asks);
      const [first, later] = [trick => trick === 0, trick => trick > 0].map(is => took.filter((_, at) => is(asks[at].trick)));
      times[`a deal with open cards, ${slowed > 1 ? `slowed down ${slowed} times` : 'at its own speed'}`] = { 'the first trick': summary(first), later: summary(later) };
      assert.ok(first.length > 4 && later.length > 30 && Math.max(...later) < 2500 && Math.max(...first) < 20000, `${slowed}: ${JSON.stringify([summary(first), summary(later)])}`);
      await browser.close();
    }
  });

  await check('without a connection after the first time, the network plays and nothing is asked of the server', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'schafkopf-network-'));
    folders.push(folder);
    const first = await launch({ userDataDir: folder }), page = await open(first);
    await stands(page, 'ready');
    await isStored(page);
    assert.deepEqual([await isKept(page, FILES.network), await isKept(page, FILES.runtime)], [true, true]);
    await first.close();
    browsers.delete(first);
    away = true;
    count.clear();
    const cold = await open(await launch({ userDataDir: folder }), { deal: DEALS.kontra, offline: true, isAway: true });
    await stands(cold, 'ready');
    assert.equal(await settings(cold, 'offline'), COSTS);
    await tap(cold, 'dialog[open] .buttons button:last-child');
    await comeBack(cold);
    const evening = await play(cold, isBill);
    assert.deepEqual((await theirMoves(evening)).filter(([made, wanted]) => made !== wanted), []);
    assert.deepEqual([refused.filter(name => name !== 'sw.js'), cold.wrong], [[], []]);
  });

  await check('a network that does not come leaves the careful player at the table, and comes with the connection', async () => {
    lost = true;
    const page = await open(await launch(), { deal: DEALS.kontra });
    await stands(page, 'failed');
    assert.equal(await settings(page, 'failed'), STRONG.failed());
    await tap(page, 'dialog[open] .buttons button:last-child');
    await play(page, ({ moves }) => moves.length > 10);
    assert.deepEqual(await took(page), []);
    lost = false;
    await page.evaluate(() => { window.dispatchEvent(new Event('online')); });
    await stands(page, 'ready');
    assert.equal(await settings(page, 'ready'), COSTS);
    assert.deepEqual(page.wrong, []);
  });

  await check('a connection that breaks in the middle costs only the rest', async () => {
    cut = Math.round(.7 * FILES.network.bytes);
    const broken = cut, page = await open(await launch(), { deal: DEALS.kontra });
    await stands(page, 'failed');
    await page.evaluate(() => { window.dispatchEvent(new Event('online')); });
    await stands(page, 'ready');
    const from = Number(/^bytes=(\d+)-$/.exec(parts[1])?.[1]);
    assert.ok(parts.length === 2 && parts[0] === 'all' && from > .3 * broken && from <= broken, `asked for ${parts} after ${broken} bytes`);
    // Kept in its pieces it is as good as whole.
    away = true;
    await page.reload();
    await stands(page, 'ready');
    assert.deepEqual(page.wrong, []);
  });

  for (const [opponent, file] of [['klein', FILES.network], ['gross', FILES.large]]) await check(`while the network is on its way the game goes on, and the settings say how much of it has come: ${opponent}`, async () => {
    hold();
    const page = await open(await launch(), { deal: DEALS.kontra, opponent }), part = FILES.runtime.bytes / (FILES.runtime.bytes + file.bytes);
    await play(page, ({ moves }) => moves.length > 8);
    await page.waitForFunction(() => document.querySelector('main').dataset.network === 'loading');
    assert.equal(await settings(page, `loading-${opponent}`), STRONG.loading(part));
    await tap(page, 'dialog[open] .buttons button:last-child');
    held.goOn();
    await stands(page, 'ready');
    const { moves } = await record(page);
    await play(page, evening => evening.moves.length > moves.length + 3);
    assert.ok((await took(page)).length > 0, 'and then it plays');
    assert.deepEqual(page.wrong, []);
  });

  await check('a file that is not the network is refused and not kept', async () => {
    replaced.set(FILES.network.url, Buffer.alloc(FILES.network.bytes, 7));
    const page = await open(await launch());
    await stands(page, 'failed');
    assert.deepEqual([await isKept(page, FILES.network), await isKept(page, FILES.runtime)], [false, true]);
    replaced.clear();
    await page.reload();
    await stands(page, 'ready');
    assert.deepEqual([asked(FILES.network), asked(FILES.runtime)], [2, 1], 'only what was refused is asked for again');
  });

  await check('two windows and a page loaded again share one download', async () => {
    // Nobody moves in either: of two windows that play, one stops and lets its network go.
    const browser = await launch(), [one, other] = await Promise.all([1, 2].map(() => open(browser, { deal: DEALS.kontra, isAway: true })));
    await Promise.all([stands(one, 'ready'), stands(other, 'ready')]);
    await one.reload();
    await stands(one, 'ready');
    assert.deepEqual([asked(FILES.network), asked(FILES.runtime)], [1, 1]);
  });

  await check('the large network comes only as it is chosen, there is one at a time, and with the engine in a worker beside it it plays as in Node', async () => {
    hold(FILES.large);
    const page = await open(await launch(), { deal: DEALS.re, isAway: true });
    await stands(page, 'ready');
    assert.deepEqual([await settings(page, 'cost'), asked(FILES.large), page.workers().length], [COSTS, 0, 1]);
    const [first] = page.workers(), stood = await places(page);
    await pick(page, 'gross');
    await says(page, STRONG.loading(FILES.runtime.bytes / (FILES.runtime.bytes + FILES.large.bytes)));
    assert.deepEqual(await places(page), stood, 'nothing moves');
    held.goOn();
    await says(page, '');
    assert.deepEqual(await places(page), stood, 'nothing moves');
    await page.screenshot({ path: join(results, 'network-large.png') });
    await areWorkers(page, 1);
    assert.ok(!page.workers().includes(first), 'the small one is gone');
    // Both are kept now, so that whoever goes back and forth loads nothing again. A new version brings the one that plays, and none for the simple ones.
    for (const [opponent, words, noted] of [['klein', COSTS, 'network'], ['gross', '', 'large'], ['einfach', COSTS, ''], ['gross', '', 'large']]) {
      await pick(page, opponent);
      await says(page, words);
      await isNoted(page, noted);
    }
    await areWorkers(page, 1);
    assert.deepEqual([FILES.network, FILES.large, FILES.runtime].map(asked), [1, 1, 1]);
    await tap(page, 'dialog[open] .buttons button:last-child');
    await comeBack(page);
    const evening = await play(page, isBill);
    assert.deepEqual((await theirMoves(evening, large)).filter(([made, wanted]) => made !== wanted), []);
    const counted = await took(page, 'best');
    assert.ok(counted.length > 8 && page.workers().length === 2 && counters(page).length === 1, `${counted.length} cards counted out, ${page.workers().length} workers`);
    times['the large one, at the table'] = { ...summary(await took(page)), counting: summary(counted) };
    // For the others nobody counts, and what the worker holds is free again.
    await pickIn(page, 'klein');
    await areWorkers(page, 1);
    assert.deepEqual([counters(page), page.wrong], [[], []]);
  });

  await check('where the worker does not come that counts, the engine on the page counts the last tricks, and the game goes on', async () => {
    without = 'assets/reckoner.worker-';
    const page = await open(await launch(), { deal: DEALS.re, opponent: 'gross', isAway: true });
    await stands(page, 'ready');
    await comeBack(page);
    const evening = await play(page, isBill), nobody = { wake() {}, async best() { throw Object.assign(new Error('nobody counts'), { missing: 'failed' }); } };
    assert.deepEqual((await theirMoves(evening, strong(adviceFrom({ network: ki, reckoner: nobody })))).filter(([made, wanted]) => made !== wanted), []);
    assert.deepEqual([await took(page, 'best'), page.wrong, refused.some(name => name.startsWith(without))], [[], [], true]);
  });

  await check('with tips the large network is there beside the one of the table, for whom nothing changes, and a new version brings both; it is one and the same for the strong opponents', async () => {
    const page = await open(await launch(), { deal: DEALS.kontra, tips: 'wunsch', isAway: true });
    await stands(page, 'ready', 'ready');
    await isNoted(page, 'network large');
    assert.deepEqual([page.workers().length, await settings(page, 'both')], [2, '']);
    for (const [opponent, workers, noted, table] of [['einfach', 1, 'large', 'off'], ['gross', 1, 'large', 'ready'], ['klein', 2, 'network large', 'ready']]) {
      await pick(page, opponent);
      await stands(page, table, 'ready');
      await areWorkers(page, workers);
      await isNoted(page, noted);
    }
    assert.deepEqual([FILES.network, FILES.large, FILES.runtime].map(asked), [1, 1, 1], 'each file came once, the runtime of both as well');
    await tap(page, 'dialog[open] .buttons button:last-child');
    await comeBack(page);
    const evening = await play(page, isBill);
    assert.deepEqual((await theirMoves(evening)).filter(([made, wanted]) => made !== wanted), [], 'the small one, with the engine at its side');
    assert.deepEqual(page.wrong, []);
  });

  await check('a large network that does not come leaves the table its own', async () => {
    replaced.set(FILES.large.url, Buffer.alloc(FILES.large.bytes, 7));
    const page = await open(await launch(), { deal: DEALS.kontra, tips: 'wunsch', isAway: true });
    await stands(page, 'ready', 'failed');
    await isNoted(page, 'network');
    assert.equal(await isKept(page, FILES.large), false);
    await comeBack(page);
    const evening = await play(page, isBill);
    assert.deepEqual((await theirMoves(evening)).filter(([made, wanted]) => made !== wanted), []);
    assert.deepEqual(page.wrong, []);
  });

  await check('whoever chooses the large network while the small one is on its way waits for the large one alone', async () => {
    hold(FILES.network);
    const page = await open(await launch(), { isAway: true });
    await stands(page, 'loading');
    await settings(page);
    await pick(page, 'gross');
    await says(page, '');
    await areWorkers(page, 1);
    assert.deepEqual([await isKept(page, FILES.network), await isKept(page, FILES.large), page.wrong], [false, true, []]);
  });

  for (const needs of [{ opponent: 'gross' }, { opponent: 'einfach', tips: 'wunsch' }]) await check(`where the browser closes the page as the large network gets ready, it is only loaded again as it is chosen again: ${JSON.stringify(needs)}`, async () => {
    const isForTips = Boolean(needs.tips), browser = await launch(), page = await open(browser, { ...needs, isStuck: true }), gone = new Promise(done => { page.once('error', done); });
    await page.waitForFunction(() => localStorage.getItem('schafkopf.starting.v1'), { timeout: 60000 });
    // What gets ready is kept by then, all of it. A page that goes while the last piece is being written may leave Chrome's cache waiting for good.
    await isWhole(page, FILES.large);
    // As on a phone without memory: no page hears that it goes.
    (await page.createCDPSession()).send('Page.crash').catch(() => {});
    await gone;
    const next = await open(browser), standsSo = state => (isForTips ? stands(next, 'off', state) : stands(next, state));
    await standsSo('failed');
    // Nor at the start after that, though the player has been away meanwhile.
    await next.evaluate(() => { window.goAway(); window.comeBack(); });
    await next.reload();
    await standsSo('failed');
    // The settings speak of the opponents, and the simple ones need nothing.
    assert.deepEqual([await settings(next, isForTips ? 'cut-off-tips' : 'cut-off'), next.workers().length], [isForTips ? '' : STRONG.givenUp(), 0]);
    if (isForTips) {
      await tap(next, 'dialog[open] .help button');
      await ownPress();
      assert.equal(await next.$eval('dialog[open] .stands', line => line.textContent), KI.givenUp());
      await tap(next, 'dialog[open] .when button:nth-child(2)');
    } else await pick(next, 'gross');
    await standsSo('ready');
    await says(next, '');
    await next.reload();
    await standsSo('ready');
    assert.deepEqual([parts.filter(part => part === 'all').length, next.wrong], [1, []], 'and what had come is still there');
  });

  await check('a window that is opened just as the large network gets ready in another one has it too, as soon as that one has stopped for it', async () => {
    const browser = await launch(), first = await open(browser, { deal: DEALS.kontra, opponent: 'gross', isStuck: true });
    await first.waitForFunction(() => localStorage.getItem('schafkopf.starting.v1'), { timeout: 60000 });
    const second = await open(browser, { deal: DEALS.re });
    await first.waitForSelector('.notice');
    await stands(second, 'ready');
    assert.deepEqual([await second.evaluate(() => localStorage.getItem('schafkopf.starting.v1')), first.wrong, second.wrong], [null, [], []]);
  });

  await check('a window that has stopped, as the game goes on in another one, loads nothing, whatever is chosen there', async () => {
    const browser = await launch(), first = await open(browser, { deal: DEALS.kontra, isAway: true });
    await stands(first, 'ready');
    const second = await open(browser, { deal: DEALS.re });
    await first.waitForSelector('.notice');
    await areWorkers(first, 0);
    await settings(second);
    await pick(second, 'gross');
    await says(second, '');
    await areWorkers(first, 0);
    assert.deepEqual([...first.wrong, ...second.wrong], []);
  });

  await check('the simple opponents ask for nothing, the strong ones come as they are chosen, and go again', async () => {
    const page = await open(await launch(), { opponent: 'einfach' });
    await play(page, ({ moves }) => moves.length > 4);
    assert.deepEqual([asked(FILES.network), asked(FILES.large), asked(FILES.runtime), page.workers().length], [0, 0, 0, 0]);
    await stands(page, 'off');
    assert.equal(await settings(page, 'simple'), COSTS);
    await pick(page, 'klein');
    await stands(page, 'ready');
    await says(page, COSTS);
    await pick(page, 'einfach');
    await stands(page, 'off');
    await areWorkers(page, 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.settings.v1')).opponent), 'einfach');
    assert.deepEqual(page.wrong, []);
  });
} finally {
  for (const browser of browsers) await browser.close();
  await site.close();
  for (const folder of folders) await rm(folder, { recursive: true, force: true });
  await writeFile(join(results, 'network-times.json'), JSON.stringify(times, null, 2));
  for (const [how, what] of Object.entries(times)) console.log(`An answer of the network, ${how}: ${JSON.stringify(what)}`);
  await report('network checks', join(results, 'network-report.json'));
}
