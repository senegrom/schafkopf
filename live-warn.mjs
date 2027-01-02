// "nur warnen" on the live page, as a phone uses it: chooses it in the sheet for help, plays deals and lifts every card at each turn before one is played, notes what the line says of them,
// asks for the tip once one was warned of, and opens what stands behind it, with the points for every card. Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const name = 'warn', said = [], began = Date.now(), since = () => `${((Date.now() - began) / 1000).toFixed(1)} s`;
const page = await (await browser.createBrowserContext()).newPage();
page.on('console', message => message.type() === 'error' && said.push(message.text()));
page.on('pageerror', error => said.push(String(error)));
page.on('requestfailed', request => said.push(`failed: ${request.url()}`));
await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await page.goto('https://senegrom.github.io/schafkopf/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('main .hand button', { timeout: 60000 });
await wait(900);

let number = 0;
const words = (selector = 'body') => page.evaluate(selector => (document.querySelector(selector)?.innerText ?? '').replace(/\s+/g, ' ').trim(), selector);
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
const line = () => words('main > .line');
const cards = () => page.$$('main .hand button');
const label = card => card.evaluate(one => (one.getAttribute('aria-label') ?? '').split(',')[0]);

await page.tap('header button[aria-label^="Einstellungen"]').catch(() => {});
await wait(900);
console.log(name, 'opens the help', await pressed('^Hilfe'));
console.log(name, 'chooses it', await pressed('^nur warnen$'));
await shot('the help');
for (let i = 0; i < 240 && /Lädt|lädt/.test(await words('dialog[open]')); i++) await wait(250);
console.log(name, 'the KI is there after', since());
await pressed('^Fertig$');
await pressed('^Fertig$');

const noted = { turns: 0, lifted: 0, costs: 0, against: 0, tipsBefore: 0 };
let isShown = false;
for (let deals = 0; deals < 6 && !isShown; deals++) {
  for (const end = Date.now() + 150000; !(await isBill()) && Date.now() < end;) {
    if (await pressed('^(Weiter|Nein)( |$)')) { await wait(400); continue; }
    if (!/Du bist dran|Du kommst raus|ist gesucht/.test(await words('main'))) { await wait(250); continue; }
    noted.turns += 1;
    // The KI has its moment, as with somebody who looks at his cards first.
    await wait(2500);
    if (/^Tipp$/m.test(await page.evaluate(() => document.querySelector('footer')?.innerText ?? ''))) noted.tipsBefore += 1;
    const all = await cards(), dear = [], before = noted.costs;
    for (const card of all) {
      await card.tap().catch(() => {});
      await wait(250);
      const says = await line(), its = await label(card);
      noted.lifted += 1;
      if (/Kostet im Schnitt/.test(says)) { noted.costs += 1; dear.push(`${its}: ${says}`); } else if (/rät ab/.test(says)) { noted.against += 1; dear.push(`${its}: ${says}`); }
      if (noted.costs === 1 && !before && /Kostet/.test(says)) await shot(`warned: ${dear.at(-1)}`);
    }
    if (dear.length) console.log(name, 'turn', noted.turns, since(), dear.join(' | '));
    // In the first trick nobody knows what a card costs, so the points are looked for from the second on.
    if (noted.costs > before && !isShown) {
      console.log(name, 'asks for the tip', await pressed('^Tipp$'));
      await wait(600);
      await shot('the tip');
      console.log(name, 'opens what stands behind it', await pressed('^Genauer$'));
      for (let i = 0; i < 80 && /…/.test(await words('dialog[open]')); i++) await wait(150);
      console.log(name, 'behind it:', (await words('dialog[open]')).slice(0, 520));
      await shot('behind the tip');
      isShown = /[−≈]/.test(await words('dialog[open]'));
      console.log(name, isShown ? 'the points stand there' : 'NO POINTS behind it');
      await pressed('^Fertig$');
    }
    // The first that may go is played, with a second tap.
    for (const card of await cards()) {
      const before = (await cards()).length;
      await card.tap().catch(() => {});
      await wait(200);
      if ((await cards()).length === before) await card.tap().catch(() => {});
      await wait(400);
      if ((await cards()).length !== before || await isBill()) break;
    }
  }
  await wait(900);
  console.log(name, 'the bill says:', (await words('dialog[open]')).slice(0, 90));
  await pressed('N.chstes Spiel');
}
console.log(name, 'noted:', JSON.stringify(noted), noted.costs && isShown ? '' : 'NOT WARNED of what a card costs');
console.log(name, 'errors:', JSON.stringify(said));
await browser.close();
