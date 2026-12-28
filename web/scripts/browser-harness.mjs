/** What the browser checks share: finding and launching Chrome, and running
 * named cases into a report whose failures set the exit status. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// A call to the browser is ten calls deep: with more of them a failure also
// tells which line of a check it came from.
Error.stackTraceLimit = 40;

// CHROME_BIN wins; otherwise the usual installs on Linux, Windows and macOS.
const CHROME = [
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

export function chromePath() {
  const found = process.env.CHROME_BIN || CHROME.find(existsSync);
  assert.ok(found, 'Set CHROME_BIN to a Chrome or Chromium executable');
  return found;
}

/** Headless Chrome with the flags a CI container needs; options add to them.
 * Chrome has 60 s to start, not puppeteer's 30, and one that fails to start is
 * tried once more: in CI a Chrome once did not answer within 30 s, and the
 * check failed before any case ran. */
export async function launchChrome({ args = [], ...options } = {}) {
  const { default: puppeteer } = await import('puppeteer-core');
  const executablePath = chromePath();
  const launch = () => puppeteer.launch({ executablePath, headless: true, timeout: 60000, ...options,
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...args] });
  try {
    return await launch();
  } catch (error) {
    console.error(`Chrome did not start, trying once more: ${error.message}`);
    return launch();
  }
}

// The windows that are looked at, a small phone, a common one, a laptop and a
// phone on its side, unless WINDOW=390x664 names others.
export const WINDOWS = (process.env.WINDOW || '320x568 390x664 1280x720 568x268').split(' ').map(window => window.split('x').map(Number));
// ENGINE=webkit asks for Safari's engine in place of Chrome. The font is the
// phone's: the iPhone's own on a Mac, and Android's, which the workflow installs.
export const WEBKIT = process.env.ENGINE === 'webkit', FONT = WEBKIT ? 'system-ui' : 'Roboto';

/** A page in a browser of its own, in a window of this size, which is a phone's
 * if it is less wide than a laptop's. `before` runs there with `given` at every
 * load, ahead of the page's own scripts; `text` sets the size of the words as a
 * phone's settings do; `tap` is a finger's, or a mouse's click. The screen has
 * `ratio` points for one of the page. */
export async function openWindow([width, height], { moves = false, before = () => {}, given = null, ratio = 2 } = {}) {
  const phone = width < 1000, deviceScaleFactor = ratio, reducedMotion = moves ? 'no-preference' : 'reduce';
  const open = WEBKIT ? inWebKit : inChrome;
  const { browser, page, text } = await open({ width, height, deviceScaleFactor, isMobile: phone, hasTouch: phone }, reducedMotion, before, given);
  return { browser, page, text, phone, tap: (x, y) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)) };
}
async function inChrome(viewport, reducedMotion, before, given) {
  // On a screen that it only emulates Chrome puts everything on whole points of
  // the page. With a broken ratio those are not whole on the screen, and what is
  // sharp on a real one is blurred: so there the ratio is the browser's own.
  const { deviceScaleFactor } = viewport, isWhole = Number.isInteger(deviceScaleFactor);
  const browser = await launchChrome({ protocolTimeout: 30000, args: isWhole ? [] : [`--force-device-scale-factor=${deviceScaleFactor}`] });
  const page = await browser.newPage(), client = await page.createCDPSession();
  await page.setViewport(isWhole ? viewport : { ...viewport, deviceScaleFactor: 0 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reducedMotion }]);
  await page.evaluateOnNewDocument(before, given);
  return { browser, page, text: pixels => client.send('Page.setFontSizes', { fontSizes: { standard: pixels, fixed: pixels } }) };
}
/** Playwright brings Safari's engine, and only the workflow installs it. */
async function inWebKit({ width, height, ...device }, reducedMotion, before, given) {
  const { webkit } = await import('playwright'), browser = await webkit.launch();
  const page = await (await browser.newContext({ viewport: { width, height }, ...device, reducedMotion })).newPage();
  await page.addInitScript(before, given);
  return { browser, page, text: pixels => page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, pixels) };
}

/** A browser for a check that opens its windows itself. */
export const launchBrowser = async () => (WEBKIT ? (await import('playwright')).webkit.launch() : launchChrome());

/** Runs in the page at every load, ahead of its own scripts. */
export const beforeLoad = (page, run, given = null) => (WEBKIT ? page.addInitScript(run, given) : page.evaluateOnNewDocument(run, given));

