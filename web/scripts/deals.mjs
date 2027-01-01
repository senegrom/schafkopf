/** Plays whole deals in the built game, by touch or on a wide screen with a mouse, in the windows and engines that browser-harness.mjs opens. The game is
 * held at every picture that comes, as it is while nobody sees the page. Each is photographed into test-results/deals and looked over for what is cut,
 * covered or has moved. With AGAIN=yes one of each kind in every deal, every picture of one deal, and every one in which you are asked for something of
 * another that has a tip there each time, has to come again when the page is loaded again, the same in every point, and once more with the cards that you
 * cannot see dealt otherwise: nothing on the screen may tell who has the called Sau, and no tip either. At last one deal is played as it moves. The deals are
 * played with one set of cards after another, and in Safari's engine each with another than in Chrome.
 *   WINDOW=390x664 AGAIN=yes node scripts/deals.mjs [deal ...] */
import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { SETS } from '../src/cards/sets.js';
import { RULES } from '../src/lib/settings.js';
import { ALL_TRICKS, MORE, noTip, said as spoken, SAID, SETTINGS, TIP } from '../src/lib/words.de.js';
import { cards } from '../tests/fixtures/cards.js';
import { atRest, browserChecks, CARDS_THERE, FONT, openWindow, ownPress, until, WEBKIT, WINDOWS } from './browser-harness.mjs';
import { cardButton, dealOf, gameButton, isCard, KONTRA, LEFT, middle, NAME, NO, record, RIGHT, TOUT, waitsFor, YES } from './game-page.mjs';
import { look, lookAtPictures } from './look.mjs';
import { serveSite } from './static-fixture-server.mjs';

const out = fileURLToPath(new URL('../test-results/deals/', import.meta.url)), AGAIN = process.env.AGAIN === 'yes';
const wait = ms => new Promise(done => setTimeout(done, ms));
/** Said in place of a move: nothing, until the time is over. */
const SILENCE = -1;

