/** "Mitzählen" in the built game, in Chrome or, with ENGINE=webkit, in Safari's engine. Through a whole deal, in two phones and on one on its side, the fields say what the engine knows of the
 * record that the page keeps, and so do the names and the line over a lifted card. Whoever does not count sees nothing of it, to the last point, and the others move no later or sooner for it.
 * What becomes certain stands in the line for a moment. A press on a field opens all that is still out and stops the game, and one that was meant for the table does not. What the KI guesses is what
 * the large network says, fitted as reading.js does it, on your own turn alone, and only where it is on the device. The real table has the same sheet. The pictures are written to
 * test-results/tally. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { TWELVE } from '../gallery/reviews.js';
import { fieldsOf, guessesOf, newsOf, outOf } from '../src/lib/counting.js';
import { likely } from '../src/lib/reading.js';
import { TABLE_KEY } from '../src/lib/real-table.js';
import { RULES } from '../src/lib/settings.js';
import { freeSpoken, GUESS, guessed, HELP, liftedDoes, LINE, NAMES_THERE, newsOut, noGuess, OUT, TALLY } from '../src/lib/words.de.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { sitDownAt, tellHand } from '../tests/fixtures/real-game.js';
import { browser as storageOf } from '../tests/fixtures/storage.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until, WEBKIT } from './browser-harness.mjs';
import { cardButton, dealOf, isCard, LEFT, middle, NO, record, RIGHT } from './game-page.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}tally/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
const site = await serveSite(), browser = await launchBrowser();

const phone = (width, height) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const SMALL = phone(320, 568), PHONE = phone(390, 664), SIDE = phone(568, 268), LAPTOP = { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
/** The twelfth deal after so many cards: Resi plays with the Gras-Sau, which Sepp has, and you have said Kontra. */
function after(count) {
  const { deal, seat, cards, moves } = TWELVE.kept, at = count ? moves.findIndex((_, at) => moves.slice(0, at + 1).filter(isCard).length === count) + 1 : moves.findIndex(isCard);
  return { format: 1, rules: RULES, deal, seat, totals: [-80, 120, -220, 180], cards, moves: moves.slice(0, at) };
}

// ---- The page.
/** Runs in the page ahead of the game: the evening and the settings where it looks for them, once; and notes every line that stands there, and when each move is kept. */
function prepare({ entries }) {
  if (location.protocol === 'about:') return;
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    for (const [key, text] of entries) localStorage.setItem(key, text);
  }
  window.lines = [];
  window.kept = [];
  const note = () => { const words = document.querySelector('main > .line')?.textContent; if (words !== undefined && words !== window.lines.at(-1)?.words) window.lines.push({ words, at: performance.now() }); };
  new MutationObserver(note).observe(document, { subtree: true, childList: true, characterData: true });
  const { setItem } = Storage.prototype;
  Storage.prototype.setItem = function set(key, text) {
    if (key === 'schafkopf.table.v1') { const { deal, moves } = JSON.parse(text); window.kept.push({ at: performance.now(), deal, count: moves.length }); }
    return setItem.call(this, key, text);
  };
  let isHidden = true;
  Object.defineProperty(document, 'hidden', { get: () => isHidden });
  window.comeBack = () => { isHidden = false; document.dispatchEvent(new Event('visibilitychange')); };
}
async function open(evening, { settings = {}, device = PHONE, context = null, there = null } = {}) {
  const page = await (context ?? await openContext(browser, { ...device, ...(WEBKIT && { reducedMotion: 'reduce' }) })).newPage();
  Object.assign(page, { wrong: [], device });
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.wrong.push(message.text()); });
  if (WEBKIT) await page.setViewportSize({ width: device.width, height: device.height });
  else {
    await page.setViewport(device);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  }
  const set = { pace: 'flott', twice: true, opponent: 'einfach', tips: 'aus', offered: 3, offeredIn: null, realTips: false, ...settings };
  await beforeLoad(page, prepare, { entries: [['schafkopf.table.v1', JSON.stringify(evening)], ['schafkopf.settings.v1', JSON.stringify(set)], ...there ? [[TABLE_KEY, there]] : []] });
  await page.goto(site.url + (there ? '#tisch' : ''));
  await page.waitForSelector(there ? 'main.real' : 'main .hand button', { timeout: 60000 });
  if (!there && set.opponent !== 'einfach') await page.waitForSelector('main[data-network="ready"]', { timeout: 60000 });
  await page.evaluate(() => window.comeBack());
  return page;
}
const tap = async (page, selector) => { const place = await middle(page, selector); await (page.device.hasTouch ? page.touchscreen.tap(...place) : page.mouse.click(...place)); };
const press = async (page, selector) => { await ownPress(); await tap(page, selector); };
const count = (page, selector) => page.$$eval(selector, all => all.length), line = page => page.$eval('main > .line', line => line.textContent);
const FIELD = '.tally', OPEN = 'dialog[open]', DONE = `${OPEN} .buttons button:last-child`, GUESSES = `${OPEN} .buttons button:first-child`, sheetOf = name => page => page.waitForSelector(`${OPEN}[aria-label="${name}"]`, { timeout: 10000 });
const isOut = sheetOf(OUT), isClosed = page => until(page, () => !document.querySelector('dialog[open]'));
/** What the fields in sight are called, and what stands at the names. */
const seen = page => page.evaluate(() => [[...document.querySelectorAll('.tally')].filter(one => one.checkVisibility()).map(one => one.getAttribute('aria-label')), [...document.querySelectorAll('.free')].filter(one => one.checkVisibility()).map(one => one.getAttribute('aria-label'))]);
/** What of the words in the fields does not fit into them. This is the machine's own font, which is wider than those of the phones; all else of the table is looked over with these in the gallery
 * (pictures.mjs) and through whole deals (deals.mjs). */
