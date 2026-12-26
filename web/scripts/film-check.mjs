/** Films a trick and a new deal as single frames, to look at how the cards move. */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { launchChrome, ownPress } from './browser-harness.mjs';
import { serveSite } from './static-fixture-server.mjs';

const out = fileURLToPath(new URL('../test-results/film/', import.meta.url));
await mkdir(out, { recursive: true });
const site = await serveSite(), browser = await launchChrome();
try {
  const page = await browser.newPage(), client = await page.createCDPSession();
  await page.setViewport({ width: 390, height: 664, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  let frames = [], from = 0;
  client.on('Page.screencastFrame', ({ data, sessionId, metadata }) => { frames.push([metadata.timestamp, data]); void client.send('Page.screencastFrameAck', { sessionId }); });
  const film = async () => { frames = []; from = Date.now() / 1000; await client.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 }); };
  const keep = async name => {
    await client.send('Page.stopScreencast');
    for (const [time, data] of frames) await writeFile(`${out}${name}-${String(Math.round((time - from) * 1000)).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64'));
    console.log(name, frames.length, 'frames');
  };
  const at = async selector => { const box = await page.$eval(selector, element => { const { x, y, width, height } = element.getBoundingClientRect(); return [x + width / 2, y + height / 2]; }); return box; };
  const tap = async selector => page.touchscreen.tap(...await at(selector));
  const asked = () => page.waitForFunction(() => document.querySelector('dialog[open], .naming, footer.wide button, .spot.outline'), { timeout: 60000, polling: 50 })
    .then(() => page.evaluate(() => (document.querySelector('dialog[open]') ? 'sheet' : document.querySelector('.naming') ? 'name' : document.querySelector('footer.wide button') ? 'say' : 'card')));
  await page.goto(site.url);
  await page.waitForSelector('main');
  let played = 0, bills = 0;
  while (bills < 1) {
    const what = await asked();
    await ownPress();
    if (what === 'card') {
      played++;
      if (played === 2) await film();
      await tap('.hand button:not([aria-disabled])');
      if (played !== 1) await new Promise(done => setTimeout(done, 250));
      await tap('.hand button:not([aria-disabled])');
      if (played === 2) { await new Promise(done => setTimeout(done, 7000)); await keep('trick'); }
    } else if (what === 'say') {
      if (played === 0) await film();
      await tap('footer .left button');
      if (played === 0) { await new Promise(done => setTimeout(done, 5000)); await keep('say'); }
    } else if (what === 'name') {
      await tap('.naming button:not([aria-disabled]):not([role])');
      await ownPress();
      await tap('footer .right button');
    } else {
      bills++;
      await film();
      await tap('dialog[open] .buttons button:last-child');
      await new Promise(done => setTimeout(done, 1500));
      await keep('deal');
    }
  }
} finally {
  await browser.close();
  await site.close();
}
