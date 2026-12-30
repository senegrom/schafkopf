// At the real table on the live page, as a phone does it: tells who deals and one's own eight cards, says that nobody plays, and looks back at that deal from the menu, with the cards of
// the others as backs. Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const name = 'there', said = [], began = Date.now(), since = () => `${((Date.now() - began) / 1000).toFixed(1)} s`;
const page = await (await browser.createBrowserContext()).newPage();
page.on('console', message => message.type() === 'error' && said.push(message.text()));
page.on('pageerror', error => said.push(String(error)));
page.on('requestfailed', request => said.push(`failed: ${request.url()}`));
await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await page.goto('https://senegrom.github.io/schafkopf/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('main .hand button', { timeout: 60000 });
await wait(900);

let number = 0;
const words = (selector = 'body') => page.evaluate(selector => (document.querySelector(selector)?.innerText ?? '').replace(/\s+/g, ' '), selector);
const shot = async what => {
  number += 1;
  await page.screenshot({ path: `out/${name}-${number}.png` });
  console.log(name, number, since(), what);
};
const pressed = async source => {
  const found = (await page.evaluateHandle(source => [...document.querySelectorAll('button, label')].filter(one => {
    const words = `${one.innerText.trim()} ${one.getAttribute('aria-label') || ''}`.replace(/\s+/g, ' ').trim();
    return new RegExp(source).test(words) && !one.disabled && one.offsetParent;
  }).at(-1), source)).asElement();
  if (found) await found.tap().catch(() => {});
  await wait(800);
  return Boolean(found);
};

await page.tap('header button[aria-label^="Einstellungen"]').catch(() => {});
await wait(900);
console.log(name, 'opens the help', await pressed('^Hilfe'));
console.log(name, 'goes to the real table', await pressed('^Ganzes Spiel'));
await wait(1500);
await shot('at the real table');
console.log(name, 'says:', (await words()).slice(0, 260), '|', page.url());
console.log(name, 'Links deals', await pressed('^Links.*gibt|Links gibt'));
// 0 to 31, suit x 8 + rank: a good hand, so that the KI would have played.
for (const card of ['Eichel-Ober', 'Herz-Ober', 'Gras-Unter', 'Schellen-Unter', 'Herz-Zehn', 'Herz-Acht', 'Gras-Zehn', 'Schellen-Neun']) {
  const key = await page.$(`.keys button[aria-label^="${card}"]`);
  await key?.tap().catch(() => {});
  await wait(260);
}
await wait(2500);
await shot('eight cards told');
console.log(name, 'says:', (await words()).slice(0, 300));
await page.waitForSelector('main[data-ki="ready"]', { timeout: 60000 }).catch(() => console.log(name, 'the KI is not ready'));
await wait(2500);
await shot('with a tip');
console.log(name, 'nobody plays', await pressed('^Keiner'));
await wait(1500);
await shot('thrown in');
console.log(name, 'says:', (await words()).slice(0, 260));
const menu = async () => { await page.tap('header button[aria-label^="Am echten Tisch"], header button[aria-label*="Menü"], header button[aria-label*="Hilfe"]').catch(() => {}); await wait(900); };
await menu();
await shot('the menu');
console.log(name, 'menu:', (await words('dialog[open]')).slice(0, 300));
console.log(name, 'opens the look back', await pressed('^Rückblick'));
await wait(3500);
await shot('the look back');
console.log(name, 'look back:', await page.evaluate(() => document.querySelector('.strip')?.getAttribute('aria-valuetext') ?? 'NO STRIP'), '|', (await words('dialog[open]')).slice(0, 520));
await page.goBack().catch(() => {});
await wait(1200);
console.log(name, 'the way back of the phone stays at the real table:', page.url(), await page.evaluate(() => Boolean(document.querySelector('main.real'))));
await shot('back at the real table');
console.log(name, 'errors:', JSON.stringify(said));
await browser.close();
