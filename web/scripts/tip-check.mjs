/** Tips in the built game, in Chrome, given by the large network whoever the opponents are. For every kind of decision, in both phones and on its side, a tip is
 * what the strong opponent would do there, also where the engine has counted out another card in its worker, which "Genauer" says; and it neither plays nor lifts
 * anything; the time for Kontra stands while you look at one; the others move no later for it; and the red button that comes where "Tipp" was takes no press at
 * first, nor does what comes where somebody taps on the table. Whoever has to name a game with a hand on which the KI all but surely passes has no tip. Help is
 * offered in the first three deals, chosen in its sheet, which says what it costs, and loads the large network beside the one of the table; and a tip that was
 * asked for before that is there comes by itself. Behind a tip it is counted what each card costs beside it, as soon as somebody looks there and not before, and nothing moves as that comes. And
 * whoever only wants to be warned sees nothing of all that until he lifts a card that costs something. The pictures are written to test-results/tips. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FILES } from '../network/files.js';
import { adviceFrom } from '../src/lib/advise.js';
import { costsIn } from '../src/lib/cost.js';
import { RULES } from '../src/lib/settings.js';
import { alikeTo, canPick, clearlyAgainst } from '../src/lib/warn.js';
import { again, cardName, countedOut, GUIDE, HELP, HELP_OFFER, KI, LESS, LESS_ASKED, LESS_IS_THERE, lessSpoken, LINE, MORE, noTip, TIP, tipFor, TWICE_TO_WARN, warnsOf, warnsSpoken } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { Deal } from '../tests/fixtures/engine.js';
import { networkInNode } from '../tests/fixtures/network-in-node.js';
import { reckonerInNode } from '../tests/fixtures/reckoner-in-node.js';
import { atRest, beforeLoad, browserChecks, launchBrowser, ownPress, until } from './browser-harness.mjs';
import { cardButton, dealOf, gameButton, isCard, KONTRA, LEFT, middle, NAME, NO, record, RIGHT, YES } from './game-page.mjs';
import { serveSite } from './static-fixture-server.mjs';

const results = fileURLToPath(new URL('../test-results/', import.meta.url)), pictures = `${results}tips/`;
await mkdir(pictures, { recursive: true });
const { check, openContext, report } = browserChecks(), wait = ms => new Promise(done => setTimeout(done, ms));
/** What the server does with the large network: holds it until `goOn`, or refuses it. */
let held = null, lost = false;
const site = await serveSite({ async intercept(name) {
  if (name !== FILES.large.url) return undefined;
  await held?.promise;
  return lost ? { status: 503 } : undefined;
} });
const browser = await launchBrowser(), advise = adviceFrom({ network: await networkInNode('large'), reckoner: reckonerInNode }), { signal } = new AbortController();
const isCounted = evening => { const deal = dealOf(evening); try { return deal.position() !== null; } finally { deal.free(); } };
const adviceFor = evening => { const deal = dealOf(evening); return advise(deal, { rank: 1, signal }).finally(() => deal.free()); }, strongMove = async evening => (await adviceFor(evening)).move;
/** What each of the other cards costs beside that one, by card; null where nobody can know it. */
async function costsFor(evening) {
  const { apart } = await adviceFor(evening), deal = dealOf(evening), trick = deal.view().won.reduce((sum, won) => sum + won, 0);
  deal.free();
  return apart && costsIn(trick, await apart(signal));
}

