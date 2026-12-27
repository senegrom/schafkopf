// Opens the live page as two phones do, waits for the network, photographs the settings and plays the first deal to its end. Runs on GitHub.
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const wait = ms => new Promise(done => setTimeout(done, ms));

async function look(name, width, height, opponent = null) {
  const page = await (await browser.createBrowserContext()).newPage(), said = [], began = Date.now();
  page.on('console', message => message.type() === 'error' && said.push(message.text()));
  page.on('pageerror', error => said.push(String(error)));
  page.on('requestfailed', request => said.push(`failed: ${request.url()}`));
  await page.setViewport({ width, height, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.goto('https://senegrom.github.io/schafkopf/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main .hand button', { timeout: 60000 });
  console.log(name, 'cards after', Date.now() - began, 'ms');
  let number = 0;
  const shot = async what => {
    await page.screenshot({ path: `out/${name}-${++number}.png` });
    console.log(name, number, what, '|', await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 260)));
  };
  const button = words => page.evaluateHandle(source => [...document.querySelectorAll('button')].findLast(b => new RegExp(source).test(b.innerText.trim()) && !b.disabled && b.offsetParent), words);
  const tap = async words => { const found = (await button(words)).asElement(); if (found) await found.tap().catch(() => {}); return Boolean(found); };
  await wait(900);
  await shot('dealt');
  await page.waitForSelector('main[data-network="ready"]', { timeout: 90000 }).then(() => console.log(name, 'network ready after', Date.now() - began, 'ms'), () => console.log(name, 'NETWORK NOT READY'));
  await page.tap('header button[aria-label^="Einstellungen"]');
  await wait(1200);
  await shot('settings');
  if (opponent) {
    const chosen = Date.now();
    console.log(name, 'chooses', opponent, await tap(`^${opponent}$`));
    await wait(700);
    await shot('it loads');
    await page.waitForSelector('main[data-network="ready"]', { timeout: 120000 }).then(() => console.log(name, opponent, 'ready after', Date.now() - chosen, 'ms'), () => console.log(name, opponent, 'NOT READY'));
    await wait(500);
    await shot('it is there');
    const kept = await page.evaluate(async () => (await Promise.all((await caches.keys()).filter(key => key.includes('network')).map(async key => (await (await caches.open(key)).keys()).length))).join());
    console.log(name, 'pieces kept:', kept, 'setting:', await page.evaluate(() => localStorage.getItem('schafkopf.settings.v1')));
  }
  await tap('^Fertig$');
  await wait(600);
  // No to every question, and the first card that is open whenever it is our turn.
  const cards = () => page.$$eval('main .hand button', all => all.length), isOver = async () => Boolean((await button('N.chstes Spiel')).asElement());
  const end = Date.now() + 200000;
  let halfway = false;
  while (!await isOver() && Date.now() < end) {
    if (await tap('^(Weiter|Nein)$')) { await wait(800); continue; }
    const before = await cards();
    for (let i = 0; i < before && await cards() === before && !await isOver(); i++) {
      const card = (await page.$$('main .hand button'))[i];
      if (!card) break;
      await card.tap().catch(() => {});
      await wait(300);
      await card.tap().catch(() => {});
      await wait(500);
    }
    await wait(600);
    if (!halfway && await cards() <= 5) { halfway = true; await shot('halfway'); }
  }
  await wait(1500);
  await shot(await isOver() ? 'the bill' : 'NOT AT THE END');
  const worker = await page.evaluate(async () => (await navigator.serviceWorker?.getRegistration())?.active?.state);
  console.log(name, 'errors:', JSON.stringify(said), 'network:', await page.$eval('main', main => main.dataset.network), 'worker:', worker);
}

await Promise.all([look('390', 390, 664, 'stark'), look('320', 320, 568)]);
await browser.close();