/** Waits in the page until `test` says so of what is `given`: the two drivers
 * take these in another order. */
export const until = (page, test, given = null, timeout = 60000) => (WEBKIT ? page.waitForFunction(test, given, { timeout, polling: 50 })
  : page.waitForFunction(test, { timeout, polling: 50 }, given));

/** The game once it draws the chosen cards: until their pictures are there, the drawn ones stand in. */
export const CARDS_THERE = 'main[data-cards]';

/** Waits until a press is one of its own: new buttons in the foot take none that
 * comes within 0.4 s of another, so that a double tap answers no second
 * question. `plays` is for "Ich spiele", which takes none in the first 1.6 s of
 * a deal, as it comes where the button to the next deal was. */
export const ownPress = (plays = false) => new Promise(done => setTimeout(done, plays ? 1700 : 450));

/** Waits until a page is at rest: four frames in a row in which nothing moves
 * but the line that runs down over a question. Counted in the page, for a slow
 * machine to come to the same moment as a fast one. A window that has just come
 * to the front now and then draws no frame at all: a second counts as one, and
 * whatever was about to move there never would, so nobody waits for it. Nor for
 * what was to move as another window was in front and has not begun five seconds
 * later: some of that Chrome never begins, however many frames it draws. */
export const atRest = page => page.evaluate(async () => {
  const waiting = new Map(), hasGivenUp = motion => {
    if (!motion.pending) return false;
    if (!waiting.has(motion)) waiting.set(motion, performance.now());
    return performance.now() - waiting.get(motion) > 5000;
  };
  // All of them at once, so that several are given up together.
  const moving = () => document.getAnimations().filter(motion => motion.playState === 'running' && !motion.effect.target.matches('.time') && !hasGivenUp(motion)).length > 0;
  for (let still = 0; still < 4;) {
    const isDrawn = await new Promise(done => { requestAnimationFrame(() => done(true)); setTimeout(() => done(false), 1000); });
    still = isDrawn && moving() ? 0 : still + 1;
  }
});

/** How well the words of the elements matching `selector` can be read: their
 * colour as drawn, with their own opacity and every ancestor's, against each
 * pixel behind each piece of text's box, in one screenshot of the screen with
 * no words drawn (for light words, the lightest pixel). The first is brought
 * onto the middle of the screen, and every one on the screen with it is read,
 * once nothing of it or around it is still easing into a new style, which
 * fails the reading if it lasts ten seconds. Answers the worst one's ratio,
 * colour, opacity (its own times every ancestor's), the pixel behind it that
 * gives that ratio, and its words. */