// ---- The deals: the hands by seat, from the one who speaks first, your seat, and what has been said and played.
const PHONE = [390, 664], SIZES = [[320, 568], PHONE, [568, 268]], LAPTOP = [1280, 720];
const eveningOf = ({ seat, hands, moves = [] }) => ({ format: 1, rules: RULES, deal: 12, seat, totals: [-80, 120, -220, 180], cards: cards(hands.join(' ')), moves });
/** The evening some moves later, as soon as the game is where `isThere` wants it: everybody has moved as the engine's own player, who says no Kontra. */
function onTo(evening, isThere) {
  const deal = dealOf(evening);
  try {
    for (let step = 0; step < 60; step++) {
      if (isThere(deal.view(), deal)) return { ...evening, moves: deal.record().moves };
      deal.play(deal.plain(.5));
    }
  } finally { deal.free(); }
  throw new Error('the deal never comes there');
}
/** The first card that counting has put in place of the network's own, in deals that four strong ones play, for whoever has to play it. */
async function countedCard() {
  for (let number = 0; number < 50; number++) {
    const deal = Deal.fresh(RULES, 0, number, 5), { cards } = deal.record();
    try {
      while (deal.turn() >= 0) {
        const { moves } = deal.record(), seat = deal.turn(), { move, by } = await advise(deal, { rank: 0, signal });
        if (by === 'counted') return { ...eveningOf({ seat, hands: [], moves }), cards };
        deal.play(move);
      }
    } finally { deal.free(); }
  }
  throw new Error('counting never plays another card');
}
/** A card of yours, in deals that four strong ones play, where one of the others costs something and another one does not. */
async function costlyCard() {
  for (let number = 0; number < 50; number++) {
    const deal = Deal.fresh(RULES, 0, number, 6), { cards } = deal.record();
    try {
      while (deal.turn() >= 0) {
        const { moves } = deal.record(), seat = deal.turn(), evening = { ...eveningOf({ seat, hands: [], moves }), cards }, its = deal.position() && Object.values(await costsFor(evening));
        if (its?.some(Boolean) && its.includes(0)) return evening;
        deal.play((await advise(deal, { rank: 0, signal })).move);
      }
    } finally { deal.free(); }
  }
  throw new Error('no card ever costs anything');
}
/** Before your first card you are asked for Kontra, and after a "Nein" the KI would be clearly against one of those that you can lift already, `card`. */
async function earlyCard() {
  for (let number = 0; number < 50; number++) {
    const deal = Deal.fresh(RULES, 0, number, 7), { cards } = deal.record();
    try {
      while (deal.turn() >= 0 && !deal.view().last) {
        const evening = { ...eveningOf({ seat: deal.turn(), hands: [], moves: deal.record().moves }), cards }, own = dealOf(evening), state = { view: own.view(), choices: own.choices() };
        try {
          if (canPick(state)) {
            const question = own.ifNo(), { move, ...its } = await advise({ question: () => question, beforeYes: () => null, beforeLead: () => null, position: () => null, counted: ([first]) => first }, { rank: 1, signal }), [card] = clearlyAgainst(state, { move, ...its }, alikeTo(own, state, move));
            if (card !== undefined) return { evening, card, its: move };
          }
        } finally { own.free(); }
        deal.play(deal.plain(.5));
      }
    } finally { deal.free(); }
  }
  throw new Error('the KI is never against a card there');
}
/** You play with the Gras-Sau, and the small network says Kontra. */
const GRAS = { seat: 0, hands: ['G8 G9 GU H9 GO HU HA SA', 'E9 EK HK S8 EU G7 G10 SK', 'E8 GK GA S9 E10 EA H7 SU', 'E7 EO H10 S7 H8 HO SO S10'] };
const RUFSPIEL = { seat: 0, hands: ['HK H10 HA S8 EU EO GA SO', 'G8 H9 SK S10 E8 EA H7 SU', 'E7 E9 EK S7 E10 G10 H8 HO', 'G9 GU GO SA G7 GK HU S9'] };
const SOLO = { seat: 1, hands: ['EA G8 GU S9 EU HU S7 SA', 'EO EK G10 HO E8 E9 GO GA', 'H9 HA SO S10 E7 H7 S8 SK', 'G7 H8 HK H10 E10 G9 GK SU'] };
// Resi speaks first and plays with the Schellen-Sau, which Sepp has.
const RESI = { seat: 3, hands: ['GU GO H8 S8 E7 E8 GA HO', 'HU HA SU SA E9 EO EK SK', 'EA G7 G10 HK EU E10 H7 H10', 'S7 S9 SO S10 G8 G9 GK H9'] }, RESI_PLAYS = [YES, NO, NO, NO, NAME + 2];
/** The first deal in which you have said yes and all others have passed, with a hand on which the KI is so much for that. */
async function afterYes(least, most) {
  for (let number = 0; number < 100; number++) {
    const deal = Deal.fresh(RULES, 0, number, 9), { cards } = deal.record(), { shares } = await advise(deal, { rank: 1, signal }), { part } = shares.find(({ move }) => move === YES);
    for (const move of [YES, NO, NO, NO]) deal.play(move);
    const isAsked = deal.view().phase === 'name';
    deal.free();
    if (isAsked && part >= least && part < most) return { ...eveningOf({ seat: 0, hands: [], moves: [YES, NO, NO, NO] }), cards };
  }
  throw new Error(`with no hand it says yes between ${least} and ${most} of the time`);
}
/** What is asked of you, each once. */
const ASKED = {
  say: eveningOf(RUFSPIEL),
  name: await afterYes(.5, 1),
  kontra: eveningOf({ ...RESI, moves: RESI_PLAYS }),
  re: eveningOf({ ...RUFSPIEL, moves: [YES, NO, NO, NO, NAME + 2, NO, NO, KONTRA] }),
  tout: onTo(eveningOf({ ...SOLO, moves: [YES, YES, YES, YES, NO, NO, NO, NAME + 9, KONTRA] }), ({ phase }, deal) => phase === 'tout' && deal.turn() === 0),
  card: onTo(eveningOf({ ...RESI, moves: RESI_PLAYS }), ({ phase, last }, deal) => phase === 'play' && last && deal.turn() === 0 && deal.choices().length > 2),
  counted: await countedCard(),
};
const COSTLY = await costlyCard(), COSTS = await costsFor(COSTLY);
/** You have named your game, and somebody says Kontra a moment later. */
const NAMED = onTo(eveningOf(GRAS), ({ game }) => game);
/** Nobody plays, if you do not either. */
const THROWN = eveningOf({ seat: 1, hands: ['E9 GO H9 S7 E7 EA GU H7', 'G9 GA S8 S10 EO G7 HO HA', 'EU G8 HU SA E10 G10 H8 HK', 'GK S9 SU SK E8 EK H10 SO'] });

