// Counts along on the live page as a phone does: ticks "Mitzählen", plays a deal against the strong opponents, reads the two fields as it goes, opens "Noch draußen" and lets the KI
// guess, and switches it off again. Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const name = 'tally', said = [], began = Date.now(), since = () => `${((Date.now() - began) / 1000).toFixed(1)} s`;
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
    const words = (one.innerText.trim() || one.getAttribute('aria-label') || '').replace(/\s+/g, ' ');
    return new RegExp(source).test(words) && !one.disabled && one.offsetParent;
  }).at(-1), source)).asElement();
  if (found) await found.tap().catch(() => {});
  await wait(700);
  return Boolean(found);
};
const isBill = () => page.evaluate(() => Boolean(document.querySelector('dialog[open] .price')) && !document.querySelector('dialog[open] .past'));
/** All that a listener would be told of the fields, whatever they are called. */
const fields = () => page.evaluate(() => [...document.querySelectorAll('main button')].filter(one => /Trumpf|Farben|drau/.test(one.innerText + (one.getAttribute('aria-label') ?? '')) && !one.closest('.hand')).map(one => (one.getAttribute('aria-label') || one.innerText).replace(/\s+/g, ' ').slice(0, 260)));

await page.tap('header button[aria-label^="Einstellungen"]').catch(() => {});
await wait(900);
console.log(name, 'chooses stark', await pressed('^stark$'));
console.log(name, 'opens the help', await pressed('^Hilfe'));
await shot('the help');
console.log(name, 'ticks it', await pressed('Mitz.hlen'));
await shot('ticked');
await pressed('^Fertig$');
await pressed('^Fertig$');
await wait(4000);
await shot('at the table');
console.log(name, 'fields:', JSON.stringify(await fields()));

let turns = 0, guessed = false;
for (const end = Date.now() + 260000; !(await isBill()) && Date.now() < end;) {
  if (await pressed('^(Weiter|Nein)( |$)')) { await wait(400); continue; }
  const isMine = /Du bist dran|Du kommst raus|ist gesucht/.test(await words());
  if (!isMine) { await wait(250); continue; }
  turns += 1;
  console.log(name, 'turn', turns, since(), JSON.stringify(await fields()).slice(0, 520));
  if (turns === 2 || turns === 5) await shot(`turn ${turns}`);
  if (!guessed && turns >= 3) {
    const field = (await page.evaluateHandle(() => [...document.querySelectorAll('main button')].find(one => /Trumpf|Farben/.test(one.innerText + (one.getAttribute('aria-label') ?? '')) && !one.closest('.hand')))).asElement();
    await field?.tap().catch(() => {});
    await wait(900);
    console.log(name, 'still out:', (await words('dialog[open]')).slice(0, 520));
    await shot('still out');
    console.log(name, 'lets the KI guess', await pressed('Die KI sch.tzt'));
    await wait(2500);
    console.log(name, 'guess:', (await words('dialog[open]')).slice(0, 620));
    await shot('the KI guesses');
    await pressed('^Fertig$');
    guessed = true;
  }
  const cards = await page.$$('main .hand button');
  for (const card of cards) {
    const before = (await page.$$('main .hand button')).length;
    await card.tap().catch(() => {});
    await wait(180);
    if (turns === 4) await shot('a card lifted');
    await card.tap().catch(() => {});
    await wait(350);
    if ((await page.$$('main .hand button')).length !== before || await isBill()) break;
  }
  await wait(300);
}
await wait(1200);
await shot(await isBill() ? 'the bill' : 'NO BILL');
console.log(name, 'turns', turns, '| next deal', await pressed('N.chstes Spiel'));
await page.tap('header button[aria-label^="Einstellungen"], header button').catch(() => {});
await wait(900);
await pressed('^Hilfe');
console.log(name, 'switches it off', await pressed('Mitz.hlen'));
await pressed('^Fertig$');
await pressed('^Fertig$');
await wait(900);
console.log(name, 'fields without it:', JSON.stringify(await fields()));
await shot('without it');
console.log(name, 'errors:', JSON.stringify(said));
await browser.close();