const cut = page => page.evaluate(() => [...document.querySelectorAll('.tally')].filter(one => one.checkVisibility()).flatMap(field => {
  const { left, top, right, bottom } = field.getBoundingClientRect(), walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT), found = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const box of range.getClientRects()) if (box.left < left || box.right > right || box.top < top - 3 || box.bottom > bottom + 3) found.push(text.textContent);
  }
  return found;
}));
/** The same as the engine has it from the record that the page keeps. */
async function known(page) {
  const evening = await record(page), deal = dealOf(evening);
  try {
    const tally = deal.tally(), view = deal.view(), { spoken } = fieldsOf(tally, view);
    return { deal: evening.deal, tally, view, seen: [page.device === SIDE ? [spoken.join(' ')] : spoken, [1, 2, 3].filter(place => tally.free[place].length).map(place => freeSpoken(place, tally.free[place]))],
      does: Object.fromEntries(deal.choices().map(card => [card, liftedDoes(card, deal.facts(card, true))])), plain: deal.plain(.5) };
  } finally { deal.free(); }
}
/** Until you are to play a card, or the deal is over. */
const isYours = page => until(page, () => document.querySelector('dialog[open], .spot.outline'), null, 30000);
async function openHelp(page) {
  await press(page, 'header .menu');
  await page.waitForSelector(`${OPEN} .help button`);
  await press(page, `${OPEN} .help button`);
  await sheetOf(HELP)(page);
}
/** Presses the first tick on the open sheet, and closes that. */
async function choose(page, wanted) {
  const tick = `${OPEN} label input`;
  assert.deepEqual(await page.$eval(tick, input => [input.closest('label').textContent.startsWith('Mitzählen'), input.checked]), [true, !wanted], TALLY);
  await press(page, tick);
  await until(page, wanted => document.querySelector('dialog[open] label input').checked === wanted, wanted);
  await press(page, DONE);
  await isClosed(page);
}
/** The setting as another window of this page writes it: here only the news of that comes. */
const elsewhere = (page, tally) => page.evaluate(tally => {
  const key = 'schafkopf.settings.v1', newValue = JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), tally });
  localStorage.setItem(key, newValue);
  window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }));
}, tally);
const points = async page => { await atRest(page); return Buffer.from(await page.screenshot({ type: 'png' })); };