// ---- The page.
/** Runs in the page ahead of the game. It puts the evening and the settings where the game looks for them, once, with `isCutOff` as after a page that was closed
 * while the large network got ready, and notes when each move is kept, what the engine's worker has counted out, and how often it was asked what the other cards cost. The page is one that nobody sees until
 * comeBack(), so that nobody moves before the network is there. */
function prepare({ evening, settings, isCutOff }) {
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    if (isCutOff) localStorage.setItem('schafkopf.starting.v1', 'yes');
    if (evening) localStorage.setItem('schafkopf.table.v1', JSON.stringify(evening));
    localStorage.setItem('schafkopf.settings.v1', JSON.stringify(settings));
  }
  window.kept = [];
  window.counted = [];
  window.weighed = 0;
  const { postMessage } = Worker.prototype;
  Worker.prototype.postMessage = function post(data, ...rest) {
    if (data.what === 'best') this.addEventListener('message', ({ data: { answer } }) => window.counted.push(answer), { once: true });
    if (data.what === 'apart') window.weighed += 1;
    return postMessage.call(this, data, ...rest);
  };
  const { setItem } = Storage.prototype;
  Storage.prototype.setItem = function set(key, text) {
    if (key === 'schafkopf.table.v1') { const { deal, moves } = JSON.parse(text); window.kept.push({ at: performance.now(), deal, count: moves.length }); }
    return setItem.call(this, key, text);
  };
  let isHidden = true;
  Object.defineProperty(document, 'hidden', { get: () => isHidden });
  window.comeBack = () => { isHidden = false; document.dispatchEvent(new Event('visibilitychange')); };
}
async function open(evening, settings, { size = PHONE, context = null, isReady = true, isAway = false, isCutOff = false } = {}) {
  const page = await (context ?? await openContext(browser)).newPage(), isPhone = size !== LAPTOP;
  page.wrong = [];
  page.on('pageerror', error => page.wrong.push(error.message));
  page.on('console', message => { if (message.type() === 'error') page.wrong.push(message.text()); });
  await page.setViewport({ width: size[0], height: size[1], deviceScaleFactor: 2, isMobile: isPhone, hasTouch: isPhone });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await beforeLoad(page, prepare, { evening, settings: { pace: 'flott', twice: true, opponent: 'klein', offered: 3, offeredIn: null, ...settings }, isCutOff });
  await page.goto(site.url);
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  if (settings.opponent !== 'einfach') await page.waitForSelector('main[data-network="ready"]', { timeout: 60000 });
  if (isReady && (settings.tips ?? 'aus') !== 'aus') await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
  if (!isAway) await page.evaluate(() => window.comeBack());
  return page;
}
const ASK = '.ask button', FLAG = '.flag:not(.share)', DONE = 'dialog[open] .buttons button:last-child';
const tap = async (page, selector) => page.touchscreen.tap(...await middle(page, selector));
const words = (page, selector) => page.$eval(selector, element => element.textContent.trim()), line = page => words(page, 'main > .line');
/** How it stands with the network of the opponents, and with the one that gives the tips. */
const stand = page => page.$eval('main', ({ dataset }) => [dataset.network, dataset.ki]), count = (page, selector) => page.$$eval(selector, all => all.length), settingsOf = page => page.evaluate(() => JSON.parse(localStorage.getItem('schafkopf.settings.v1')));
/** Until the button for a tip says this. */
const says = (page, wanted) => until(page, wanted => document.querySelector('.ask button')?.textContent.trim() === wanted, wanted, 10000);
/** Until there is something to ask for, and a press is one of its own. */
async function mayAsk(page) {
  await until(page, () => document.querySelector('.ask button:not([aria-disabled])'), null, 20000);
  await ownPress();
}
/** With a double tap, whose second half falls on what lies under that button, on a phone on its side the red one, and may answer nothing there. */
async function closeSheet(page) {
  await ownPress();
  const place = await middle(page, DONE);
  for (let times = 2; times > 0; times--) await page.touchscreen.tap(...place);
  await until(page, () => !document.querySelector('dialog[open]'));
  await ownPress();
}
/** Through the settings to the sheet for help. */
async function openHelp(page) {
  await ownPress();
  await tap(page, 'header .menu');
  await page.waitForSelector('dialog[open] .help button');
  await ownPress();
  await tap(page, 'dialog[open] .help button');
  await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
  await ownPress();
}
const NEVER = 'dialog[open] .when button:first-child', TO_WARN = 'dialog[open] .when button:nth-child(2)', ON_REQUEST = 'dialog[open] .when button:nth-child(3)';
/** What the open sheet has a screen reader say. */
const heardIn = page => words(page, 'dialog[open] [role="status"]');
/** Where on the screen this move is made. */
const placeOf = (move, what) => (isCard(move) ? cardButton(move) : move === NO ? LEFT : what === 'name' ? gameButton(move - NAME) : RIGHT);

