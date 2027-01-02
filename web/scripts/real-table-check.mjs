/** The real table in the built page, in Chrome or, with ENGINE=webkit, in Safari's engine: whole evenings with real cards, told by finger. The way in is in the sheet for help and
 * says what its tips load, and the deal at the other table waits. On two phones, on one on its side, where the page is enlarged by half and in large text four deals are told one after
 * another, with one that nobody plays, a Sie, Kontra and a Tout among them. After every tap the browser keeps what it should, the line asks what comes next, every card that can be told is
 * in sight under the finger and nothing else has moved; the bills are the engine's, and the dealer moves on. Each tip in one deal is what the strong opponent does there. "Zurück" goes
 * back to the first card, wrong cards and words are put right in two taps, a deal that ends early goes to the bill with what is known of it, every deal that is over is looked back at from its bill and from the menu, with the same words as at the other table, and all of it is there again after the page was loaded anew, without a connection too. Two windows, a
 * browser that keeps nothing or has no room, a broken record and one of a newer version cost nobody his game. On a laptop the keys are enough. The pictures are written to
 * test-results/real-table. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { adviceFrom } from '../src/lib/advise.js';
import { REAL_DEALS_KEY } from '../src/lib/deals.js';
import { pastOf } from '../src/lib/past.js';
import { TABLE_KEY } from '../src/lib/real-table.js';
import { REAL_KEY, toldOf } from '../src/lib/real.js';
import { showReal } from '../src/lib/real-screen.js';
import { RULES } from '../src/lib/settings.js';
import { augenSoFar, BACK, cardName, CLOSE, closedCards, EARLY, HELP, KINDS, LEAVE, LOADS_ONCE, NOT_SAVED, NONE_OVER, playerThere, PRICE, REAL_TABLE, realLine, REVIEW, REVIEW_MARKS_THERE, reviewOf, saidThere, SEATS, stepOf, SWITCHES, times, TIPS_THERE, WHOLE, WRITE, WRONG } from '../src/lib/words.de.js';
import { Real } from '../src/wasm/schafkopf.js';
import { cards } from '../tests/fixtures/cards.js';
import { Deal } from '../tests/fixtures/engine.js';
import { lookedBack } from '../tests/fixtures/looked-back.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { deals, isSame, sitDownAt, tellAll } from '../tests/fixtures/real-game.js';
import { reckonerInNode } from '../tests/fixtures/reckoner-in-node.js';
import { sentencesOf } from '../tests/fixtures/sentences.js';
import { browser as storageOf } from '../tests/fixtures/storage.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, until, WEBKIT } from './browser-harness.mjs';
import { cardButton, gameButton, isCard, KONTRA, NAME, NO, TOUT, YES } from './game-page.mjs';
import { inventory, untilStored } from './inventory.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}real-table/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
const site = await serveSite(), browser = await launchBrowser();

const phone = (width, height) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const SMALL = phone(320, 568), PHONE = phone(390, 664), SIDE = phone(568, 268), ENLARGED = phone(260, 443), LAPTOP = { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
/** An evening at the other table in which nobody moves before you have said whether you play. */
const WAITS = { format: 1, rules: RULES, deal: 12, seat: 0, totals: [-80, 120, -220, 180], cards: cards('GU GO H8 S8 E7 E8 GA HO HU HA SU SA E9 EO EK SK EA G7 G10 HK EU E10 H7 H10 S7 S9 SO S10 G8 G9 GK H9'), moves: [] };

// ---- The deals. The dealer of the first is on the right, and then you, the left one and the one opposite: at the engine's seats 0, 3, 2 and 1.
const RECORDED = deals(400), gameOf = ({ entries }) => entries.find(({ move }) => move >= NAME && move < KONTRA)?.move ?? null;
/** The first deal of this kind that is told from this seat. */
const first = (seat, is) => RECORDED.find(deal => deal.seat === seat && is(deal)) ?? assert.fail('no such deal');
const hasKontra = ({ entries }) => entries.filter(({ move }) => move === KONTRA).length, isLong = ({ entries }) => entries.length > 20;
const isThrown = ({ entries }) => entries.length > 0 && entries.every(({ move }) => move === NO), isSie = ({ entries }) => entries.at(-1)?.move === 59, isTout = deal => gameOf(deal) >= NAME + 13;
const EVENING = [first(0, deal => isLong(deal) && gameOf(deal) < NAME + 3 && hasKontra(deal) === 1), first(3, isThrown), first(2, deal => isTout(deal) && isLong(deal)), first(1, isSie)];
const SHORTER = [first(3, deal => isLong(deal) && gameOf(deal) === NAME + 3), first(2, deal => isLong(deal) && gameOf(deal) < NAME + 3 && hasKontra(deal) === 2)];