export async function wordsContrast(page, selector) {
  // Each piece of text in them, its own box: a card drawn among the words
  // is no part of what is behind them.
  const { words, stillEasing } = await page.$$eval(selector, async elements => {
    elements[0]?.scrollIntoView({ block: 'center', inline: 'nearest' });
    // Under reduced motion every change of style eases over a hundredth of a
    // millisecond (app.css), and for some frames after it an element still
    // reads as it was. So the words are read in the very task that finds no
    // transition running on them, in them or on what holds them. A CSS
    // animation is no transition: one that never ends would be waited for in
    // vain.
    const easing = () => elements.some(element => {
      const running = element.getAnimations({ subtree: true });
      for (let up = element.parentElement; up; up = up.parentElement) running.push(...up.getAnimations());
      return running.some(animation => animation instanceof CSSTransition);
    });
    // A frame at a time, or a twentieth of a second where no frame comes, so
    // that the ten seconds waited at most do end.
    const until = performance.now() + 10000;
    let stillEasing = easing();
    while (stillEasing && performance.now() < until) {
      await new Promise(done => { requestAnimationFrame(done); setTimeout(done, 50); });
      stillEasing = easing();
    }
    const found = [];
    for (const element of elements) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        if (!node.textContent.trim() || parent.closest('.visually-hidden')) continue;
        let opacity = 1;
        for (let up = parent; up; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity);
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) {
          // Only what a box that scrolls or clips lets be seen of it.
          let [left, top, right, bottom] = [box.left, box.top, box.right, box.bottom];
          for (let up = parent.parentElement; up; up = up.parentElement) {
            const style = getComputedStyle(up);
            if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
            const clip = up.getBoundingClientRect();
            [left, top, right, bottom] = [Math.max(left, clip.left), Math.max(top, clip.top), Math.min(right, clip.right), Math.min(bottom, clip.bottom)];
          }
          found.push({ colour: getComputedStyle(parent).color, opacity, text: node.textContent.trim().slice(0, 40),
            // Without the points at its edge that it has only a part of: another colour may begin there.
            box: [Math.ceil(left * devicePixelRatio), Math.ceil(top * devicePixelRatio), Math.floor(right * devicePixelRatio), Math.floor(bottom * devicePixelRatio)] });
        }
      }
    }
    return { stillEasing, words: found.filter(({ box }) => box[2] - box[0] >= 2 && box[3] - box[1] >= 2 && box[1] >= 0 && box[3] <= innerHeight * devicePixelRatio) };
  });
  assert.ok(!stillEasing, `the words matching ${selector}, or what holds them, were still easing into a new style after ten seconds`);
  assert.ok(words.length, `no words match ${selector} on the screen`);
  // The words go at once, with no transition: a picture taken in the frame of
  // one held the word, which then read as its own ground, 1 to 1. The picture
  // waits until no word has a colour left, and for the frames that paint that.
  const hidden = await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; }' });
  let shot;
  try {
    await page.waitForFunction(selector => [...document.querySelectorAll(selector)].every(element =>
      [element, ...element.querySelectorAll('*')].every(node => /, 0\)$|^transparent$/.test(getComputedStyle(node).color))), { timeout: 10000 }, selector);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
    shot = await page.screenshot({ encoding: 'base64', type: 'png' });
  } finally { await hidden.evaluate(node => node.remove()); }
  // The screenshot is read back in the page, which decodes a PNG already.
  return page.evaluate(async (shot, words) => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const light = rgb => rgb.map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    let worst = null;
    for (const { colour, opacity, text, box } of words) {
      const [left, top] = [Math.max(0, box[0]), Math.max(0, box[1])];
      const [right, bottom] = [Math.min(image.width, box[2]), Math.min(image.height, box[3])];
      const pixels = context.getImageData(left, top, right - left, bottom - top).data;
      const parts = colour.match(/[\d.]+/g).map(Number), alpha = (parts[3] ?? 1) * opacity;
      for (let at = 0; at < pixels.length; at += 4) {
        const behind = [pixels[at], pixels[at + 1], pixels[at + 2]];
        const drawn = parts.slice(0, 3).map((v, i) => v * alpha + behind[i] * (1 - alpha));
        const x = light(drawn), y = light(behind), ratio = (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
        if (!worst || ratio < worst.ratio) worst = { ratio, ground: `rgb(${behind.join(', ')})`, colour, opacity: Math.round(opacity * 1000) / 1000, text };
      }
    }
    return worst;
  }, shot, words);
}

/** Named cases, run one after another. A case can open several browser
 * contexts: pushed to `contexts`, they are all closed before the next case,
 * whether it passed or not, and a context that fails to close fails it too. */
export function browserChecks() {
  const results = [], contexts = [];
  async function check(name, body) {
    const failures = [];
    try { await body(); } catch (error) { failures.push(error); }
    // No context may carry its engine, workers and service workers on into
    // the next case.
    const closed = await Promise.allSettled(contexts.splice(0).map(async context => context.close()));
    for (const result of closed) if (result.status === 'rejected') failures.push(result.reason);
    if (failures.length) {
      const error = failures.map(failure => failure?.stack ?? String(failure)).join('\n');
      results.push({ name, passed: false, error });
      console.error(`FAIL ${name}\n${error}`);
    } else {
      results.push({ name, passed: true });
      console.log(`PASS ${name}`);
    }
    return !failures.length;
  }
  /** A fresh context for the running case, closed when it ends. Safari's engine
   * has to be told here already in what `device` its pages are. */
  async function openContext(browser, { width, height, ...device } = {}) {
    const context = WEBKIT ? await browser.newContext({ viewport: { width, height }, ...device }) : await browser.createBrowserContext();
    contexts.push(context);
    return context;
  }
  /** Saves the results as JSON (when given a file), prints the tally and
   * fails the process if any case failed. */
  async function report(label, file) {
    if (file) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(results, null, 2));
    }
    console.log(`${results.filter(result => result.passed).length}/${results.length} ${label} passed`);
    if (results.some(result => !result.passed)) process.exitCode = 1;
  }
  return { check, openContext, report, results, contexts };
}