// The hands by seat, from the one who speaks first, and your seat among them. You play as the engine's own player would, but for `says`, by what is
// asked. That player also has the other three seats, and says no Kontra, so in two deals one of them has said it before the page is opened. In the last
// three deals the small `network` has them, and says Kontra and Re by itself; and in two of these the large one gives you a tip at each of your turns, as
// `help` has it. Whoever keeps count of the cards there, with `tally`, is told nothing either that hangs on the cards that he cannot see.
// With AGAIN=yes a `whole` deal is loaded again at every picture, or with tips at every one in which you are asked: before each the two networks have to start.
const MY_RUFSPIEL = { seat: 0, hands: ['HK H10 HA S8 EU EO GA SO', 'G8 H9 SK S10 E8 EA H7 SU', 'E7 E9 EK S7 E10 G10 H8 HO', 'G9 GU GO SA G7 GK HU S9'] };
const MY_SOLO = { seat: 1, hands: ['EA G8 GU S9 EU HU S7 SA', 'EO EK G10 HO E8 E9 GO GA', 'H9 HA SO S10 E7 H7 S8 SK', 'G7 H8 HK H10 E10 G9 GK SU'] };
const DEALS = {
  mine: MY_RUFSPIEL,
  // Resi plays, and Sepp has the called Sau. You let the first question pass, and say Kontra once a card lies.
  theirs: { seat: 3, hands: ['GU GO H8 S8 E7 E8 GA HO', 'HU HA SU SA E9 EO EK SK', 'EA G7 G10 HK EU E10 H7 H10', 'S7 S9 SO S10 G8 G9 GK H9'], says: { kontra: view => (view.trick ? KONTRA : SILENCE) }, help: { tally: true }, whole: true },
  // Sepp plays, and you have the called Sau.
  called: { seat: 0, hands: ['E8 G8 GA H10 G9 S7 S9 S10', 'E7 GK H7 H8 E9 EK GU H9', 'G7 HK SO SK EO EA HO SA', 'GO G10 HU SU EU E10 HA S8'] },
  // You and Toni both want to play, and you go up to a Solo.
  'my-solo': MY_SOLO,
  solo: { seat: 2, hands: ['E10 G7 G8 HK EA G10 S7 SA', 'GU GA H7 H9 H8 HU SU SO', 'E9 EU HO S10 EK HA S8 S9', 'E7 G9 GO GK E8 EO H10 SK'], says: { kontra: () => KONTRA } },
  wenz: { seat: 1, hands: ['E10 GO GA S7 H7 HO SO SA', 'EO EK H9 S10 E7 E8 G7 SK', 'G8 G10 HK S9 EA G9 GK HU', 'EU H8 H10 HA E9 GU S8 SU'] },
  thrown: { seat: 1, hands: ['E9 GO H9 S7 E7 EA GU H7', 'G9 GA S8 S10 EO G7 HO HA', 'EU G8 HU SA E10 G10 H8 HK', 'GK S9 SU SK E8 EK H10 SO'] },
  sie: { seat: 0, hands: ['HA H10 EA E9 GK G7 SA S8', 'EO GO HO SO EU GU HU SU', 'E10 EK E8 E7 GA G10 G9 G8', 'HK H9 H8 H7 S10 SK S9 S7'] },
  re: { ...MY_RUFSPIEL, moves: [YES, NO, NO, NO, NAME + 2, NO, NO, KONTRA], says: { re: () => KONTRA } },
  tout: { ...MY_SOLO, moves: [YES, YES, YES, YES, NO, NO, NO, NAME + 9, KONTRA], says: { re: () => NO, tout: (_, choices) => choices.find(move => move >= NAME) } },
  // You play with a Sau, and the network says Kontra.
  'their-kontra': { seat: 0, hands: ['G8 G9 GU H9 GO HU HA SA', 'E9 EK HK S8 EU G7 G10 SK', 'E8 GK GA S9 E10 EA H7 SU', 'E7 EO H10 S7 H8 HO SO S10'], network: true, help: { tips: 'immer', shares: true, tally: true }, whole: true },
  // Sepp plays, the network says Kontra before the first card, and Re once it lies.
  'their-re': { seat: 0, hands: ['GO H10 S7 S10 E10 G10 GA H9', 'EK G7 H8 S9 E8 EA G8 GK', 'E7 EU HU SK G9 HK HA SO', 'E9 S8 SU SA EO GU H7 HO'], network: true },
  // You are bold with a Herz-Solo, and after the Kontra you are asked for a Tout.
  'their-kontra-solo': { seat: 2, hands: ['G7 G8 HK S10 E7 E10 G9 H9', 'E8 GK HU HA EK EA S7 S9', 'GO H7 SU SK GU H8 H10 SA', 'EO G10 S8 SO E9 EU GA HO'], network: true, help: { tips: 'immer' },
    says: { say: () => YES, name: () => NAME + 11, tout: () => NO } },
};
/** What the game itself shows, one picture after another, and what stands behind a tip; the deals together have to bring them all. */
const KINDS = ['dealt', 'words', 'say', 'name', 'named', 'kontra', 're', 'tout', 'play', 'card', 'full', 'table', 'bill', 'thrown', 'sie', 'more', 'review'];
/** The one good reason why there is no tip where you have a choice: you name a game with a hand on which the KI would have passed. The line says so for a moment. */
const PASSED = noTip({ missing: 'passed', part: 1 });

const chosen = process.argv.slice(2), names = Object.keys(DEALS).filter(name => !chosen.length || chosen.includes(name));
const eveningOf = ({ seat, hands, moves = [] }) => ({ format: 1, rules: RULES, deal: 12, seat, totals: [-80, 120, -220, 180], cards: cards(hands.join(' ')), moves });

/** Runs in the page ahead of the game. It puts the evening where the game looks for it, once, and holds the game at every picture that comes until
 * goOn() asks for the next one; or, where the game `moves`, only notes in every frame where the cards of the hand stand. */