// ---- The page.
/** Runs in the page ahead of the game, once: puts the other table's evening, the settings and what this one has kept where the page looks for them. */
function prepare({ evening, settings, record, over, refuses, isFull, keys: [table, choices, own, deals] }) {
  if (location.protocol === 'about:') return;
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    localStorage.setItem(choices, JSON.stringify({ pace: 'normal', opponent: 'einfach', tips: 'aus', offered: 3, ...settings }));
    if (evening) localStorage.setItem(table, JSON.stringify(evening));
    if (record) localStorage.setItem(own, record);
    if (over) localStorage.setItem(deals, over);
  }
  if (isFull) Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  if (refuses) Object.defineProperty(globalThis, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
}
const touch = async (page, place) => { page.count += 1; await (page.device.hasTouch ? page.touchscreen.tap(...place) : page.mouse.click(...place)); };
/** A tap on what this selector finds, where a finger has to hit it. */
async function tap(page, selector) {
  const place = await page.$eval(selector, element => {
    if (element.closest('.content, .list')) element.scrollIntoView({ block: 'nearest' });
    const { x, y, width, height } = element.getBoundingClientRect(), place = [x + width / 2, y + height / 2], hit = document.elementFromPoint(...place);
    if (!element.contains(hit)) throw new Error(`"${element.getAttribute('aria-label') ?? element.textContent}" lies under ${hit?.outerHTML.slice(0, 80)}`);
    return place;
  });
  await touch(page, place);
}
/** A tap on the button of the open sheet that says this. */
async function press(page, words) {
  const at = await page.$$eval('dialog[open] button', (buttons, words) => buttons.findIndex(one => [one.getAttribute('aria-label'), one.querySelector('span')?.textContent.trim()].includes(words)), words);
  assert.ok(at >= 0, `there is no "${words}" on the sheet`);
  await page.evaluate(at => { for (const one of document.querySelectorAll('[data-meant]')) one.removeAttribute('data-meant'); document.querySelectorAll('dialog[open] button')[at].dataset.meant = 'yes'; }, at);
  await tap(page, '[data-meant]');
}
const settle = () => wait(450);

/** Opens the page, and goes to the real table unless it comes there by itself. */
async function open({ context = null, device = PHONE, evening = WAITS, realTips = false, record = null, over = null, refuses = false, isFull = false, text = 16, goes = true, hash = '' } = {}) {
  const page = await (context ?? await openContext(browser, device)).newPage();
  Object.assign(page, { wrong: [], device, count: 0, table: sitDownAt(storageOf().window()) });
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.wrong.push(message.text()); });
  // All that moves does so here, or a card that flies over what the next finger wants would not be found.
  if (!WEBKIT) await page.setViewport(device);
  await beforeLoad(page, prepare, { evening, settings: { realTips }, record, over, refuses, isFull, keys: ['schafkopf.table.v1', 'schafkopf.settings.v1', TABLE_KEY, REAL_DEALS_KEY] });
  await page.goto(site.url + hash);
  await page.waitForSelector('main');
  if (text !== 16) await enlarge(page, text);
  if (goes) await goThere(page);
  return page;
}
async function enlarge(page, pixels) {
  if (WEBKIT) return page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, pixels);
  return (await page.createCDPSession()).send('Page.setFontSizes', { fontSizes: { standard: pixels, fixed: pixels } });
}
/** Through the settings and the sheet for help. */
async function openHelp(page) {
  await settle();
  await tap(page, 'header .menu');
  await page.waitForSelector('dialog[open] .help button');
  await settle();
  await tap(page, 'dialog[open] .help button');
  await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
  await settle();
}
async function goThere(page) {
  await openHelp(page);
  await press(page, WHOLE);
  await page.waitForSelector('main.real');
  await settle();
  page.count = 0;
}
const keptBy = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key), lineOf = page => page.$eval('main > .line', line => line.textContent);

