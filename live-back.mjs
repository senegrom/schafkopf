// Looks back at a deal on the live page as a phone does: plays one without any help, opens "Rückblick" on its bill, lets the large network come, goes through every step,
// reads what its marks mean, and closes it by the phone's own way back. Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));
const name = 'back', said = [], loaded = [], began = Date.now(), since = () => `${((Date.now() - began) / 1000).toFixed(1)} s`;
const page = await (await browser.createBrowserContext()).newPage();
page.on('console', message => message.type() === 'error' && said.push(message.text()));
page.on('pageerror', error => said.push(String(error)));
page.on('requestfailed', request => said.push(`failed: ${request.url()}`));
page.on('request', request => /network|ort|\.bin|\.wasm/.test(request.url()) && loaded.push(`${since()} ${request.url().split('/').pop()}`));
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
/** Presses the last button that can be seen and has these words. */
const pressed = async source => {
  const found = (await page.evaluateHandle(source => [...document.querySelectorAll('button')].filter(one => {
    const words = (one.innerText.trim() || one.getAttribute('aria-label') || '').replace(/\s+/g, ' ');
    return new RegExp(source).test(words) && !one.disabled && one.offsetParent;
  }).at(-1), source)).asElement();
  if (found) await found.tap().catch(() => {});
  await wait(700);
  return Boolean(found);
};
const isBill = () => page.evaluate(() => Boolean(document.querySelector('dialog[open] .price')) && !document.querySelector('dialog[open] .past'));
const isBack = () => page.evaluate(() => Boolean(document.querySelector('dialog[open] .past')));
const strip = () => page.evaluate(() => document.querySelector('.strip')?.getAttribute('aria-valuetext') ?? '');
const says = () => page.evaluate(() => [...document.querySelectorAll('dialog[open] .says')].map(one => one.innerText.replace(/\s+/g, ' ').trim()).join(' / '));
/** What can be pressed in the sheet that is open. */
const buttons = () => page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].filter(one => one.offsetParent).map(one => (one.innerText.trim() || one.getAttribute('aria-label') || '').replace(/\s+/g, ' ')).filter(one => one && one.length < 40).join(', '));
/** Whether every step of the strip has its mark. */
const isDone = () => page.evaluate(() => {
  const all = [...document.querySelectorAll('.column')].map(one => one.innerText);
  return all.length > 0 && !all.some(one => one.includes('…')) && !document.querySelector('.offer button');
});

/** Plays until there is a bill, and passes wherever it is asked. A deal that is thrown in goes by, and the next one is played. */
async function play() {
  for (const end = Date.now() + 240000; !(await isBill()) && Date.now() < end;) {
    if (await pressed('^(Weiter|Nein)( |$)')) { await wait(400); continue; }
    const cards = await page.$$('main .hand button');
    for (const card of cards) {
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
await shot(await isBill() ? 'the bill' : 'NO BILL');
console.log(name, 'the bill says:', (await words('dialog[open]')).slice(0, 260));
console.log(name, 'loaded until now:', loaded.join(', ') || 'nothing');

console.log(name, 'opens it', await pressed('^R.ckblick$'), await isBack());
await shot('as it opens');
console.log(name, 'it says:', await strip(), '|', (await says()).slice(0, 400), '| buttons:', await buttons());
await wait(1500);
const asked = Date.now();
console.log(name, 'lets the KI come', await pressed('MB|[Ll]aden'));
await wait(1500);
await shot('on its way');
console.log(name, 'meanwhile:', (await says()).slice(0, 300), '| buttons:', await buttons());
for (let i = 0; i < 400 && !(await isDone()); i++) await wait(250);
console.log(name, await isDone() ? 'every step answered after' : 'NOT ANSWERED after', Date.now() - asked, 'ms |', loaded.slice(-6).join(', '));
await wait(4000);
await shot('answered');
console.log(name, 'it says:', await strip(), '|', (await words('dialog[open]')).slice(0, 700));

// To the first step, and from there through all of them.
for (let i = 0; i < 25; i++) {
  const at = await strip();
  await page.tap('.step button').catch(() => {});
  await wait(700);
  if (await strip() === at) break;
}
let last = '', steps = 0;
for (let i = 0; i < 25; i++) {
  const now = `${await strip()} | ${await says()}`;
  if (now === last) break;
  last = now;
  steps += 1;
  console.log(name, 'step', steps, now.slice(0, 440));
  if ([1, 4, 8].includes(steps)) await shot(`step ${steps}`);
  await page.tap('.step:last-child button').catch(() => {});
  await wait(900);
}
console.log(name, 'steps', steps, 'columns', await page.$$eval('.column', all => all.length));

await page.tap('.marks button').catch(() => {});
await wait(1000);
await shot('its marks');
await pressed('^Fertig$');
await page.goBack().catch(() => {});
await wait(1200);
console.log(name, 'the way back of the phone leads to the bill:', await isBill(), !(await isBack()), page.url());
await shot('the bill again');
console.log(name, 'opens it once more', await pressed('^R.ckblick$'), 'and all is there at once:', await isDone());
await pressed('^Zur.ck$');
console.log(name, 'next deal', await pressed('N.chstes Spiel'), !(await isBill()));
await wait(900);
await shot('the next deal');
console.log(name, 'errors:', JSON.stringify(said));
await browser.close();