function prepare({ evening, settings, font, moves }) {
  if (!sessionStorage.getItem('begun')) {
    sessionStorage.setItem('begun', 'yes');
    localStorage.setItem('schafkopf.table.v1', JSON.stringify(evening));
    localStorage.setItem('schafkopf.settings.v1', JSON.stringify(settings));
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: `body { font-family: ${font}, sans-serif } .still .time { visibility: hidden }` }));
  });
  if (moves) {
    window.film = [];
    const note = now => {
      const stand = [...document.querySelectorAll('.hand button')].map(card => [card.getAttribute('aria-label').split(',')[0], card.getBoundingClientRect()]);
      // A card that goes to whoever takes the trick is inert.
      const lying = document.querySelector('[data-place="0"] .lying:not([inert])');
      window.film.push({ now, mine: document.querySelector('.spot.outline') !== null, stand: stand.map(([card, { x, width }]) => [card, { x: x + width / 2, width }]), lies: lying !== null, led: lying?.querySelector('b') != null });
      requestAnimationFrame(note);
    };
    return requestAnimationFrame(note);
  }

  // How long before the last tap the one before it was, as the page has it.
  let last = -Infinity;
  addEventListener('click', ({ timeStamp }) => { window.between = timeStamp - last; last = timeStamp; }, true);
  window.seen = () => JSON.stringify([...document.querySelectorAll('main, dialog[open]')].map(part => [part.innerText,
    [...part.querySelectorAll('[aria-label], [data-ring], .next, .outline')].map(element => [element.getAttribute('aria-label'), element.dataset.ring, ...[...element.classList].sort()])]));
  let isHeld = true, before = '', come = null;
  Object.defineProperty(document, 'hidden', { get: () => isHeld });
  const hold = on => { isHeld = on; document.dispatchEvent(new Event('visibilitychange')); };
  new MutationObserver(() => {
    if (!come || window.seen() === before) return;
    hold(true);
    come();
    come = null;
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  window.goOn = hurries => new Promise((resolve, reject) => {
    [before, come] = [window.seen(), resolve];
    setTimeout(() => reject(new Error(`the game stands still at ${before}`)), 10000);
    hold(false);
    if (hurries) document.querySelector('.hurry').click();
  });
}
/** Lets the game go on to its next picture, without waiting for a pause, or until a press brings that one. */
const goOn = (page, hurries = true) => page.evaluate(hurries => window.goOn(hurries), hurries);
/** Until the tip is there, where one comes: a moment after the picture that it is about, which it belongs to. As long as it is on its way the button is faint
 * with the words that it has behind it, or says that it was asked for; and where none comes it is faint with its first ones, and the line has said why. */
const isAdvised = page => until(page, ([tip, more, passed]) => {
  const button = document.querySelector('.ask button'), words = button?.textContent.trim();
  // What has become certain stands in the line for a moment, and is not told again as the page is loaded again.
  return !document.querySelector('main[data-news]') && (!button || (button.hasAttribute('aria-disabled') ? words !== more : !words.startsWith(tip))) && document.querySelector('main > .line')?.textContent !== passed;
}, [TIP, MORE, PASSED], 20000);

/** One window with one deal in it. */
async function sitDown(size, name, { moves = false } = {}) {
  const evening = eveningOf(DEALS[name]), { network = false, help } = DEALS[name], set = SETS[moves ? 0 : (Object.keys(DEALS).indexOf(name) + (WEBKIT ? 1 : 0)) % SETS.length];
  const given = { evening, settings: { pace: moves ? 'normal' : 'flott', twice: true, cards: set.id, opponent: network ? 'klein' : 'einfach', ...help }, font: FONT, moves };
  const { browser, page, phone, tap } = await openWindow(size, { moves, before: prepare, given }), wrong = [];
  page.on('pageerror', error => wrong.push(error.message));
  page.on('console', message => { if (['warn', 'warning', 'error'].includes(message.type())) wrong.push(message.text()); });
  // The networks are there before anybody moves, so that a deal is the same in every run.
  const isThere = async () => {
    await page.waitForSelector(CARDS_THERE);
    if (!network) return;
    await page.waitForSelector(`main[data-network="ready"]${help?.tips ? '[data-ki="ready"]' : ''}`, { timeout: 60000 }).catch(async error => {
      throw new Error(`the networks are "${await page.$eval('main', ({ dataset }) => [dataset.network, dataset.ki])}" after a minute, and the page has said ${JSON.stringify(wrong)}`, { cause: error });
    });
    await isAdvised(page);
  };
  // A window that is left open keeps this program from its end.
  await page.goto(site.url).then(isThere).catch(async error => { await browser.close(); throw error; });
  const press = async (selector, times = 1) => { await ownPress(); const spot = await middle(page, selector); for (; times > 0; times--) await tap(...spot); };
  // What a move brings at once, as every no of the others, is over before the game is held again.
  const move = moves ? press : async selector => { await ownPress(); const spot = await middle(page, selector), next = goOn(page, false); await tap(...spot); await next; };
  const { says = {}, whole = false } = DEALS[name];
  return { browser, page, phone, isThere, press, move, wrong, evening, says, whole, hasTips: help?.tips === 'immer', where: `${name}-${size.join('x')}`, number: 0, kinds: new Set(), rows: null };
}

/** What kind of picture is on the screen. */
async function kindOf(page) {
  const asked = await waitsFor(page), { phase, game, sie, said } = dealOf(await record(page)).view();
  if (asked === 'sheet') return { [SAID]: 'said', [SETTINGS]: 'settings', [ALL_TRICKS]: 'tricks' }[await page.$eval('dialog[open]', sheet => sheet.getAttribute('aria-label'))] ?? 'bill';
  if (asked) return asked === 'card' ? asked : phase;
  const [isLarge, lying] = await page.evaluate(() => [document.querySelector('.large') !== null, document.querySelectorAll('.lying').length]);
  if (isLarge) return sie ? 'sie' : game ? 'named' : 'thrown';
  if (lying) return lying === 4 ? 'full' : 'play';
  return game && !sie ? 'table' : said.length ? 'words' : 'dealt';
}

/** Which Kontra or Re of the others is nowhere to be seen, at the seat of whoever said it, although no sheet lies over the table. */
async function hidesDouble(page) {
  if (await waitsFor(page) === 'sheet') return [];
  const doubled = dealOf(await record(page)).view().said.filter(({ place, word }) => place && (word === 'kontra' || word === 're')).map(({ place, word }) => [place, spoken({ word })]);
  return page.evaluate(doubled => doubled.filter(([place, words]) => ![...document.querySelectorAll(`[data-place="${place}"] :is(.tag, .bubble)`)].some(element => element.checkVisibility() && element.textContent.includes(words)))
    .map(([place, words]) => `the ${words} of place ${place} is not to be seen`), doubled);
}

/** Photographs what is on the screen and looks it over. The five rows stand where they stood in the first picture. */
async function photograph(table, kind) {
  const { page, wrong } = table, file = `${table.where}-${String(++table.number).padStart(2, '0')}-${kind}`;
  await isAdvised(page);
  await atRest(page);
  const rows = await page.evaluate(() => [...document.querySelectorAll('header, .table, main > .line, .hand, footer')].flatMap(row => { const { x, y, width, height } = row.getBoundingClientRect(); return [x, y, width, height]; }));
  table.rows ??= rows;
  if (rows.some((edge, at) => Math.abs(edge - table.rows[at]) > .5)) wrong.push(`${file}: the rows have moved from ${table.rows} to ${rows}`);
  for (const found of await page.evaluate(look, false)) wrong.push(`${file}: ${found}`);
  for (const found of await hidesDouble(page)) wrong.push(`${file}: ${found}`);
  const shot = Buffer.from(await page.screenshot({ path: `${out}${file}.jpg`, type: 'jpeg', quality: 70 }));
  for (const found of await page.evaluate(lookAtPictures, `data:image/jpeg;base64,${shot.toString('base64')}`)) wrong.push(`${file}: ${found}`);
}

/** The screen point for point, but for the line that runs down over a question. A mouse goes aside for it, as the button under it is lighter. */
async function points({ page, phone }) {
  if (!phone) await page.mouse.move(1, 1);
  await page.evaluate(() => document.documentElement.classList.add('still'));
  await atRest(page);
  const shot = Buffer.from(await page.screenshot({ type: 'png' }));
  await page.evaluate(() => document.documentElement.classList.remove('still'));
  return shot;
}

/** Loads the page again with this evening in its store. What stands on the screen now has to come again, at the latest once the last thing that was
 * heard has had its time. */
async function comesAgain(table, evening, how) {
  const { page, wrong, isThere } = table, file = `${table.where}-${String(table.number).padStart(2, '0')}`, seen = () => page.evaluate(() => window.seen());
  const words = await seen(), before = await points(table), said = wrong.length;
  await page.evaluate(text => localStorage.setItem('schafkopf.table.v1', text), JSON.stringify(evening));
  await page.reload();
  // Safari's engine now and then gives way when a page is loaded a hundred times within minutes, as nobody does who plays: then once more, but not in silence.
  await isThere().catch(async error => {
    if (!WEBKIT || table.stumbled) throw error;
    table.stumbled = true;
    console.log(`${file}: ${error.message}; loaded once more`);
    // What the page has said of that is no fault of this deal.
    wrong.push(...wrong.splice(said).filter(words => !words.startsWith('The network does not play: ')));
    await page.reload();
    await isThere();
  });
  for (let step = 0; step < 3 && await seen() !== words; step++) { await goOn(page); await isAdvised(page); }
  assert.deepEqual((await record(page)).moves, evening.moves, `${file}: ${how} makes no move`);
  const after = await points(table);
  if (after.equals(before)) return;
  wrong.push(`${file}: ${how} brings another picture, ${await seen()} for ${words}`);
  await writeFile(`${out}${file}-before.png`, before);
  await writeFile(`${out}${file}-after.png`, after);
}

/** The same evening as far as you can know it: the cards that you have not seen dealt anew among the other three, and a called Sau that is still hidden
 * with another of them. Null if the moves so far leave no other way. */
function otherwise(evening) {
  const { seat, cards: dealt, moves } = evening, { game, partner, sie } = dealOf(evening).view();
  const hidden = [...dealt.keys()].filter(at => at >> 3 !== seat && !moves.includes(dealt[at]));
  const sau = game?.kind === 'ruf' && partner === null ? game.suit * 8 + 7 : null, holder = all => all.indexOf(sau) >> 3;
  for (let tries = 1; tries < 500 && !sie && hidden.length; tries++) {
    const all = [...dealt], left = hidden.map(at => dealt[at]);
    for (const at of hidden) all[at] = left.splice(tries * 31 % left.length, 1)[0];
    if (sau !== null && holder(all) === holder(dealt)) continue;
    try {
      dealOf({ ...evening, cards: all });
      return { ...evening, cards: all };
    } catch { /* With these cards somebody could not have done what he did. */ }
  }
  return null;
}

/** Makes the move that the game waits for. `show` photographs what comes up on the way. */
async function answer(table, asked, show) {
  const { page, phone, press, move: play } = table, deal = dealOf(await record(page)), view = deal.view(), choices = deal.choices();
  const move = table.says[view.phase]?.(view, choices) ?? deal.plain(.5);
  if (move === SILENCE) return goOn(page);
  if (asked === 'name') {
    if (show) await pressAllGames(table, show);
    await press(gameButton(move - NAME));
    return play(RIGHT);
  }
  if (move === YES) await ownPress(true);
  if (!isCard(move)) return play(move === NO ? LEFT : RIGHT);
  if (show) await pressClosed(table, view.hand.filter(card => !choices.includes(card)), deal, show);
  if (phone && await page.$eval(cardButton(move), card => card.dataset.lifted === undefined)) {
    await press(cardButton(move));
    await show?.('lifted');
  }
  await play(cardButton(move));
}

/** Presses a card for each reason why one may not go. */
async function pressClosed({ press, kinds }, closed, deal, show) {
  for (const card of closed) {
    const kind = `closed-${deal.why(card).reason}`;
    if (kinds.has(kind)) continue;
    await press(cardButton(card));
    await show(kind);
  }
}

/** Presses every game of the panel once, open or closed, and the Tout before and after. */
async function pressAllGames({ page, press }, show) {
  await press(TOUT);
  await show('closed-tout');
  for (const game of [0, 1, 2, 3, 9, 10, 11, 12]) {
    await press(gameButton(game));
    await show(await page.$eval(gameButton(game), button => button.getAttribute('aria-pressed') === 'true') ? 'picked' : 'closed-game');
  }
  await press(TOUT);
  await show('picked-tout');
  await press(TOUT);
}

/** A double tap. On a machine that is slow for a moment the second half may come so late that nobody would take it for one: that is made once more. */
async function pressTwice({ page, press }, selector) {
  const seen = () => page.evaluate(() => window.seen()), before = await seen();
  for (let tries = 1; tries <= 3; tries++) {
    await press(selector, 2);
    if (await seen() !== before || await page.evaluate(() => window.between) <= 350) return;
  }
}

/** Opens on your turn what lies over the table, with a double tap, whose second half must not close it again; and closes it. Then all is as it was. */
async function lookAround(table, show) {
  const { press, wrong, where } = table, before = await points(table);
  await pressTwice(table, LEFT);
  await show('last');
  await press(LEFT);
  await pressTwice(table, 'header .said');
  await show('said');
  await press('.buttons button');
  await pressTwice(table, 'header .menu');
  await show('settings');
  await press('.pair button');
  await show('settings-restart');
  await press('.pair button');
  await press('.buttons button');
  if (!before.equals(await points(table))) wrong.push(`${where}: the table is another after a look around`);
}

/** Opens what stands behind a tip that is there, and closes it. Then all is as it was, and the tip can be taken. In a deal with tips there is one wherever you
 * have a choice, or you name a game and a press says that the KI would have passed: any other reason is a fault. */
async function lookBehind(table, asked, show) {
  const { page, press, wrong, where, hasTips } = table;
  // Where the bare table was the button takes no press for a moment after a tap there, and every pause was ended by one.
  await wait(400);
  if (await page.evaluate(() => document.querySelector('.ask button:not([aria-disabled])')?.textContent.trim()) !== MORE) {
    const deal = dealOf(await record(page)), { phase } = deal.view(), answers = deal.choices().filter(move => !isCard(move) || !['kontra', 're'].includes(phase));
    if (!hasTips || !asked || asked === 'sheet' || answers.length < 2) return;
    const line = () => page.$eval('main > .line', line => line.textContent), words = await line();
    await press('.ask button');
    if (phase !== 'name') wrong.push(`${where}: no tip for ${phase}`);
    await until(page, passed => document.querySelector('main > .line').textContent === passed, PASSED, 1000).catch(async () => wrong.push(`${where}: no tip for ${phase}, and the line says "${await line()}"`));
    // It says so for a moment only.
    await until(page, words => document.querySelector('main > .line').textContent === words, words, 5000);
    return;
  }
  const before = await points(table);
  await press('.ask button');
  await show('more');
  await press('.buttons button');
  if (!before.equals(await points(table))) wrong.push(`${where}: the table is another after a look behind the tip`);
}

/** Looks back at a deal that is over, at one decision after another as soon as all of them are known, and goes back. Without tips there is no KI, but the offer to load it. */
async function lookBack({ page, press }, opens, show) {
  await press(opens);
  // Three dots are a mark that is still to come, and the line under a trick has no colour until that is counted.
  await until(page, () => document.querySelector('.strip') && !document.querySelector('.says.waits') && ![...document.querySelectorAll('.column')].some(column => column.querySelectorAll('circle').length > 1 || column.querySelector('.halves i:not(.won, .lost)')), null, 60000);
  await press('.column');
  for (const steps = await page.$$eval('.column', all => all.length); ;) {
    await show('review');
    if (await page.$eval('.strip', strip => Number(strip.getAttribute('aria-valuenow'))) === steps) break;
    await press('.step:last-child button');
  }
  await press('.back button');
}

/** From the bill over all tricks and back over your decisions to the next deal. */
async function settle({ page, press, evening }, show) {
  const { paid, all } = dealOf(await record(page)).bill();
  if (all.length) {
    await press('.buttons button:first-child');
    await show('tricks');
    await press('.buttons button:first-child');
    await lookBack({ page, press }, '.buttons button:nth-child(2)', show);
  }
  await press('.buttons button:last-child');
  await show('dealt');
  const { deal, totals } = await record(page);
  assert.deepEqual([deal, totals], [evening.deal + 1, evening.totals.map((total, place) => total + paid[place])], 'the bill is added to the totals, once');
}

/** Plays a deal picture by picture. */
async function playStill(table) {
  const { page, kinds } = table, show = async kind => { kinds.add(kind); await photograph(table, kind); };
  for (let step = 0; step < 100; step++) {
    const kind = await kindOf(page), asked = await waitsFor(page), isDue = !kinds.has(kind) || table.whole && Boolean(asked || !table.hasTips), evening = await record(page);
    await show(kind);
    if (evening.deal !== table.evening.deal) return;
    if (AGAIN && isDue) {
      const other = kind !== 'bill' && otherwise(evening);
      if (other) await comesAgain(table, other, 'another deal of the hidden cards');
      if (other) others++;
      await comesAgain(table, evening, 'loading again');
    }
    if (kind === 'bill') return settle(table, show);
    if (kind === 'thrown') await lookBack(table, RIGHT, show);
    await lookBehind(table, asked, show);
    if (kind === 'card' && kinds.has('full') && !kinds.has('last')) await lookAround(table, show);
    if (asked) await answer(table, asked, show);
    else await goOn(page);
  }
  throw new Error('the deal does not end');
}

/** Plays a deal as it moves, with photographs one after another while the cards are dealt and while the first trick is played and taken, and says what no
 * card of the hand may do: stand still, and in the next frame, which came in time, stand still in another place; move at all while you are to play, or
 * while your card lies on the table, but for the moment in which you lead and the place of your last card closes; or change its size. */
async function playMoving(table) {
  const { page, where, wrong } = table;
  const photographs = async ms => {
    for (const end = performance.now() + ms; performance.now() < end; await wait(60)) await page.screenshot({ path: `${out}${where}-moving-${String(++table.number).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 70 });
  };
  await photographs(1500);
  for (let asked = null, tricks = 0; asked !== 'sheet'; asked = await waitsFor(page)) {
    if (asked) await answer(table, asked, null);
    if (asked === 'card' && ++tricks === 1) await photographs(5500);
    await wait(50);
  }
  const film = (await page.evaluate(() => window.film)).map(({ stand, ...frame }) => ({ ...frame, stand: new Map(stand) }));
  const LEADING = 400;
  let came = 0;
  film.forEach(({ now, stand, mine, lies, led }, at) => {
    if (lies && !film[at - 1]?.lies) came = now;
    for (const [card, { x, width }] of stand) {
      const [first, before, after] = [at - 2, at - 1, at + 1].map(other => film[other]?.stand.get(card)?.x), way = Math.abs(x - before);
      if (Math.abs(width - film[at - 1]?.stand.get(card)?.width) > .5) wrong.push(`${where}: ${card} is ${width.toFixed(1)} wide in frame ${at}`);
      if (way > 8 && first === before && x === after && now - film[at - 1].now < 100) wrong.push(`${where}: ${card} jumps by ${way.toFixed(1)} in frame ${at} of ${film.length}`);
      if (way > .5 && lies && film[at - 1].lies && !(led && now - came < LEADING)) wrong.push(`${where}: ${card} moves by ${way.toFixed(1)} in frame ${at} while your card lies on the table`);
      if (way > .5 && mine && film[at - 1].mine) wrong.push(`${where}: ${card} moves by ${way.toFixed(1)} in frame ${at} while you are to play`);
    }
  });
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const site = await serveSite(), { check, report } = browserChecks(), kinds = new Set();
/** How often the hidden cards could lie otherwise. */
let others = 0;
/** A case of its own for a deal in a window, which passes if nothing was wrong with any picture. */
const play = (size, name, how, options) => check(`${name} in ${size.join(' x ')}${options ? ', as it moves' : ''}`, async () => {
  const through = async isAgain => {
    let table = null;
    try {
      table = await sitDown(size, name, options);
      await how(table);
      return table;
    } catch (error) {
      // Safari's engine now and then crashes where pages are loaded by the hundred within minutes, as nobody does who plays, and has done so as two networks
      // start. A window that has crashed cannot be loaded again: the deal is played once more in a new one, but not in silence.
      if (!WEBKIT || isAgain || !/crashed/.test(error.message)) throw table?.wrong.length ? new Error(`${error.message}; and the page has said ${JSON.stringify(table.wrong)}`, { cause: error }) : error;
      console.log(`${name}-${size.join('x')}: ${error.message}; played once more`);
    } finally { await table?.browser.close(); }
    return through(true);
  };
  const table = await through(false);
  for (const kind of table.kinds) kinds.add(kind);
  assert.deepEqual(table.wrong, []);
});
try {
  for (const size of WINDOWS) {
    for (const name of names) await play(size, name, playStill);
    if (!chosen.length) await play(size, 'called', playMoving, { moves: true });
  }
  if (!chosen.length) await check(`the deals together bring every picture${AGAIN ? `, ${others} of them also with other hidden cards` : ''}`, async () => {
    assert.deepEqual(KINDS.filter(kind => !kinds.has(kind)), []);
    assert.ok(!AGAIN || others > 75 * WINDOWS.length, `${others}`);
  });
} finally {
  await site.close();
  await report('deals', `${out}report.json`);
}