// ---- One tap after another, here and there: `page.table` is the same table without a screen, told the same.
const ROUND = [1, 2, 3, 0], HELD = { lifted: null, aside: null, sheet: null, more: 0, tips: [], ki: { state: 'off', part: 0 } };
const pictureOf = (page, aside = null) => showReal(page.table.state, { ...HELD, aside });
/** Where all that has its own place stands, and what of the cards to tap on is not where a finger can come to it. */
const layout = page => page.evaluate(() => {
  const box = element => { const { x, y, width, height } = element.getBoundingClientRect(); return [x, y, width, height].map(Math.round); };
  const zone = document.querySelector('.zone').getBoundingClientRect(), keys = [...document.querySelectorAll('.keys button')].filter(one => {
    const { left, top, right, bottom, width, height } = one.getBoundingClientRect();
    return Math.min(width, height) < 43.9 || left < 0 || right > innerWidth || top < zone.top - 1 || bottom > zone.bottom + 1 || !one.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  return { places: [...document.querySelectorAll('header, .places > li, footer > div')].map(box), hidden: keys.map(one => one.getAttribute('aria-label')), count: document.querySelectorAll('.keys button').length };
});

/** Until the page has kept what the table here has, and its line asks the same. Then nothing has moved, and what can be told is in sight. */
async function follows(page, where) {
  // The name of a deal has the time in it, which is another one here, and nobody has a tip here.
  const dealt = { ...page.table.kept.dealt, name: undefined, tipped: undefined }, picture = pictureOf(page);
  await until(page, ([key, dealt, line]) => JSON.stringify({ ...JSON.parse(localStorage.getItem(key))?.dealt, name: undefined, tipped: undefined }) === dealt && document.querySelector('main > .line').textContent === line, [TABLE_KEY, JSON.stringify(dealt), picture.line], 8000)
    .catch(async () => assert.fail(`${where}: ${JSON.stringify([await keptBy(page, TABLE_KEY), await lineOf(page)])} is not ${JSON.stringify([dealt, picture.line])}`));
  const { places, hidden, count } = await layout(page);
  page.places ??= places;
  assert.deepEqual(places, page.places, `${where}: something has moved`);
  if (picture.zone === 'keys') assert.deepEqual([count, page.device === ENLARGED ? [] : hidden], [32, []], `${where}: cards out of reach`);
  if (picture.zone !== page.zone) await settle();
  page.zone = picture.zone;
}
/** The button in the foot, or among the names, that tells this. */
const footButton = (picture, id) => `footer > div:nth-child(${picture.foot.findIndex(button => button?.id === id) + 1}) button`, whoButton = (picture, id) => `.who > div:nth-child(${picture.who.findIndex(button => button.id === id) + 1}) button`;
const keyOf = card => `.keys button[aria-label^="${cardName(card)}"]`;

/** Tells one thing, with the taps that it takes on the screen. */
async function tell(page, entry, where) {
  const { table } = page.table, { asks } = table.state, picture = pictureOf(page), { place, move } = entry;
  if (isCard(move)) {
    await tap(page, place === 0 && picture.zone === 'tip' ? cardButton(move) : keyOf(move));
    table.tap(move);
  } else if (asks.what === 'game' && move >= NAME && move < KONTRA) {
    if (move >= NAME + 13 && await page.$eval(TOUT, one => one.getAttribute('aria-checked')) !== 'true') await tap(page, TOUT);
    await tap(page, gameButton(move - NAME));
    table.tell(entry);
  } else {
    const aside = asks.asides.find(({ open }) => open.some(other => isSame(other, entry)));
    if (aside) await tap(page, footButton(picture, `aside-${aside.word}`));
    if (aside && aside.open.length > 1) { await page.waitForSelector('.who button'); await settle(); await tap(page, whoButton(pictureOf(page, aside.word), `tell-${place}`)); page.zone = null; }
    if (!aside) await tap(page, whoButton(picture, `tell-${place}`));
    table.tell(entry);
  }
  await follows(page, where);
}
/** Tells who deals, if nobody knows it yet, and the eight cards. */
async function tellHand(page, { seat, hand, number }) {
  const { table } = page.table;
  if (table.state.dealer === null) { await tap(page, `.places > li:nth-child(${ROUND.indexOf(3 - seat) + 1}) button`); table.deals(3 - seat); }
  assert.equal(table.state.dealer, 3 - seat, `deal ${number}`);
  for (const card of hand) { await tap(page, keyOf(card)); table.tap(card); await follows(page, `deal ${number}, card ${cardName(card)} in the hand`); }
}
/** Tells the rest of it as it was heard. `look` comes before every answer. */
async function tellRest(page, { entries, number }, look = () => {}) {
  const { table } = page.table, { deal } = table.state;
  while (table.state.stage === 'asks' && table.state.deal === deal) {
    const { asks } = table.state, left = entries.slice(page.table.told.length), all = [...asks.open, ...asks.asides.flatMap(({ open }) => open)], next = left.find(entry => all.some(other => isSame(entry, other)));
    if (await look(next) === 'stop') return;
    if (next) { await tell(page, next, `deal ${number}, ${JSON.stringify(next)}`); continue; }
    await tap(page, whoButton(pictureOf(page), 'nobody'));
    table.nobody();
    await follows(page, `deal ${number}, nobody plays`);
  }
}
/** The bill of this deal as the engine pays it, null if it was thrown in. */
function paidIn({ seat, cards, moves }) {
  const deal = Deal.restore(RULES, seat, cards, moves), paid = deal.bill()?.paid ?? null;
  deal.free();
  return paid;
}
/** Tells on the sheet what is still missing there of a deal that ended early, as those would who have played it. */
function tellTruth({ evening }, { seat, cards, moves }) {
  const deal = Deal.restore(RULES, seat, cards, moves), truth = toldOf(deal.bill(), deal.view().game);
  deal.free();
  for (const part of ['partner', 'points', 'schwarz', 'all', 'runs', 'kontra', 're']) if (evening.state.told[part] !== truth[part]) evening.tell(part, truth[part]);
}
/** Tells a deal without a screen, until so many answers were given. */
async function tellSome(here, deal, left) {
  await tellAll(here, deal, () => { if (!left--) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
}

// ---- Looking back.
const PAST = 'dialog[open] .past', LEFT = '.step.first button', FORTH = '.step:last-child button';
/** Where the strip is, and all that is said of that step. */
const saysThere = page => page.evaluate(() => [document.querySelector('.strip')?.getAttribute('aria-valuetext'), ...[...document.querySelectorAll('dialog[open] .says')].map(one => one.innerText.trim())]);
async function says(page, wanted, what) {
  for (const end = Date.now() + 90000; Date.now() < end && JSON.stringify(await saysThere(page)) !== JSON.stringify(wanted); await wait(50));
  assert.deepEqual(await saysThere(page), wanted, what);
}
/** The same as the page's own parts draw it, for each step of the strip. */
const drawnOf = review => pastOf(review, null, { state: 'ready', part: 1 }).columns.map(({ step }) => { const past = pastOf({ ...review, on: step }, null, { state: 'ready', part: 1 }); return [past.spoken, ...sentencesOf(past).filter(Boolean)]; });
/** The history is that of the real table alone again, with nothing left over it. */
const isAtTable = page => until(page, () => !document.querySelector('.past') && document.querySelector('main.real') && location.hash === '#tisch' && !history.state?.fills, null, 8000);
async function openMenu(page) {
  await tap(page, 'header .menu');
  await page.waitForSelector(`dialog[open][aria-label="${REAL_TABLE}"]`);
  await settle();
}
const add = (totals, paid) => totals.map((total, place) => total + (paid?.[place] ?? 0));

try {
  await check('the way in is in the sheet for help, says what the tips load, and one press leads back to a deal that has waited', async () => {
    const page = await open({ realTips: null, goes: false }), words = () => page.$eval('dialog[open] .content', sheet => sheet.textContent.replace(/\s+/g, ' '));
    await openHelp(page);
    assert.ok((await words()).includes(LOADS_ONCE(FILES.large.bytes)), await words());
    await press(page, WHOLE);
    await page.waitForSelector('main.real');
    assert.equal(new URL(page.url()).hash, '#tisch');
    // The tips are on, and all else works before the network is there.
    assert.ok(['loading', 'ready'].includes(await page.$eval('main', main => main.dataset.ki)));
    await settle();
    await tap(page, 'header .menu');
    await page.waitForSelector(`dialog[open][aria-label="${REAL_TABLE}"]`);
    await settle();
    await press(page, TIPS_THERE.aus);
    await until(page, () => document.querySelector('main').dataset.ki === 'off');
    assert.deepEqual([(await keptBy(page, 'schafkopf.settings.v1')).realTips, (await keptBy(page, 'schafkopf.settings.v1')).tips], [false, 'aus'], 'which holds for here alone');
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('dialog[open]'));
    await settle();
    await tap(page, `header button[aria-label="${LEAVE}"]`);
    await page.waitForSelector('main:not(.real) .hand button');
    assert.deepEqual([(await keptBy(page, 'schafkopf.table.v1')).moves, new URL(page.url()).hash], [[], '']);
    // The phone's own way back leads out as well.
    await openHelp(page);
    assert.ok(!(await words()).includes(LOADS_ONCE(FILES.large.bytes)));
    await press(page, WHOLE);
    await page.waitForSelector('main.real');
    await page.goBack();
    await page.waitForSelector('main:not(.real) .hand button');
    assert.deepEqual(page.wrong, []);
    // Whoever has only been given its address is told first what it loads.
    const given = await open({ realTips: null, goes: false, hash: '#tisch' });
    await given.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
    assert.deepEqual([await given.$('main.real'), await given.$eval('main', main => main.dataset.ki), given.wrong], [null, 'off', []]);
  });

  for (const [name, device, text, played] of [['320x568', SMALL, 16, EVENING], ['390x664', PHONE, 16, EVENING], ['568x268', SIDE, 16, EVENING], ['320x568-large', SMALL, 32, SHORTER], ['260x443', ENLARGED, 16, SHORTER.slice(0, 1)]]) {
    await check(`an evening told by finger at ${name}: every card in sight, nothing moves, and the bills are the engine's`, async () => {
      const page = await open({ device, text }), counts = [];
      let totals = [0, 0, 0, 0];
      for (const deal of played) {
        page.count = 0;
        await tellHand(page, deal);
        let half = 14;
        await tellRest(page, deal, async () => { if (--half === 0 && !WEBKIT) await page.screenshot({ path: `${pictures}${name}-deal-${deal.number}.png` }); });
        const paid = paidIn(deal);
        totals = add(totals, paid);
        if (paid) {
          await page.waitForSelector('dialog[open] .after');
          await atRest(page);
          await page.screenshot({ path: `${pictures}${name}-bill-${deal.number}.png` });
          await settle();
          await tap(page, 'dialog[open] .after .main');
          page.table.table.next(true);
          await until(page, () => !document.querySelector('dialog[open]'));
          await follows(page, `after deal ${deal.number}`);
        }
        assert.deepEqual([page.table.state.stage, (await keptBy(page, REAL_KEY))?.totals ?? [0, 0, 0, 0]], ['hand', totals], `deal ${deal.number}`);
        counts.push(page.count);
      }
      console.log(`  ${name}: ${counts.join(', ')} taps for the deals, with the one that writes the bill down`);
      assert.deepEqual([(await keptBy(page, 'schafkopf.table.v1')).moves, page.wrong], [[], []]);
    });
  }

  if (!WEBKIT) await check('each tip in a deal is what the strong opponent does there, from the first question on', async () => {
    const page = await open({ realTips: true }), advise = adviceFrom({ network: await networkInNode('large'), reckoner: reckonerInNode }), { signal } = new AbortController(), deal = first(1, deal => isLong(deal) && gameOf(deal) < NAME + 3 && deal.number > 2), seen = {};
    await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
    await tellHand(page, deal);
    await tellRest(page, deal, async () => {
      const { mine, dealer } = page.table.state;
      if (!mine.length) return;
      for (const { about, state: { at } } of mine) {
        const entries = page.table.table.peek(at, seen => seen.entries()), real = Real.restore(RULES, 3 - dealer, page.table.state.hand, entries), { move } = await advise(real, { rank: 1, signal });
        real.free();
        // It stands on the card, on the game or on the word; and a word that is not said has a share instead.
        const own = isCard(move) ? cardButton(move) : about === 'game' ? gameButton(move - NAME) : about === 'plays' ? '.who > div:last-child button' : `footer > div:nth-child(${pictureOf(page).foot.findIndex(button => button?.id === `aside-${about}`) + 1}) button`;
        const says = isCard(move) || about === 'game' || move !== NO;
        await page.waitForFunction(([own, says]) => { const flag = document.querySelector(`${own} .flag`); return flag && flag.classList.contains('share') !== says; }, { timeout: 20000 }, [own, says])
          .catch(() => assert.fail(`${about} after ${JSON.stringify(entries)}: no flag of ${move} on ${own}`));
        seen[about] = (seen[about] ?? 0) + 1;
        if (seen[about] === 2 || about === 'plays') await page.screenshot({ path: `${pictures}tip-${about}.png` });
      }
    });
    assert.ok(seen.plays === 1 && seen.card >= 5, JSON.stringify(seen));
    assert.deepEqual(page.wrong, []);
  });

  await check('"Zurück" goes back to the first card, and wrong ones are put right in two taps, a card at its place, any other on the sheet, and a Kontra that nobody had told', async () => {
    const page = await open({ device: SMALL }), deal = first(0, deal => isLong(deal) && gameOf(deal) < NAME + 3 && !hasKontra(deal)), { table } = page.table;
    await tellHand(page, deal);
    let left = 9;
    await tellRest(page, deal, () => (left-- ? null : 'stop'));
    // The card that lies there last, and another one that he could have.
    const trick = table.state.tricks.at(-1), place = [1, 2, 3].find(place => trick.cards[place]?.at != null), { at, card } = trick.cards[place], before = page.table.kept.dealt;
    const putRight = async (move, begin) => {
      const from = page.count;
      await begin();
      const { change } = table.state;
      await page.waitForSelector(keyOf(move));
      await settle();
      await tap(page, keyOf(move));
      table.tap(move);
      assert.equal(table.state.change, null, JSON.stringify(table.state.news));
      await until(page, ([key, dealt]) => JSON.stringify(JSON.parse(localStorage.getItem(key)).dealt) === dealt, [TABLE_KEY, JSON.stringify(page.table.kept.dealt)], 8000);
      await settle();
      return [page.count - from, change.was];
    };
    table.change(at);
    const other = table.state.change.open.map(({ move }) => move).find(move => { table.change(at); table.tap(move); const isRight = !table.state.change; if (isRight) { table.change(at); table.tap(card); } else table.back(); return isRight; });
    assert.deepEqual(page.table.kept.dealt, before);
    assert.deepEqual(await putRight(other, async () => { await tap(page, `.places > li:nth-child(${ROUND.indexOf(place) + 1}) button`); table.change(at); }), [2, card]);
    // And the same one from the sheet, which takes one tap more.
    assert.deepEqual(await putRight(card, async () => { await openChange(page); await page.$$eval('dialog[open] table button', (all, name) => { all.find(one => one.getAttribute('aria-label').includes(name)).dataset.meant = 'yes'; }, cardName(other)); await tap(page, '[data-meant]'); table.change(at); }), [3, other]);
    assert.deepEqual(page.table.kept.dealt, before);
    // Somebody else plays, with the same game and all cards that lie there; and back again.
    const { plays } = table.state, putPlayer = async place => {
      await openChange(page);
      await press(page, playerThere(table.state.plays.place));
      table.change(table.state.plays.at);
      await page.waitForSelector('.who button');
      await settle();
      const entry = { place, move: NAME - 1 };
      await tap(page, whoButton(pictureOf(page), `tell-${place}`));
      table.tell(entry);
      assert.deepEqual([table.state.change, table.state.plays?.place], [null, place], JSON.stringify(table.state.news));
      await until(page, ([key, dealt]) => JSON.stringify(JSON.parse(localStorage.getItem(key)).dealt) === dealt, [TABLE_KEY, JSON.stringify(page.table.kept.dealt)], 8000);
      await settle();
    };
    const instead = [1, 2, 3, 0].find(place => {
      if (place === plays.place) return false;
      table.change(table.state.plays.at);
      table.tell({ place, move: NAME - 1 });
      const isRight = !table.state.change;
      if (isRight) { table.change(table.state.plays.at); table.tell({ place: plays.place, move: NAME - 1 }); } else table.back();
      return isRight && JSON.stringify(page.table.kept.dealt) === JSON.stringify(before);
    });
    assert.notEqual(instead, undefined);
    await putPlayer(instead);
    await putPlayer(plays.place);
    assert.deepEqual(page.table.kept.dealt, before);
    // A Kontra that was forgotten.
    await openChange(page);
    await press(page, saidThere('kontra', null));
    table.change(table.state.kontra.at);
    await page.waitForSelector('.who button');
    await settle();
    const [who] = table.state.change.open;
    await tap(page, whoButton(pictureOf(page), `tell-${who.place}`));
    table.tell(who);
    await until(page, ([key, dealt]) => JSON.stringify(JSON.parse(localStorage.getItem(key)).dealt) === dealt, [TABLE_KEY, JSON.stringify(page.table.kept.dealt)], 8000);
    assert.equal(await page.$eval('header strong', stake => stake.textContent), times(2));
    assert.deepEqual([table.state.kontra.place, table.state.view.stake], [who.place, 2]);
    await wait(3200);
    // Two presses close upon each other on one button are one, here as everywhere.
    while (table.state.canGoBack) { await settle(); await tap(page, 'footer > div:first-child button'); table.back(); await follows(page, 'back'); }
    assert.deepEqual([table.state.hand, page.wrong], [[], []]);
  });
  async function openChange(page) {
    await tap(page, 'footer > div:last-child button');
    await page.waitForSelector(`dialog[open][aria-label="${WRONG}"]`);
    await settle();
  }

  for (const [name, device] of [['320x568', SMALL], ['390x664', PHONE], ['568x268', SIDE]]) {
    await check(`a deal that ends early at ${name} goes to the bill with what is known, is there after a reload, is written once, and comes back with "Zurück"`, async () => {
      // The first tricks were told before the page was opened: that they can be told by finger the evenings above have shown.
      const here = sitDownAt(storageOf().window()), { table, evening } = here;
      table.open(true);
      let left = 16;
      await tellAll(here, first(0, deal => isLong(deal) && gameOf(deal) < NAME + 3 && hasKontra(deal) === 1), () => { if (!left--) throw new Error('enough'); }).catch(error => { if (error.message !== 'enough') throw error; });
      const page = Object.assign(await open({ device, record: here.storage.getItem(TABLE_KEY) }), { table: here });
      await follows(page, 'the deal that was kept');
      assert.equal(await page.$$eval('footer button', (all, words) => all.filter(one => one.textContent.trim() === words).length, EARLY), 1);
      const textOf = selector => page.$eval(selector, one => one.textContent.trim());
      /** The sheet is there, with what the evening here has. */
      const isThere = async where => {
        await page.waitForSelector(`dialog[open][aria-label="${PRICE}"] .price`);
        await atRest(page);
        const { told } = evening.state, chosen = [SEATS[told.declarer], KINDS[told.kind], ...told.partner === null ? [] : [SEATS[told.partner]], ...['tout', 'schwarz', 'kontra', 're'].filter(part => told[part]).map(part => SWITCHES[part])];
        assert.deepEqual(await page.$$eval('dialog[open] button[aria-pressed="true"]', all => all.map(one => one.textContent.trim())), chosen, where);
        assert.deepEqual([await page.$eval('dialog[open] input', field => field.value), await textOf('dialog[open] .stepper b'), await textOf('dialog[open] .says')], [`${told.points ?? ''}`, `${told.runs}`, realLine(evening.state)], where);
        assert.deepEqual(await page.$$eval('dialog[open] .anew span', all => all.map(one => one.textContent)), augenSoFar(evening.state), where);
        await settle();
      };
      const begin = async where => { await tap(page, footButton(pictureOf(page), 'early')); table.early(true); await isThere(where); };
      /** "Zurück" lies over the way to the sheet, and a tap that comes close upon it there would be the second half of a double one. */
      const leave = async (words, where) => { await press(page, words); table.early(false); await until(page, () => !document.querySelector('dialog[open]')); await follows(page, where); await settle(); };
      await begin('as it is opened');
      assert.ok(evening.state.told.kontra && evening.state.priced.lacks, JSON.stringify(evening.state.told));
      await page.screenshot({ path: `${pictures}${name}-early.png` });
      // "Zurück" and the cross both lead back to the deal as long as nothing is told there.
      await leave(BACK, 'back from the sheet');
      await begin('once more');
      const { told } = evening.state;
      if (told.partner === null) {
        const partner = [1, 2, 3, 0].find(place => place !== told.declarer);
        await tap(page, `[aria-labelledby="told-partner"] .four > div:nth-child(${[0, 1, 2, 3].filter(place => place !== told.declarer).indexOf(partner) + 1}) button`);
        evening.tell('partner', partner);
      }
      await tap(page, `dialog[open] [aria-label="${stepOf('points', true)}"]`);
      evening.step('points', true);
      await isThere('with the Augen');
      await page.reload();
      page.zone = null;
      await isThere('after a reload');
      await leave(CLOSE, 'closed again');
      await begin('and what was told is there');
      const { paid } = evening.state.priced.price;
      await press(page, WRITE);
      table.finish();
      await until(page, () => !document.querySelector('dialog[open]'));
      await follows(page, 'the next deal');
      assert.deepEqual([table.state.stage, table.state.deal, (await keptBy(page, REAL_KEY)).totals], ['hand', 2, paid]);
      await settle();
      // From the menu one looks back at it: what nobody has shown lies there face down, and nothing is said of open cards.
      await openMenu(page);
      await press(page, REVIEW);
      await page.waitForSelector(PAST);
      await until(page, () => document.querySelector('.column'), null, 8000);
      await atRest(page);
      await page.screenshot({ path: `${pictures}${name}-early-review.png` });
      const kept = here.deals.all().at(-1), end = await page.$$eval('.other', rows => rows.map(row => [...row.querySelectorAll('[role="img"]')].at(-1).getAttribute('aria-label')));
      assert.ok(end.every(label => [1, 2, 3, 4, 5, 6, 7, 8].map(closedCards).includes(label)), JSON.stringify(end));
      assert.ok(kept.told && !/offenen? Karten|Resi|Sepp|Toni/.test(await page.$eval(PAST, past => past.textContent)));
      await page.goBack();
      await isAtTable(page);
      await follows(page, 'after looking back');
      await settle();
      await tap(page, 'footer > div:first-child button');
      table.back();
      await follows(page, 'back in the deal');
      assert.deepEqual([table.state.stage, (await keptBy(page, REAL_KEY)).totals, page.wrong], ['asks', [0, 0, 0, 0], []]);
    });
  }

  await check('a deal that was told is looked back at from its bill, in the words of the other table; from there one pages into the one that nobody played and the one that ended early; and the way back stays at the real table', async () => {
    // Three deals: one that ended early, one that was thrown in, and one of which the last cards are told by finger.
    const here = sitDownAt(storageOf().window()), { table } = here, { answer } = await networkInNode('large'), early = first(0, deal => isLong(deal) && gameOf(deal) < NAME + 3), whole = first(2, deal => isLong(deal) && gameOf(deal) < NAME + 3);
    table.open(true);
    await tellSome(here, early, 14);
    table.early(true);
    tellTruth(here, early);
    table.finish();
    await tellAll(here, first(3, isThrown));
    await tellSome(here, whole, 20);
    assert.deepEqual([table.state.deal, table.state.stage, here.deals.all().map(({ deal }) => deal)], [3, 'asks', [1, 2]]);
    const page = Object.assign(await open({ realTips: true, record: here.storage.getItem(TABLE_KEY), over: here.storage.getItem(REAL_DEALS_KEY) }), { table: here });
    await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
    let isShown = false;
    await tellRest(page, whole, async () => {
      if (isShown || !page.table.state.mine.some(({ about }) => about === 'card')) return;
      await page.waitForSelector('.flag', { timeout: 20000 });
      isShown = true;
    });
    await page.waitForSelector('dialog[open] .after');
    await atRest(page);
    await page.screenshot({ path: `${pictures}bill.png` });
    const kept = await keptBy(page, REAL_DEALS_KEY), wanted = [], before = await page.evaluate(() => history.length);
    assert.deepEqual(kept.map(({ deal, tipped, entries }) => [deal, tipped, entries]), here.deals.all().map(({ deal, entries }) => [deal, deal === 3 && isShown, entries]), 'and it is marked that there were tips');
    for (const deal of here.deals.all()) wanted.push(drawnOf(await lookedBack(deal, answer)));
    const isBill = async () => { await isAtTable(page); await page.waitForSelector('dialog[open] .after'); };
    const lookBack = async () => { await settle(); await press(page, REVIEW); await page.waitForSelector(PAST); await settle(); }, title = deal => page.waitForSelector(`dialog[open][aria-label="${reviewOf(deal)}"]`, { timeout: 8000 });
    await lookBack();
    await title(3);
    assert.equal(await page.evaluate(() => history.length), before + 1);
    // Once all is found no column goes any more, and it is there at once as it is opened again.
    await until(page, key => JSON.parse(localStorage.getItem(key)).at(-1).found?.steps.every(({ like, costs }) => like && costs), REAL_DEALS_KEY, 120000);
    await tap(page, '.back button');
    await isBill();
    await lookBack();
    await tap(page, '.column');
    for (const [nth, words] of wanted[2].entries()) {
      await says(page, words, `deal 3, step ${nth}`);
      if (nth === 3) { await atRest(page); await page.screenshot({ path: `${pictures}review.png` }); }
      if (nth < wanted[2].length - 1) await tap(page, FORTH);
    }
    assert.equal(await page.$eval(FORTH, one => one.getAttribute('aria-disabled')), 'true');
    // Back over the first step into the deals before.
    await tap(page, '.column');
    for (const deal of [2, 1]) {
      await settle();
      await tap(page, LEFT);
      await title(deal);
      await says(page, wanted[deal - 1].at(-1), `deal ${deal}`);
      await atRest(page);
      await page.screenshot({ path: `${pictures}review-${deal === 2 ? 'thrown' : 'early'}.png` });
    }
    for (const words of wanted[0].slice(0, -1).toReversed()) { await tap(page, LEFT); await says(page, words, 'deal 1'); }
    await until(page, left => document.querySelector(left).getAttribute('aria-disabled') === 'true', LEFT, 8000);
    // What the marks mean lies over it, and the phone's own way back closes one after the other, and leaves the bill.
    await wait(1700);
    await tap(page, '.marks button');
    await page.waitForSelector('[data-mark]');
    assert.deepEqual(await page.$$eval('dialog[open] [data-mark]', all => all.map(one => one.dataset.mark)), REVIEW_MARKS_THERE.map(({ mark }) => mark));
    await page.goBack();
    await until(page, () => !document.querySelector('[data-mark]') && document.querySelector('.past'), null, 8000);
    await page.goBack();
    await isBill();
    for (const close of [() => tap(page, '.back button'), () => page.keyboard.press('Escape'), () => page.reload()]) {
      await lookBack();
      await title(3);
      await close();
      await isBill();
    }
    assert.ok((await keptBy(page, REAL_DEALS_KEY)).every(({ found }) => found?.steps.length), 'what was found is kept');
    // Written down, and with the next deal on the table, it is there from the menu.
    await settle();
    await tap(page, 'dialog[open] .after .main');
    table.next(true);
    page.zone = null;
    await follows(page, 'the next deal');
    await settle();
    await openMenu(page);
    await atRest(page);
    await page.screenshot({ path: `${pictures}menu.png` });
    await lookBack();
    await title(3);
    await settle();
    await tap(page, '.back button');
    await isAtTable(page);
    await follows(page, 'after looking back from the menu');
    assert.deepEqual([(await keptBy(page, REAL_DEALS_KEY)).map(({ deal }) => deal), await page.evaluate(() => localStorage.getItem('schafkopf.deals.v1')), page.wrong], [[1, 2, 3], null, []]);
    // And from there the way back leads out of this table as ever.
    await page.goBack();
    await page.waitForSelector('main:not(.real)');
  });

  if (!WEBKIT) await check('without a connection all of it goes on, and after every reload it stands as it stood', async () => {
    const page = await open(), deal = SHORTER[0];
    await untilStored(page, (await inventory()).always);
    await page.setOfflineMode(true);
    await tellHand(page, deal);
    let count = 0;
    await tellRest(page, deal, async () => {
      if (count++ % 5) return;
      await page.reload();
      await page.waitForSelector('main.real');
      page.zone = null;
      await follows(page, 'after a reload');
    });
    await page.reload();
    await page.waitForSelector('dialog[open] .after');
    // On another day the page opens at the other table, and the bill is still there.
    await page.evaluate(key => { const record = JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify({ ...record, when: record.when - 13 * 3600_000 })); }, TABLE_KEY);
    await page.goto('about:blank');
    await page.goto(site.url);
    await page.waitForSelector('main:not(.real) .hand button');
    await goThere(page);
    await page.waitForSelector('dialog[open] .after');
    assert.deepEqual(page.wrong, []);
  });

  await check('where the browser keeps nothing, has no room, or has a broken record or one of a newer version, the game goes on, and the sheet says that it is not kept', async () => {
    const deal = SHORTER[0], newer = JSON.stringify({ format: 2, dealt: 'in another way' });
    for (const [how, isKept] of [[{ refuses: true }, false], [{ isFull: true }, false], [{ record: '{' }, true], [{ record: '{"format":1,"dealt":{"deal":1,"dealer":2,"hand":[1,1]}}' }, true], [{ record: newer }, false]]) {
      const page = await open(how), what = JSON.stringify(how), line = async () => assert.equal(await lineOf(page), pictureOf(page).line, what);
      const { table } = page.table;
      await tap(page, `.places > li:nth-child(${ROUND.indexOf(3 - deal.seat) + 1}) button`);
      table.deals(3 - deal.seat);
      for (const card of deal.hand) { await tap(page, keyOf(card)); table.tap(card); }
      await settle();
      await line();
      await tap(page, whoButton(pictureOf(page), 'tell-1'));
      table.tell({ place: 1, move: YES });
      await settle();
      await line();
      await tap(page, 'header .menu');
      await page.waitForSelector(`dialog[open][aria-label="${REAL_TABLE}"]`);
      const words = await page.$eval('dialog[open] .content', sheet => sheet.textContent);
      assert.deepEqual([words.includes(NOT_SAVED), words.includes(PRICE), words.includes(NONE_OVER), page.wrong], [!isKept, true, true, []], what);
      if (how.record === newer) assert.equal(await page.evaluate(key => localStorage.getItem(key), TABLE_KEY), newer);
    }
  });

  await check('of two windows the one that is behind follows, and a tap there that was meant for the older picture does nothing', async () => {
    const context = await openContext(browser, PHONE), one = await open({ context }), deal = SHORTER[0];
    await tellHand(one, deal);
    const two = await open({ context, goes: false });
    if (!await two.$('main.real')) await goThere(two);
    assert.equal(await lineOf(two), pictureOf(one).line);
    await one.bringToFront();
    await settle();
    await tell(one, { place: 1, move: YES }, 'in the first window');
    await until(two, line => document.querySelector('main > .line').textContent === line, pictureOf(one).line, 5000);
    assert.deepEqual([one.wrong, two.wrong], [[], []]);
  });

  if (!WEBKIT) await check('on a laptop the keys are enough: one Tab to the cards, the arrows from one that can be told to the next, and Backspace takes back', async () => {
    const page = await open({ device: LAPTOP }), deal = SHORTER[0], { table } = page.table;
    await tellHand(page, deal);
    await tell(page, { place: 1, move: YES }, 'who plays');
    await tell(page, { place: 1, move: NAME + 3 }, 'a Wenz');
    const { asks } = table.state, focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim());
    assert.ok(asks.place !== 0);
    for (let tabs = 0; !await page.evaluate(() => document.activeElement.closest('.keys')); tabs++) { assert.ok(tabs < 20, 'no Tab leads to the cards'); await page.keyboard.press('Tab'); }
    const from = await focused();
    await page.keyboard.press('ArrowRight');
    if (await focused() === from) await page.keyboard.press('ArrowDown');
    const to = await focused(), card = asks.open.map(({ move }) => move).find(move => to.startsWith(cardName(move)));
    assert.ok(to !== from && card !== undefined, `from ${from} to ${to}`);
    await page.keyboard.press('Enter');
    table.tap(card);
    await follows(page, 'a card by key');
    await page.keyboard.press('Backspace');
    table.back();
    await follows(page, 'Backspace');
    await page.screenshot({ path: `${pictures}laptop.png` });
    assert.deepEqual(page.wrong, []);
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the real table', `${results}real-table-report.json`);
}
