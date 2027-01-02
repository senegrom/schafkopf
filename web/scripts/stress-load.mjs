/** Loads the built game again and again in Safari's engine, each time with another position of a deal, and looks whether the notice that it did not load comes over a table that is
 * drawn. For the first few it prints the position, all that the page has said, and whether the game goes on after that.   node scripts/stress-load.mjs <minutes> <windows> */
import { webkit } from 'playwright';
import { Deal } from '../tests/fixtures/engine.js';
import { cards } from '../tests/fixtures/cards.js';
import { SETS } from '../src/cards/sets.js';
import { RULES } from '../src/lib/settings.js';
import { PAGE } from '../src/lib/words.de.js';
import { serveSite } from './static-fixture-server.mjs';

const [minutes, windows] = process.argv.slice(2).map(Number), end = Date.now() + 60000 * minutes, site = await serveSite(), count = { loads: 0, notices: 0, crashes: 0, said: 0 };
const NO = 32, KONTRA = 57, THEIRS = cards('GU GO H8 S8 E7 E8 GA HO HU HA SU SA E9 EO EK SK EA G7 G10 HK EU E10 H7 H10 S7 S9 SO S10 G8 G9 GK H9');
const word = () => Math.floor(Math.random() * 2 ** 32);

/** One position after another: the deal in which it was seen, and deals by chance. */
function* positions() {
  for (let number = 0; ; number++) {
    const isTheirs = number % 2 === 0, seat = isTheirs ? 3 : number % 4, deal = isTheirs ? Deal.restore(RULES, 3, THEIRS, []) : Deal.fresh(RULES, seat, word(), word());
    for (let turn = deal.turn(); turn >= 0; turn = deal.turn()) {
      yield { format: 1, rules: RULES, deal: 12, seat, totals: [-80, 120, -220, 180], ...deal.record() };
      const { phase, trick } = deal.view();
      deal.play(turn === 0 && phase === 'kontra' ? (trick && deal.choices().includes(KONTRA) ? KONTRA : NO) : deal.plain(Math.random()));
    }
    deal.free();
  }
}

async function through(nth) {
  const next = positions();
  while (Date.now() < end) {
    const browser = await webkit.launch(), page = await (await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage(), said = [];
    page.on('pageerror', error => said.push(`pageerror: ${error.message} ${String(error.stack).slice(0, 500)}`));
    page.on('console', message => { if (['warn', 'warning', 'error'].includes(message.type())) said.push(`${message.type()}: ${message.text()}`); });
    await page.addInitScript(() => { if (!sessionStorage.getItem('moves')) Object.defineProperty(document, 'hidden', { get: () => true }); });
    try {
      await page.goto(site.url);
      await page.waitForSelector('main[data-cards]', { timeout: 30000 });
      // As many as a deal there is loaded, and then a browser of its own again.
      for (let load = 0; load < 150 && Date.now() < end; load++) {
        const { value: evening } = next.next(), settings = { pace: 'flott', twice: true, cards: SETS[(nth + load) % SETS.length].id, opponent: 'einfach', tally: load % 4 > 0 };
        said.length = 0;
        await page.evaluate(([evening, settings, moves]) => {
          localStorage.setItem('schafkopf.table.v1', evening);
          localStorage.setItem('schafkopf.settings.v1', settings);
          if (moves) sessionStorage.setItem('moves', 'yes'); else sessionStorage.removeItem('moves');
        }, [JSON.stringify(evening), JSON.stringify(settings), load % 5 === 0]);
        await page.reload();
        await page.waitForSelector('main[data-cards], dialog[open]', { timeout: 30000 });
        await page.waitForTimeout(40);
        count.loads++;
        const words = await page.evaluate(() => document.body.innerText);
        if (said.length) count.said++;
        if (!words.includes(PAGE.failed) && !(said.length && count.said < 6)) continue;
        if (words.includes(PAGE.failed)) count.notices++;
        const isThere = await page.evaluate(() => document.querySelector('main') !== null);
        await page.waitForTimeout(3000);
        console.log(`::warning::window ${nth}, load ${load}: ${words.includes(PAGE.failed) ? 'THE NOTICE' : 'no notice'}, table there: ${isThere}, the same after three seconds: ${await page.evaluate(() => document.body.innerText) === words}; said ${JSON.stringify(said)}; ${JSON.stringify(evening)}; ${JSON.stringify(settings)}`);
      }
    } catch (error) {
      count.crashes++;
      console.log(`window ${nth}: ${String(error.message).split('\n')[0]}; said ${JSON.stringify(said).slice(0, 600)}`);
    } finally { await browser.close().catch(() => {}); }
  }
}

await Promise.all(Array.from({ length: windows }, (_, nth) => through(nth)));
console.log(`::notice::${JSON.stringify(count)}`);
await site.close?.();
process.exit(0);
