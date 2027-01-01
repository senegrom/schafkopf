// Uses the help on the live page as a phone does: switches the tips on, reads one, plays a deal with them, and writes a game down in the bill for real cards.
// Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const name = 'tips', said = [], began = Date.now();
const page = await (await browser.createBrowserContext()).newPage();
page.on('console', message => message.type() === 'error' && said.push(message.text()));
page.on('pageerror', error => said.push(String(error)));
page.on('requestfailed', request => said.push(`failed: ${request.url()}`));
await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await page.goto('https://senegrom.github.io/schafkopf/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('main .hand button', { timeout: 60000 });
await wait(900);

let number = 0;
const words = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const shot = async what => {
  number += 1;
  await page.screenshot({ path: `out/${name}-${number}.png` });
  console.log(name, number, what, '|', (await words()).slice(0, 420));
};
/** The buttons and boxes that can be seen and pressed, by what stands on them. */
const pressed = async (source, first = false) => {
  const found = (await page.evaluateHandle((source, first) => {
    const all = [...document.querySelectorAll('button, label')].filter(one => {
      const words = (one.innerText.trim() || one.getAttribute('aria-label') || '').replace(/\s+/g, ' ');
      return new RegExp(source).test(words) && !one.disabled && one.offsetParent;
    });
    return first ? all[0] : all.at(-1);
  }, source, first)).asElement();
  if (found) await found.tap().catch(() => {});
  await wait(600);
  return Boolean(found);
};
const menu = async () => { await page.tap('header button[aria-label^="Einstellungen"]').catch(() => {}); await wait(900); };
const isOver = async () => /N.chstes Spiel/.test(await words());
const hasTurn = async () => /Du bist dran|Du kommst raus|ist gesucht|Spielst du|Was spielst du|Kontra\?|Re\?/.test(await words()) || await flag();
const flag = () => page.evaluate(() => [...document.querySelectorAll('main *')].some(one => !one.children.length && /^(Tipp( \d+.%)?|\d+.%)$/.test(one.textContent.trim())));

await menu();
await shot('the settings');
console.log(name, 'opens the help', await pressed('^Hilfe'));
await shot('the help');
console.log(name, 'chooses always', await pressed('^immer$'), 'and the shares', await pressed('Prozente dazu'));
await shot('it loads');
await pressed('^Fertig$');
await pressed('^Fertig$');
for (let i = 0; i < 400 && !(await flag()); i++) await wait(250);
console.log(name, await flag() ? 'first tip after' : 'NO TIP after', Date.now() - began, 'ms');
await shot('a tip');

let tips = 0, turns = 0;
const end = Date.now() + 200000;
while (!(await isOver()) && Date.now() < end) {
  if (!(await hasTurn())) { await wait(300); continue; }
  turns += 1;
  for (let i = 0; i < 20 && !(await flag()); i++) await wait(200);
  const has = await flag();
  tips += Number(has);
  if (has && [1, 4, 7].includes(turns)) {
    await pressed('^Genauer$');
    await shot('more');
    await pressed('^Fertig$');
  }
  // Beside the word may stand how much the KI is for it.
  if (await pressed('^(Weiter|Nein)( |$)')) { await wait(700); continue; }
  const cards = () => page.$$eval('main .hand button', all => all.length), before = await cards();
  for (let i = 0; i < before && (await cards()) === before && !(await isOver()); i++) {
    const card = (await page.$$('main .hand button'))[i];
    if (!card) break;
    await card.tap().catch(() => {});
    await wait(250);
    await card.tap().catch(() => {});
    await wait(450);
  }
  await wait(400);
}
await wait(1200);
await shot(await isOver() ? 'the bill' : 'NOT AT THE END');
console.log(name, 'turns', turns, 'with a tip', tips);
await pressed('N.chstes Spiel');
await wait(900);
await menu();
console.log(name, 'opens the evening', await pressed('^Hilfe'), await pressed('^Abrechnung'));
await shot('an evening');
for (const [what, first] of [['^Dr.ben$', true], ['^Rufspiel$', true], ['^Rechts$', false]]) console.log(name, 'taps', what, await pressed(what, first));
// The first tap on the plus of the Augen says that they have won.
console.log(name, 'buttons without words:', await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].map(one => `${one.innerText.trim()}/${one.getAttribute('aria-label') ?? ''}`).join(' ; ').slice(0, 700)));
await pressed('^(\\+|Mehr Augen.*|Augen.*mehr.*|Eins mehr.*)$', true);
await shot('a real game');
console.log(name, 'writes it down', await pressed('^Aufschreiben$'));
await shot('written');
console.log(name, 'errors:', JSON.stringify(said));
await browser.close();