try {
  for (const [name, device] of Object.entries({ small: SMALL, phone: PHONE, side: SIDE })) await check(`through a whole deal the fields, the names and the line say what the engine knows of it: ${device.width} x ${device.height}`, async () => {
    const page = await open(after(3), { settings: { tally: true }, device });
    let turns = 0, before = null, all = [];
    for (;;) {
      await isYours(page);
      if (await count(page, OPEN)) break;
      const now = await known(page), [card] = Object.keys(now.does).map(Number);
      await until(page, wanted => JSON.stringify([...document.querySelectorAll('.free')].filter(one => one.checkVisibility()).map(one => one.getAttribute('aria-label'))) === wanted, JSON.stringify(now.seen[1]), 5000);
      assert.deepEqual(await seen(page), now.seen, `turn ${turns}`);
      await atRest(page);
      assert.deepEqual(await cut(page), [], `turn ${turns}`);
      await page.screenshot({ path: `${pictures}${name}-${turns}.png` });
      // Lifted, a card says what it does. The only one that may go is lifted by the game, and says so.
      if (Object.keys(now.does).length > 1) {
        await press(page, cardButton(card));
        assert.equal(await page.$eval(device === SIDE ? 'header p' : 'main > .line', words => words.textContent), now.does[card], `turn ${turns}`);
      }
      const { moves } = await record(page);
      await press(page, cardButton(now.plain));
      if (now.plain !== card && Object.keys(now.does).length > 1) await press(page, cardButton(now.plain));
      await until(page, count => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > count, moves.length, 5000);
      turns += 1;
    }
    assert.ok(turns >= 6, `${turns} turns`);
    // Whatever the line has said of the cards has become certain in this deal.
    const evening = await record(page), first = after(3).moves.length;
    for (let at = first; at <= evening.moves.length; at += 1) {
      const deal = dealOf({ ...evening, moves: evening.moves.slice(0, at) }), tally = deal.tally(), view = deal.view();
      all = [...all, ...newsOf(before, tally, view).map(news => newsOut(news))];
      before = tally;
      deal.free();
    }
    const said = await page.evaluate(() => window.lines.map(({ words }) => words)), news = said.filter(words => / mehr( draußen)?$/.test(words) || / hat die \S+-Sau$/.test(words));
    assert.deepEqual([news.filter(words => !all.includes(words)), await count(page, FIELD), page.wrong], [[], 0, []], 'and at the bill the fields are gone');
  });

  await check('until it is chosen there is nothing of it, once it is it is there at once, and without it again the table is what it was, to the last point', async () => {
    for (const device of [SMALL, SIDE]) {
      const page = await open(after(10), { device }), html = () => page.$eval('main', main => main.outerHTML.replace(/ inert(="")?/g, ''));
      await isYours(page);
      const [before, drawn] = [await points(page), await html()], moves = (await record(page)).moves;
      assert.deepEqual([await seen(page), await count(page, '.free'), await count(page, 'header .help')], [[[], []], 0, 0]);
      await openHelp(page);
      await atRest(page);
      await page.screenshot({ path: `${pictures}help-${device.width}.png` });
      await choose(page, true);
      assert.deepEqual(await seen(page), (await known(page)).seen);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.settings.v1')).tally), true);
      assert.ok(!(await points(page)).equals(before));
      await openHelp(page);
      await choose(page, false);
      const now = await points(page);
      assert.equal(await html(), drawn);
      assert.deepEqual([now.equals(before), (await record(page)).moves, page.wrong], [true, moves, []]);
    }
  });

  await check('the others move neither later nor sooner while you count', async () => {
    const context = await openContext(browser, { ...PHONE, ...(WEBKIT && { reducedMotion: 'reduce' }) }), runs = [];
    for (const tally of [false, true]) {
      const page = await open(after(0), { settings: { tally, opponent: 'klein' }, context });
      for (;;) {
        await until(page, () => document.querySelector('dialog[open], footer.wide button, .spot.outline'), null, 30000);
        await ownPress();
        const evening = await record(page), deal = dealOf(evening), turn = deal.turn(), move = turn === 0 ? deal.plain(.5) : null;
        deal.free();
        if (turn < 0) break;
        if (move !== null) {
          await tap(page, isCard(move) ? cardButton(move) : move === NO ? LEFT : RIGHT);
          if (isCard(move)) await tap(page, cardButton(move)).catch(() => {});
        }
        await wait(50);
      }
      const evening = await record(page), kept = await page.evaluate(() => window.kept), deal = dealOf({ ...evening, moves: [] }), gaps = [], at = count => kept.find(one => one.count === count)?.at;
      // How long after what was heard last each of theirs came.
      let wasHeard = false;
      evening.moves.forEach((move, index) => {
        const isTheirs = deal.turn() !== 0, isHeard = move !== NO || deal.view().phase === 'say', gap = at(index + 1) - at(index);
        deal.play(move);
        gaps.push(isTheirs && isHeard && wasHeard && Number.isFinite(gap) ? gap : null);
        wasHeard = isHeard;
      });
      deal.free();
      runs.push({ moves: evening.moves, gaps });
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    const [without, counting] = runs;
    assert.deepEqual(counting.moves, without.moves);
    const later = without.gaps.flatMap((gap, index) => (gap === null ? [] : [counting.gaps[index] - gap])), mean = later.reduce((sum, ms) => sum + ms, 0) / later.length;
    assert.ok(later.length > 12 && Math.abs(mean) < 40, `${later.map(ms => Math.round(ms))}: ${mean} on the whole`);
  });

  await check('what has become certain stands in the line for two seconds, while it is your turn already, and goes as you lift a card', async () => {
    const NEWS = newsOut({ what: 'free', places: [3], suit: null }), page = await open(after(9), { settings: { tally: true } }), says = words => until(page, words => document.querySelector('main > .line').textContent === words, words, 10000);
    // Toni has no trump, whatever he throws on the Herz-König.
    await says(NEWS);
    await page.screenshot({ path: `${pictures}news.png` });
    await says(LINE.follow);
    const lines = await page.evaluate(() => window.lines), at = lines.findIndex(({ words }) => words === NEWS), stood = lines[at + 1].at - lines[at].at;
    assert.ok(stood > 1700 && stood < 3500, `${stood} ms`);
    assert.deepEqual([await count(page, '.spot.outline'), page.wrong], [1, []]);
    const quick = await open(after(9), { settings: { tally: true } });
    await until(quick, words => document.querySelector('main > .line').textContent === words, NEWS, 10000);
    await isYours(quick);
    const { does } = await known(quick), [card] = Object.keys(does).map(Number);
    await tap(quick, cardButton(card));
    assert.equal(await line(quick), does[card]);
    await wait(2300);
    assert.deepEqual([await line(quick), quick.wrong], [does[card], []], 'and it does not come back');
  });

  await check('a press on a field opens all that is still out, whoever has the turn, and nobody plays until it is closed; one that was meant for the table does not', async () => {
    for (const device of [SMALL, SIDE]) {
      const page = await open(after(8), { settings: { tally: true, pace: 'ruhig' }, device });
      const field = device === SIDE ? `${FIELD}.small` : FIELD;
      await page.waitForSelector(field);
      const { moves } = await record(page), { tally, view } = await known(page), { rows, augen, names } = outOf(tally, view);
      await tap(page, field);
      await isOut(page);
      await atRest(page);
      await page.screenshot({ path: `${pictures}out-${device.width}.png` });
      const words = await page.$eval(`${OPEN} .content`, sheet => sheet.textContent.replace(/\s+/g, ' '));
      for (const wanted of [...rows.flatMap(({ words, spoken }) => [words, spoken]), ...augen, ...names]) assert.ok(words.includes(wanted.replace(/\s+/g, ' ')), `${wanted} in ${words}`);
      await wait(2500);
      assert.deepEqual((await record(page)).moves, moves, 'the game stands');
      await press(page, DONE);
      await isClosed(page);
      await until(page, count => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > count, moves.length, 10000);
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    const page = await open(after(10), { settings: { tally: true } });
    await isYours(page);
    // If it is switched off in another window meanwhile, the sheet is closed too, and does not hold the game unseen.
    await press(page, FIELD);
    await isOut(page);
    await elsewhere(page, false);
    await isClosed(page);
    await press(page, 'header .menu');
    await page.waitForSelector(OPEN);
    await press(page, DONE);
    await isClosed(page);
    await elsewhere(page, true);
    await page.waitForSelector(FIELD);
    await ownPress();
    const tapAfter = ms => page.evaluate(async ms => {
      const press = element => { const { x, y, width, height } = element.getBoundingClientRect(); element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x + width / 2, clientY: y + height / 2 })); };
      press(document.querySelector('.hurry'));
      await new Promise(done => setTimeout(done, ms));
      press(document.querySelector('.tally'));
      await new Promise(done => setTimeout(done, 300));
      return document.querySelector('dialog[open]') !== null;
    }, ms);
    assert.deepEqual([await tapAfter(200), await tapAfter(700)], [false, true]);
    assert.deepEqual(page.wrong, []);
  });

  await check('D opens it and Escape closes it, and neither plays', async () => {
    const page = await open(after(10), { settings: { tally: true }, device: LAPTOP });
    await isYours(page);
    const { moves } = await record(page);
    await atRest(page);
    await page.screenshot({ path: `${pictures}laptop.png` });
    await page.keyboard.press('d');
    await isOut(page);
    await atRest(page);
    await page.screenshot({ path: `${pictures}laptop-out.png` });
    await page.keyboard.press('Escape');
    await isClosed(page);
    assert.deepEqual([(await record(page)).moves, page.wrong], [moves, []]);
    const without = await open(after(10), { device: LAPTOP });
    await isYours(without);
    await without.keyboard.press('d');
    await wait(300);
    assert.equal(await count(without, OPEN), 0, 'whoever does not count has no such key');
  });

  await check('what the KI guesses is what the large network says, fitted to what is certain; on your turn alone, and without it there is no such button', async () => {
    const context = await openContext(browser, { ...PHONE, ...(WEBKIT && { reducedMotion: 'reduce' }) }), evening = after(10), { answer } = await networkInNode('large'), deal = dealOf(evening);
    const { hands } = await answer(deal.question()), tally = deal.tally(), view = deal.view();
    deal.free();
    /** The rows that the sheet has to show against these players. */
    const wanted = players => guessesOf(likely(hands, tally, players), tally, view).slice(0, Math.max(3, outOf(tally, view).who.length)).map(({ parts }) => parts.map(guessed));
    const shown = page => page.$$eval(`${OPEN} .guess tbody tr`, rows => rows.map(row => [...row.querySelectorAll('td > [aria-hidden]')].map(cell => cell.textContent)));
    const buttons = page => page.$$eval(`${OPEN} .buttons button`, all => all.map(one => one.textContent.trim()));
    // Nobody here has the network yet, and nothing is loaded for a look at the cards.
    const bare = await open(evening, { settings: { tally: true }, context });
    await isYours(bare);
    await press(bare, FIELD);
    await isOut(bare);
    await wait(500);
    assert.deepEqual([(await buttons(bare)).length, bare.workers().length, bare.wrong], [1, 0, []]);
    await bare.close();

    const strong = await open(evening, { settings: { tally: true, opponent: 'gross' }, context });
    await isYours(strong);
    await press(strong, FIELD);
    await isOut(strong);
    assert.equal((await buttons(strong))[0], GUESS);
    await press(strong, GUESSES);
    await strong.waitForSelector(`${OPEN} .guess :is(tbody, .says)`, { timeout: 20000 });
    await until(strong, () => document.querySelector('dialog[open] .guess tbody') || document.querySelector('dialog[open] .guess .says')?.textContent.includes('weiß'), null, 20000);
    assert.deepEqual(await shown(strong), wanted('gross'));
    await atRest(strong);
    await strong.screenshot({ path: `${pictures}guess.png` });
    await press(strong, GUESSES);
    await until(strong, () => !document.querySelector('dialog[open] .guess *'));
    assert.deepEqual([(await record(strong)).moves, strong.wrong], [evening.moves, []]);
    await strong.close();

    // While somebody else has the turn he alone could be asked, and what he knows is not for you.
    const early = await open(after(8), { settings: { tally: true, opponent: 'gross', pace: 'ruhig' }, context });
    await press(early, FIELD);
    await isOut(early);
    if ((await record(early)).moves.length === after(8).moves.length) {
      await press(early, GUESSES);
      await until(early, words => document.querySelector('dialog[open] .guess .says')?.textContent === words, noGuess({ missing: 'turn', part: 1 }), 5000);
    }
    await early.close();

    // Once it is on the device it comes for whoever asks, and is let go again.
    const later = await open(evening, { settings: { tally: true }, context });
    await isYours(later);
    await press(later, FIELD);
    await isOut(later);
    await until(later, words => document.querySelector('dialog[open] .buttons button').textContent.trim() === words, GUESS, 10000);
    assert.equal(later.workers().length, 0, 'not before that');
    await press(later, GUESSES);
    await until(later, () => document.querySelector('dialog[open] .guess tbody') || document.querySelector('dialog[open] .guess .says')?.textContent.includes('weiß'), null, 60000);
    assert.deepEqual(await shown(later), wanted('einfach'));
    await press(later, DONE);
    await isClosed(later);
    for (let turn = 0; later.workers().length && turn < 100; turn += 1) await wait(50);
    assert.deepEqual([later.workers().length, later.wrong], [0, []]);
  });

  await check('at the real table the same sheet is one press away, with the names of that table, and on your own turn the fields are there where no tip is', async () => {
    const storage = storageOf().window(), { table } = sitDownAt(storage), { kept: { cards, seat, moves } } = TWELVE, played = moves.filter(isCard).slice(0, 10);
    tellHand({ table }, { seat, hand: cards.slice(8 * seat, 8 * seat + 8) });
    for (const entry of [{ place: 1, move: 33 }, { place: 1, move: 35 }]) table.tell(entry);
    for (const card of played) table.tap(card);
    assert.equal(table.state.asks.place, 0);
    const there = storage.getItem(TABLE_KEY), BUTTON = 'footer > div:nth-child(3) button';
    for (const device of [SMALL, PHONE, SIDE]) {
      const page = await open(after(0), { settings: { tally: true }, device, there });
      await page.waitForSelector(`.zone ${FIELD}`);
      const tally = table.tally(), { view } = table.state, { spoken } = fieldsOf(tally, view, NAMES_THERE), out = outOf(tally, view, NAMES_THERE);
      assert.deepEqual((await seen(page))[0], spoken);
      await atRest(page);
      await page.screenshot({ path: `${pictures}there-${device.width}.png` });
      await press(page, BUTTON);
      await isOut(page);
      const words = await page.$eval(`${OPEN} .content`, sheet => sheet.textContent.replace(/\s+/g, ' '));
      for (const wanted of [...out.augen, ...out.names]) assert.ok(words.includes(wanted), `${wanted} in ${words}`);
      await atRest(page);
      await page.screenshot({ path: `${pictures}there-out-${device.width}.png` });
      await press(page, DONE);
      await isClosed(page);
      // Where the deal is told on the sheet for the bill, D lays nothing over it.
      if (device === PHONE) {
        await press(page, 'footer > div:nth-child(2) button');
        await page.waitForSelector(OPEN);
        const title = () => page.$$eval(OPEN, all => all.map(one => one.getAttribute('aria-label'))), before = await title();
        await page.keyboard.press('d');
        await wait(300);
        assert.deepEqual(await title(), before);
        await page.keyboard.press('Escape');
        await isClosed(page);
        // Switched off in another window the sheet goes with what it shows, and the table goes on.
        await page.keyboard.press('d');
        await isOut(page);
        await elsewhere(page, false);
        await isClosed(page);
        await elsewhere(page, true);
        await page.waitForSelector(`.zone ${FIELD}`);
        assert.equal(await count(page, OPEN), 0);
      }
      // Off again there is neither a field nor the button.
      await press(page, 'header .menu');
      await page.waitForSelector(`${OPEN} label input`);
      await choose(page, false);
      assert.deepEqual([await count(page, FIELD), await count(page, BUTTON), page.wrong], [0, 0, []]);
      await page.close();
    }
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the count', `${results}tally-report.json`);
}