try {
  for (const size of SIZES) await check(`a tip for everything that can be asked, at ${size.join(' x ')}: it is the strong opponent's move, and nothing is played or lifted by it`, async () => {
    const context = await openContext(browser);
    for (const [what, evening] of Object.entries(ASKED)) {
      const page = await open(evening, { tips: 'wunsch', shares: true }, { size, context });
      await mayAsk(page);
      assert.deepEqual([await words(page, ASK), await count(page, '.flag')], [TIP, 0], what);
      const before = await record(page), { move, by, alone } = await adviceFor(before), place = placeOf(move, what);
      await tap(page, ASK);
      await says(page, MORE);
      assert.equal(await count(page, `${place} ${FLAG}`), 1, `${what}: the flag is on ${place}`);
      assert.equal(await count(page, FLAG), what === 'name' && move >= NAME + 13 ? 2 : 1, what);
      await atRest(page);
      await page.screenshot({ path: `${pictures}${what}-${size.join('x')}.png` });
      await ownPress();
      assert.equal(await page.evaluate(() => window.weighed), 0, `${what}: nobody has looked behind it`);
      await tap(page, ASK);
      await page.waitForSelector('dialog[open]');
      const places = () => page.$$eval('dialog[open] :is(h2, p:not(.visually-hidden), li, .what, .bar, .part)', all => all.map(one => { const { x, y } = one.getBoundingClientRect(); return [x, y].map(Math.round); })), begun = (await atRest(page), await places());
      assert.ok((await page.$eval('dialog[open]', sheet => sheet.getAttribute('aria-label'))).startsWith(tipFor('')), what);
      // From the second trick on each card says what it costs beside the tip, by what the engine says of this very position here; that comes after the sheet, and nothing moves for it.
      const costs = await costsFor(before);
      await until(page, asked => ![...document.querySelectorAll('dialog[open] .less')].some(one => one.textContent === asked), LESS_ASKED, 30000);
      const rows = await page.$$eval('dialog[open] li > .visually-hidden', all => all.map(row => row.textContent));
      assert.deepEqual([await page.evaluate(() => window.weighed), await count(page, 'dialog[open] .less'), (await page.$eval('dialog[open]', sheet => sheet.textContent)).includes(LESS)], costs ? [1, rows.length, true] : [0, 0, false], what);
      if (costs) {
        assert.equal(rows.length, Object.keys(costs).length + 1, `${what}: every card that may go`);
        for (const [card, points] of Object.entries(costs)) assert.ok(rows.some(row => row.startsWith(`${cardName(Number(card))}, `) && row.endsWith(lessSpoken(points))), `${what}: ${rows.join('; ')}, and not ${cardName(Number(card))} ${points}`);
        assert.equal(await heardIn(page), LESS_IS_THERE, what);
      }
      assert.deepEqual(await places(), begun, `${what}: all stays where it is`);
      // Where counting has decided, it is told which card the network would have played, and there are no shares.
      const isDecided = what === 'counted', told = await page.$$eval('dialog[open] p', all => all.map(line => line.textContent.trim()));
      assert.deepEqual([by === 'counted', told.includes(countedOut(cardName(move), cardName(alone))), await count(page, 'dialog[open] .part') > 0], [isDecided, isDecided, !isDecided && what !== 'say' && what !== 'name'], what);
      // From the second trick on every card comes from the worker that counts, whether it is the network's or not.
      assert.deepEqual(await page.evaluate(() => window.counted.map(({ card }) => card)), isCounted(before) ? [move] : [], what);
      await atRest(page);
      await page.screenshot({ path: `${pictures}${what}-more-${size.join('x')}.png` });
      await closeSheet(page);
      assert.deepEqual([await record(page), await count(page, '[data-lifted]')], [{ ...before, tipped: true }, 0], `${what}: all is as it was, but for the note that there was a tip`);
      // And the tip can be taken.
      if (move === YES) await ownPress(true);
      await tap(page, place);
      if (isCard(move)) { await ownPress(); await tap(page, place); }
      if (what === 'name') { await ownPress(); await tap(page, RIGHT); }
      await until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, before.moves.length, 5000);
      assert.deepEqual((await record(page)).moves.slice(0, before.moves.length + 1), [...before.moves, move], what);
      assert.deepEqual(page.wrong, [], what);
      await page.close();
    }
  });

  await check('the time for Kontra stands from the press to the answer, and with "immer" it begins as the tip is there', async () => {
    const left = page => page.$eval('.time', line => Math.round(line.getBoundingClientRect().width)), context = await openContext(browser);
    const isAnswered = (page, { moves }) => until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, moves.length, 8000);
    const asks = await open(ASKED.kontra, { tips: 'wunsch' }, { context });
    await mayAsk(asks);
    const whole = await left(asks), asked = await record(asks);
    await wait(1000);
    assert.ok(await left(asks) < whole, 'it runs until you ask');
    await tap(asks, ASK);
    await says(asks, MORE);
    const stood = await left(asks);
    await wait(7000);
    assert.deepEqual([await left(asks), (await record(asks)).moves, await line(asks)], [stood, asked.moves, LINE.kontra], 'longer than there is time for an answer');
    await tap(asks, LEFT);
    await isAnswered(asks, asked);
    assert.deepEqual(asks.wrong, []);
    // Of two windows only one plays.
    await asks.close();
    const always = await open(ASKED.kontra, { tips: 'immer' }, { context, isAway: true });
    // How long the line has run in the first frame that shows the tip.
    const ran = await always.evaluate(flag => new Promise(done => {
      const look = () => { const time = document.querySelector('.time'); if (time && document.querySelector(flag)) done(time.getAnimations()[0].currentTime); else requestAnimationFrame(look); };
      look();
      window.comeBack();
    }), FLAG);
    assert.ok(ran < 100, `the line has run for ${ran} ms`);
    const begun = await left(always), before = await record(always);
    await wait(1000);
    assert.ok(await left(always) < begun, 'and is not stopped by a tip that came by itself');
    await isAnswered(always, before);
    assert.equal((await record(always)).moves[before.moves.length], NO, 'silence is a no');
    assert.deepEqual(always.wrong, []);
  });

  await check('a tap for a tip that comes as a Kontra does answers nothing, and the next one does', async () => {
    const page = await open(NAMED, { tips: 'wunsch', pace: 'normal' }), doubled = async () => (await record(page)).moves.filter(move => move === KONTRA).length;
    await page.waitForSelector(`footer ${ASK}`);
    const hit = await page.evaluate(async selector => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect(), at = { clientX: x + width / 2, clientY: y + height / 2 };
      while (!document.querySelector('footer.wide .right button')) await new Promise(requestAnimationFrame);
      const button = document.elementFromPoint(at.clientX, at.clientY).closest('button');
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...at }));
      return button.classList.contains('costs');
    }, `footer ${ASK}`);
    assert.equal(hit, true, 'the red button is where "Tipp" was');
    await wait(200);
    assert.deepEqual([await doubled(), await line(page)], [1, LINE.re]);
    await ownPress();
    await tap(page, RIGHT);
    await until(page, () => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.filter(move => move === 57).length === 2, null, 5000);
    assert.deepEqual(page.wrong, []);
  });

  await check('whoever taps on the table to get on does not press what comes there with the last word of the others, and after a moment he can', async () => {
    const context = await openContext(browser), first = await open(eveningOf(RESI), { tips: 'wunsch' }, { context });
    await mayAsk(first);
    const [x, y] = await middle(first, ASK);
    await first.close();
    for (const [tips, gap] of [['aus', 380], ['aus', 500], ['aus', 700], ['wunsch', 380], ['wunsch', 500], ['wunsch', 700]]) {
      const page = await open(eveningOf(RESI), { tips, pace: 'ruhig', offered: 0 }, { context });
      // At the same place again and again, until the button has come there and is hit.
      const taps = await page.evaluate(async ({ x, y, gap }) => {
        for (let taps = 1; taps < 60; taps++) {
          const under = document.elementFromPoint(x, y);
          under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
          if (under.closest('.ask')) return taps;
          await new Promise(done => setTimeout(done, gap));
        }
        return null;
      }, { x, y, gap }), how = `tips ${tips}, a tap every ${gap} ms`;
      assert.ok(taps > 1, `${how}: the button came under the finger`);
      await wait(300);
      assert.deepEqual([await count(page, 'dialog[open]'), await words(page, ASK), (await settingsOf(page)).offered], [0, tips === 'aus' ? HELP_OFFER : TIP, tips === 'aus' ? 1 : 0], how);
      await wait(700);
      await tap(page, ASK);
      if (tips === 'aus') await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`, { timeout: 5000 });
      else await says(page, MORE);
      assert.deepEqual(page.wrong, [], how);
      await page.close();
    }
  });

  for (const opponent of ['klein', 'gross']) await check(`with a tip at every question, or a warning at every card, the others move no later than without: ${opponent}`, async () => {
    const context = await openContext(browser), runs = [];
    for (const tips of ['aus', 'immer', 'warnen']) {
      const page = await open(eveningOf(RESI), { tips, opponent }, { context });
      for (;;) {
        await until(page, () => document.querySelector('dialog[open], footer.wide button, .spot.outline'), null, 20000);
        await ownPress();
        const evening = await record(page), deal = dealOf(evening);
        if (deal.turn() < 0) break;
        // Where the first card has come meanwhile you are asked once more.
        if (deal.turn() === 0) {
          const move = deal.plain(.5);
          await tap(page, placeOf(move, ''));
          if (isCard(move)) await tap(page, cardButton(move)).catch(() => {});
        }
        deal.free();
        await wait(50);
      }
      const evening = await record(page), kept = await page.evaluate(() => window.kept), deal = dealOf({ ...evening, moves: [] }), gaps = [], at = count => kept.find(one => one.count === count)?.at;
      // How long after what was heard last each of theirs came. After a no that nobody hears it hangs on you, too.
      let wasHeard = false;
      evening.moves.forEach((move, index) => {
        const isTheirs = deal.turn() !== 0, isHeard = move !== NO || deal.view().phase === 'say';
        deal.play(move);
        gaps.push(isTheirs && isHeard && wasHeard ? at(index + 1) - at(index) : null);
        wasHeard = isHeard;
      });
      deal.free();
      runs.push({ moves: evening.moves, gaps });
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    const [without, ...others] = runs;
    for (const helped of others) {
      assert.deepEqual(helped.moves, without.moves);
      const later = without.gaps.map((gap, index) => (gap === null ? null : helped.gaps[index] - gap)).filter(gap => gap !== null), mean = later.reduce((sum, ms) => sum + ms, 0) / later.length;
      assert.ok(later.length > 15 && Math.abs(mean) < 40 && Math.max(...later) < 400, `${later.map(ms => Math.round(ms))}: on the whole, and none of them by itself`);
    }
  });

  for (const size of [...SIZES, LAPTOP]) await check(`whoever only wants to be warned sees nothing until he lifts a card that costs something, which goes with the second tap as ever, at ${size.join(' x ')}`, async () => {
    // He has set that a card goes with one tap, and a mouse plays with one click: between the two he is warned.
    const page = await open(COSTLY, { tips: 'warnen', twice: false }, { size }), { move } = await adviceFor(COSTLY), { moves } = await record(page), isMouse = size === LAPTOP;
    const press = async selector => (isMouse ? page.mouse.click(...await middle(page, selector)) : tap(page, selector)), others = Object.entries(COSTS).map(([card, points]) => [Number(card), points]), seen = async () => [await line(page), await count(page, '.flag'), await count(page, ASK), (await record(page)).moves.length, await count(page, '[data-lifted]')];
    await page.waitForSelector('.spot.outline');
    await until(page, () => window.weighed === 1, null, 20000);
    await ownPress();
    assert.deepEqual(await seen(), [LINE[dealOf(COSTLY).view().trick ? 'follow' : 'lead'], 0, 0, moves.length, 0], 'the KI is asked, and nothing says so');
    const [free] = others.find(([, points]) => !points), costly = others.filter(([, points]) => points);
    await press(cardButton(free));
    await ownPress();
    assert.deepEqual(await seen(), [again(free), 0, 0, moves.length, 1]);
    assert.equal((await record(page)).tipped, undefined, 'there was no help yet');
    for (const [card, points] of costly) {
      await press(cardButton(card));
      await until(page, words => document.querySelector('main > .line').textContent === words, warnsOf(points), 20000);
      assert.deepEqual(await seen(), [warnsOf(points), 0, 1, moves.length, 1], cardName(card));
      assert.ok(await page.evaluate(words => [...document.querySelectorAll('[role="status"]')].some(one => one.textContent === words), warnsSpoken(points, card)), 'and it is heard by the name of the card');
      await ownPress();
    }
    await atRest(page);
    await page.screenshot({ path: `${pictures}warned-${size.join('x')}.png` });
    assert.equal((await record(page)).tipped, true);
    // Another card says what it always says, "Tipp" stays, and tells the card of the KI at once.
    await press(cardButton(free));
    await ownPress();
    assert.deepEqual([await seen(), await words(page, ASK)], [[again(free), 0, 1, moves.length, 1], TIP]);
    await press(ASK);
    await says(page, MORE);
    assert.equal(await count(page, `${cardButton(move)} ${FLAG}`), 1);
    const [[card]] = costly;
    await ownPress();
    await press(cardButton(card));
    await ownPress();
    assert.equal((await record(page)).moves.length, moves.length);
    await press(cardButton(card));
    await until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, moves.length, 5000);
    assert.deepEqual([(await record(page)).moves[moves.length], page.wrong], [card, []], 'nothing is held back');
  });

  for (const size of SIZES) await check(`whoever could play a card already while he is asked for Kontra is warned of it there too, at ${size.join(' x ')}`, async () => {
    const { evening, card, its } = await earlyCard(), page = await open(evening, { tips: 'warnen' }, { size }), { length } = evening.moves;
    await page.waitForSelector('footer.wide button');
    await ownPress();
    assert.deepEqual([await count(page, ASK), await count(page, '.flag')], [0, 0]);
    await tap(page, cardButton(card));
    await until(page, words => document.querySelector('main > .line').textContent === words, warnsOf('far'), 20000);
    assert.deepEqual([await words(page, ASK), await count(page, '.flag'), (await record(page)).moves.length, (await record(page)).tipped], [TIP, 0, length, true]);
    await atRest(page);
    await page.screenshot({ path: `${pictures}warned-early-${size.join('x')}.png` });
    await ownPress();
    await tap(page, cardButton(its));
    await ownPress();
    assert.equal(await line(page), again(its), 'there is nothing against its own');
    await tap(page, cardButton(card));
    await ownPress();
    await tap(page, cardButton(card));
    await until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, length, 5000);
    assert.deepEqual([(await record(page)).moves[length], page.wrong], [NO, []], 'the second tap plays it as ever, which says no first');
    await page.close();
  });

  await check('to be warned is the second of four choices, which needs two taps for a card, and asks nothing at a word', async () => {
    const page = await open(ASKED.kontra, { opponent: 'einfach', twice: false }, { size: [320, 568] }), twice = () => page.$eval('dialog[open] .content > label:last-of-type input', box => [box.checked, box.disabled]);
    await openHelp(page);
    assert.deepEqual([await count(page, 'dialog[open] .when button'), await twice()], [4, [false, false]]);
    await tap(page, TO_WARN);
    await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
    assert.deepEqual([await twice(), (await page.$eval('dialog[open]', sheet => sheet.textContent)).includes(TWICE_TO_WARN), (await settingsOf(page)).tips], [[true, true], true, 'warnen']);
    await atRest(page);
    await page.screenshot({ path: `${pictures}choose-warn.png` });
    await closeSheet(page);
    // The time for Kontra runs on, and there is no button for a tip.
    const width = () => page.$eval('.time', line => Math.round(line.getBoundingClientRect().width)), left = await width();
    await wait(1000);
    assert.ok(await width() < left);
    assert.deepEqual([await count(page, ASK), await count(page, '.flag'), (await record(page)).tipped, page.wrong], [0, 0, undefined, []]);
  });

  await check('help is offered at the first question of three deals, whoever loads the page again, and no more once somebody has looked at it', async () => {
    const context = await openContext(browser), isOffered = async page => { await until(page, () => document.querySelector('footer.wide button'), null, 20000); return (await count(page, ASK)) > 0 && await words(page, ASK) === HELP_OFFER; };
    for (const [offered, offeredIn] of [[undefined, undefined], [2, 11]]) {
      const page = await open(THROWN, { opponent: 'einfach', offered, offeredIn }, { context }), now = (offered ?? 0) + 1, counted = async () => { const { offered, offeredIn } = await settingsOf(page); return [offered, offeredIn]; };
      assert.deepEqual([await isOffered(page), await counted()], [true, [now, 12]], `after ${offered ?? 0} deals it is counted as soon as it is there`);
      await page.reload();
      await page.waitForSelector('main .hand button', { timeout: 60000 });
      await page.evaluate(() => window.comeBack());
      assert.deepEqual([await isOffered(page), await counted()], [true, [now, 12]], 'in the same deal it is there again, and counted once');
      await ownPress();
      await tap(page, LEFT);
      await until(page, () => JSON.parse(localStorage.getItem('schafkopf.table.v1')).deal > 12, null, 20000);
      assert.deepEqual([await isOffered(page), await counted()], now < 3 ? [true, [now + 1, 13]] : [false, [3, null]], 'the next deal, in which you speak first');
      assert.deepEqual(page.wrong, []);
      await page.close();
    }
    const page = await open(THROWN, { opponent: 'einfach', offered: 0 }, { context });
    assert.equal(await isOffered(page), true);
    await tap(page, ASK);
    await page.waitForSelector(`dialog[open][aria-label="${HELP}"]`);
    await closeSheet(page);
    assert.deepEqual([await count(page, ASK), (await settingsOf(page)).offered], [0, 3]);
  });

  await check('the sheet for help says what tips cost before they are chosen, and then how much has come, they hold at once, and one that was asked for before comes by itself', async () => {
    held = {};
    held.promise = new Promise(goOn => { held.goOn = goOn; });
    const page = await open(ASKED.say, { opponent: 'einfach' }), stands = () => words(page, 'dialog[open] .stands');
    try {
      await until(page, () => document.querySelector('footer.wide button'));
      await openHelp(page);
      assert.deepEqual([await stand(page), await stands(), page.workers().length], [['off', 'off'], KI.costs(FILES.large.bytes), 0]);
      await atRest(page);
      await page.screenshot({ path: `${pictures}choose-costs.png` });
      await tap(page, ON_REQUEST);
      const loading = KI.loading(FILES.runtime.bytes / (FILES.runtime.bytes + FILES.large.bytes));
      await until(page, words => document.querySelector('dialog[open] .stands').textContent === words, loading, 20000);
      assert.deepEqual(await stand(page), ['off', 'loading'], 'the simple opponents still need none');
      await atRest(page);
      await page.screenshot({ path: `${pictures}choose-loading.png` });
      await closeSheet(page);
      // Until it is there a press says how far it is.
      await tap(page, ASK);
      assert.match(await line(page), new RegExp(noTip({ missing: 'loading', part: 0 }).replace('0', '\\d+')));
      // Whoever has the sheet open as it comes hears that it is there.
      await openHelp(page);
      assert.equal(await heardIn(page), '');
    } finally { held.goOn(); held = null; }
    await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
    assert.deepEqual([await stands(), await heardIn(page)], ['', KI.ready()]);
    await closeSheet(page);
    await says(page, MORE);
    assert.equal(await count(page, `${placeOf(await strongMove(ASKED.say), 'say')} ${FLAG}`), 1);
    // Off again nobody needs the network.
    await openHelp(page);
    await tap(page, NEVER);
    await page.waitForSelector('main[data-ki="off"]');
    await ownPress();
    await tap(page, 'dialog[open] .buttons button:first-child');
    await page.waitForSelector(`dialog[open][aria-label="${GUIDE}"]`);
    await closeSheet(page);
    assert.deepEqual([await count(page, ASK), await count(page, '.flag'), (await record(page)).moves, (await settingsOf(page)).tips, page.wrong], [0, 0, [], 'aus', []]);
  });

  await check('where the large network does not come there is no tip and the line says why, though the small one is there and plays', async () => {
    lost = true;
    try {
      const page = await open(ASKED.say, {}, { isReady: false });
      await openHelp(page);
      await tap(page, ON_REQUEST);
      await page.waitForSelector('main[data-ki="failed"]', { timeout: 60000 });
      assert.deepEqual([await stand(page), await words(page, 'dialog[open] .stands'), await heardIn(page)], [['ready', 'failed'], KI.failed(), KI.failed()], 'and it is heard as well');
      await closeSheet(page);
      await page.waitForSelector(ASK);
      await ownPress();
      assert.equal(await page.$eval(ASK, button => button.getAttribute('aria-disabled')), 'true');
      await tap(page, ASK);
      assert.equal(await line(page), noTip({ missing: 'failed', part: 0 }));
      await page.screenshot({ path: `${pictures}failed.png` });
      await until(page, words => document.querySelector('main > .line').textContent === words, LINE.speak, 5000);
      assert.deepEqual((await record(page)).moves, []);
    } finally { lost = false; }
  });

  await check('whoever has to name a game with a hand on which the KI all but surely passes has no tip, the line says why, and he plays on as ever', async () => {
    const evening = await afterYes(0, .01), passed = noTip({ missing: 'passed', part: 1 }), isFaint = page => page.$eval(ASK, button => button.getAttribute('aria-disabled') === 'true');
    const isSaid = (page, isIt) => until(page, ([words, isIt]) => (document.querySelector('main > .line').textContent === words) === isIt, [passed, isIt], 10000);
    const page = await open(evening, { tips: 'wunsch', shares: true }), before = await record(page);
    await mayAsk(page);
    await tap(page, ASK);
    await isSaid(page, true);
    assert.deepEqual([await words(page, ASK), await isFaint(page), await count(page, '.flag'), await count(page, 'dialog[open]')], [TIP, true, 0, 0]);
    await atRest(page);
    await page.screenshot({ path: `${pictures}passed.png` });
    await isSaid(page, false);
    assert.equal(await line(page), LINE.name);
    await tap(page, ASK);
    assert.deepEqual([await line(page), await record(page)], [passed, before], 'another press says it again, and nothing has happened');
    const deal = dealOf(before), [game] = deal.choices();
    deal.free();
    await ownPress();
    await tap(page, gameButton(game - NAME));
    await ownPress();
    await tap(page, RIGHT);
    await until(page, played => JSON.parse(localStorage.getItem('schafkopf.table.v1')).moves.length > played, before.moves.length, 5000);
    assert.deepEqual([(await record(page)).moves[before.moves.length], page.wrong], [game, []]);
    await page.close();
    // Where every question brings a tip by itself the line says it by itself too.
    const always = await open(evening, { tips: 'immer' });
    await isSaid(always, true);
    assert.deepEqual([await count(always, '.flag'), always.wrong], [0, []]);
  });

  await check('a large network over which the page was closed comes back for whoever chooses tips anew, and until then the table has its own', async () => {
    const page = await open(ASKED.say, { tips: 'immer' }, { isReady: false, isCutOff: true });
    await until(page, () => document.querySelector('footer.wide button'));
    assert.deepEqual([await stand(page), page.workers().length], [['ready', 'failed'], 1]);
    await tap(page, ASK);
    assert.equal(await line(page), noTip({ missing: 'failed', part: 0 }));
    await openHelp(page);
    assert.equal(await words(page, 'dialog[open] .stands'), KI.givenUp());
    await atRest(page);
    await page.screenshot({ path: `${pictures}given-up.png` });
    await tap(page, ON_REQUEST);
    await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 });
    await closeSheet(page);
    await mayAsk(page);
    await tap(page, ASK);
    await says(page, MORE);
    assert.deepEqual([page.wrong, await page.evaluate(() => localStorage.getItem('schafkopf.starting.v1'))], [[], null]);
  });

  await check('T asks for a tip, G opens what stands behind it and Escape closes that, and none of them plays', async () => {
    const page = await open(ASKED.card, { tips: 'wunsch' }, { size: LAPTOP }), { moves } = await record(page);
    await mayAsk(page);
    await page.keyboard.press('g');
    assert.equal(await count(page, 'dialog[open]'), 0, 'there is nothing behind it yet');
    await page.keyboard.press('t');
    await says(page, MORE);
    await page.keyboard.press('t');
    await page.keyboard.press('g');
    await page.waitForSelector('dialog[open]');
    await atRest(page);
    await page.screenshot({ path: `${pictures}laptop-more.png` });
    await page.keyboard.press('Escape');
    await until(page, () => !document.querySelector('dialog[open]'));
    assert.deepEqual([(await record(page)).moves, await count(page, '[data-lifted]'), page.wrong], [moves, 0, []]);
  });
} finally {
  await browser.close();
  await site.close();
  await report('checks of the tips', `${results}tip-report.json`);
}
