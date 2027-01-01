// The side table on the live page, as a phone uses it: plays a deal, looks back at it, plays it once more from one of its steps to the bill, goes back to that step; and then watches the KI
// from the sheet for help, move by move and by itself, and comes back to its own deal. Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const name = 'aside', said = [], began = Date.now(), since = () => `${((Date.now() - began) / 1000).toFixed(1)} s`;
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
  const found = (await page.evaluateHandle(source => [...document.querySelectorAll('button')].filter(one => {
    const words = (one.innerText.trim() || one.getAttribute('aria-label') || '').replace(/\s+/g, ' ');
    return new RegExp(source).test(words) && !one.disabled && one.getAttribute('aria-disabled') !== 'true' && one.offsetParent;
  }).at(-1), source)).asElement();
  if (found) await found.tap().catch(() => {});
  await wait(700);
  return Boolean(found);
};
const isBill = () => page.evaluate(() => Boolean(document.querySelector('dialog[open] .price')) && !document.querySelector('dialog[open] .past'));
const isBack = () => page.evaluate(() => Boolean(document.querySelector('dialog[open] .past')));
const strip = () => page.evaluate(() => document.querySelector('.strip')?.getAttribute('aria-valuetext') ?? '');

/** Plays until there is a bill, and passes wherever it is asked. */
async function play(most = 240000) {
  for (const end = Date.now() + most; !(await isBill()) && Date.now() < end;) {
    if (await pressed('^(Weiter|Nein)( |$)')) { await wait(400); continue; }
    for (const card of await page.$$('main .hand button')) {
      const before = (await page.$$('main .hand button')).length;
      await card.tap().catch(() => {});
      await wait(180);
      await card.tap().catch(() => {});
      await wait(350);
      if ((await page.$$('main .hand button')).length !== before || await isBill()) break;
    }
    await wait(300);
  }
  await wait(1200);
}

await play();
console.log(name, 'the bill says:', (await words('dialog[open]')).slice(0, 160));
console.log(name, 'looks back', await pressed('^R.ckblick$'), await isBack());
await wait(1500);
// To the first step, and two on from there, so that something is left to play.
for (let i = 0; i < 25; i++) {
  const at = await strip();
  await page.tap('.step button').catch(() => {});
  await wait(500);
  if (await strip() === at) break;
}
for (let i = 0; i < 2; i++) { await page.tap('.step:last-child button').catch(() => {}); await wait(700); }
const step = await strip();
console.log(name, 'stands at', step);
await shot('the look back');
console.log(name, 'plays on from here', await pressed('^Ab hier nochmal$'), !(await isBack()));
await wait(1500);
await shot('once more');
console.log(name, 'the table says:', (await words('header')).slice(0, 120));
await play();
await shot(await isBill() ? 'the bill of the exercise' : 'NO BILL');
console.log(name, 'its bill says:', (await words('dialog[open]')).slice(0, 220));
console.log(name, 'done with it', await pressed('^Fertig$'), 'back at the step:', await isBack(), await strip() === step);
await shot('back at the step');
await pressed('^Zur.ck$');
console.log(name, 'next deal', await pressed('N.chstes Spiel'), !(await isBill()));
await wait(1500);

const own = async () => (await page.$$eval('main .hand button', all => all.map(one => (one.getAttribute('aria-label') ?? '').split(',')[0]))).join(' ');
const mine = await own();
await page.tap('header button[aria-label^="Einstellungen"]').catch(() => {});
await wait(900);
console.log(name, 'opens the help', await pressed('^Hilfe'));
console.log(name, 'watches', await pressed('^Zuschauen'));
await wait(1500);
await shot('watching');
const next = () => page.evaluate(() => {
  const one = [...document.querySelectorAll('button')].find(one => /chster Zug/.test(one.innerText));
  return !one ? 'not there' : one.disabled || one.getAttribute('aria-disabled') === 'true' ? 'faint' : 'ready';
});
for (let i = 0; i < 360 && await next() !== 'ready'; i++) await wait(250);
console.log(name, 'its first move is there after', since());
let moves = 0;
for (const end = Date.now() + 90000; moves < 4 && Date.now() < end && !(await isBill());) {
  if (await next() === 'ready' && await pressed('chster Zug$')) {
    moves += 1;
    console.log(name, 'move', moves, since(), (await words('main')).slice(0, 140));
    if (moves === 3) await shot('after three moves');
  }
  await wait(400);
}
console.log(name, 'goes on by itself', await pressed('^Von selbst$'));
await wait(2500);
await shot('by itself');
for (const end = Date.now() + 120000; !(await isBill()) && Date.now() < end;) await wait(500);
await wait(900);
await shot(await isBill() ? 'the bill of what it has played' : 'NO BILL');
console.log(name, 'its bill says:', (await words('dialog[open]')).slice(0, 200));
console.log(name, 'leaves it', await pressed('^Fertig$'), 'own deal as it was:', await own() === mine, !(await isBill()));
await wait(900);
await shot('its own deal again');
console.log(name, 'errors:', JSON.stringify(said));
await browser.close();
