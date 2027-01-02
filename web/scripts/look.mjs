/** What is wrong with the picture on the screen, as sentences. Runs in the page. With `large` text only the buttons, their flags and the width of a sheet are asked about.
 * What is scrolled out of sight is not looked at: a list may scroll everywhere, and a whole sheet in a low window, as on a phone on its side, or in large text; and
 * what is said in the review where the window is not much higher than the smallest phone, or a little higher and there is as much to be said as there can be: then also when one's own card would have been the better one. */
export function look(large) {
  const wrong = new Set(), all = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, mayScroll = large || innerHeight < 501;
  const over = document.querySelector('.notice') ?? [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main');
  const mayWords = large || innerHeight < 600 || innerHeight < 700 && Boolean(over.querySelector('.says :is(.more, .room)'));
  const called = element => `"${(element.getAttribute('aria-label') || element.textContent.trim() || element.getAttribute('class') || element.tagName).slice(0, 40)}"`;
  const within = (inner, outer, beside, above = beside) => inner.left >= outer.left - beside && inner.right <= outer.right + beside && inner.top >= outer.top - above && inner.bottom <= outer.bottom + above;
  const shown = element => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !element.closest('.visually-hidden, .hurry');
  const isOut = (element, box) => [[element.closest('.list'), true], [element.closest('.content'), mayScroll], [element.closest('.aside'), mayWords]].some(([frame, scrolls]) => frame && scrolls && !within(box, frame.getBoundingClientRect(), .5));
  /** What lies over one of these points of a box, or that nothing does. A point too near its side may be the neighbour's. */
  const coverOf = (element, box, points) => {
    const across = x => box.left + Math.max(Math.min(2, box.width / 2), Math.min(x * box.width, box.width - 2));
    const [hit] = points.map(([x, y]) => document.elementFromPoint(across(x), box.top + y * box.height)).filter(hit => !hit || !element.contains(hit) && !hit.contains(element));
    return hit === undefined ? null : `covered by ${hit && called(hit)}`;
  };
  // What lets a press through is seen all the same, so for this look everything takes one.
  const solid = document.head.appendChild(document.createElement('style'));
  solid.textContent = '* { pointer-events: auto !important } .hurry, .visually-hidden { pointer-events: none !important }';

  const page = document.scrollingElement;
  if (page.scrollWidth > innerWidth || page.scrollHeight > innerHeight) wrong.add(`the page is ${page.scrollWidth} x ${page.scrollHeight} and scrolls`);
  for (const element of over.querySelectorAll('*')) {
    const { overflowX, overflowY } = getComputedStyle(element);
    if (element instanceof SVGElement || !shown(element)) continue;
    if (element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(overflowY) && !element.matches('.list') && !(element.matches('.content') && mayScroll) && !(element.matches('.aside') && mayWords)) wrong.add(`${element.className} scrolls, ${element.scrollHeight} in ${element.clientHeight}`);
    // Down it may scroll, but at its side nothing may be lost, unless the page is enlarged as well.
    const mayBeCut = large && !(element.matches('.content, .aside') && innerWidth >= 320);
    if (element.scrollWidth > element.clientWidth + 1 && element.textContent.trim() && overflowX !== 'visible' && !mayBeCut) wrong.add(`${called(element)} is cut, ${element.scrollWidth} in ${element.clientWidth}`);
  }

  for (const button of over.querySelectorAll('button, a[href], label, input[inputmode], [role="slider"]')) {
    if (!shown(button)) continue;
    // The strip of the review takes a touch as the hand does. Where that is lower, on the lowest phone on its side, there is no room for more.
    const box = button.getBoundingClientRect(), card = button.closest('.hand, .yours'), least = button.matches('.strip') && innerHeight <= 300 ? 39.9 : 43.9;
    if (button.closest('.content') && !within(box, button.closest('.content').getBoundingClientRect(), 1) || isOut(button, box)) continue;
    if (!within(box, all, .5)) wrong.add(`the button ${called(button)} leaves the window`);
    const cover = coverOf(button, box, [[.5, .5], [.12, .15], [.88, .15], [.12, .85], [.88, .85]]);
    if (cover) wrong.add(`the button ${called(button)} is ${cover}`);
    if (!card && Math.min(box.width, box.height) < least) wrong.add(`the button ${called(button)} is only ${box.width.toFixed(1)} x ${box.height.toFixed(1)}`);
  }

  // Your cards are whole at every step of the review, before anybody has scrolled. Only in large text, where the sentences stand below them, the sheet is longer.
  if (!large || innerWidth > innerHeight && innerHeight <= 600) for (const card of over.querySelectorAll('.yours .own')) {
    if (!within(card.getBoundingClientRect(), card.closest('.content').getBoundingClientRect(), .5)) wrong.add(`${called(card.parentElement)} of your hand is not whole`);
  }

  // A flag is for one card or button: it touches no other, and is whole.
  const lieOn = (box, its) => box.left < its.right - .5 && box.right > its.left + .5 && box.top < its.bottom - .5 && box.bottom > its.top + .5;
  for (const flag of over.querySelectorAll('button > .flag')) {
    const box = flag.getBoundingClientRect(), panel = flag.closest('.naming')?.getBoundingClientRect();
    if (!shown(flag)) continue;
    if (panel && !within(box, panel, 0)) wrong.add(`the flag of ${called(flag.parentElement)} is cut at the edge of the panel`);
    for (const button of over.querySelectorAll('button')) if (button !== flag.parentElement && shown(button) && !isOut(button, button.getBoundingClientRect()) && lieOn(box, button.getBoundingClientRect())) wrong.add(`the flag of ${called(flag.parentElement)} lies on ${called(button)}`);
  }

  // A box may not grow over its neighbour.
  const boxes = [...over.querySelectorAll('.seat, .bubble, .naming, .you, p.line, .ask, .large p, .large .shown, .past > :not(.steps, .others), .column, .other, .aside > *')].filter(element => shown(element) && element.getClientRects().length)
    .map(element => [element, element.getBoundingClientRect()]).filter(([element, box]) => !isOut(element, box));
  for (const [element, box] of boxes) {
    if (!within(box, all, .5)) wrong.add(`${called(element)} leaves the window`);
    for (const [other, its] of boxes) if (element !== other && lieOn(box, its)) wrong.add(`${called(element)} lies on ${called(other)}`);
  }

  const walker = document.createTreeWalker(over, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const parent = text.parentElement, held = parent.closest('.flag, .yours b, button, a, .seat, .bubble, .you, .line, .what, li > .part, li > .less, .other > p, .aside li, header, .sheet') ?? parent;
    const holder = getComputedStyle(held).display === 'contents' ? held.parentElement : held;
    if (!text.textContent.trim() || !shown(parent) || large && !parent.closest('button, a, label')) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const box of range.getClientRects()) {
      if (isOut(parent, box)) continue;
      const words = `"${text.textContent.trim().slice(0, 40)}"`;
      if (!within(box, all, .5)) wrong.add(`${words} leaves the window`);
      if (!within(box, holder.getBoundingClientRect(), .5, 3)) wrong.add(`${words} is wider or higher than what holds it`);
      const cover = coverOf(parent, box, [[.03, .5], [.5, .5], [.97, .5]]);
      if (cover) wrong.add(`${words} is ${cover}`);
    }
  }

  if (!large) for (const card of over.querySelectorAll('.card')) {
    if (!shown(card)) continue;
    const box = card.getBoundingClientRect(), ring = card.dataset.ring ? 3 : 0, whole = { left: box.left - ring, right: box.right + ring, top: box.top - ring, bottom: box.bottom + ring };
    if (isOut(card, whole)) continue;
    if (!within(whole, all, .5)) wrong.add(`a card leaves the window at ${box.left.toFixed()} ${box.top.toFixed()}`);
    // The mark on the card that led is its own.
    const cover = coverOf(card.closest('.lying, button, td') ?? card, box, [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]]);
    if (cover) wrong.add(`a card at ${box.left.toFixed()} ${box.top.toFixed()} is ${cover}`);
  }
  solid.remove();
  return [...wrong];
}

/** Where a photograph of the screen does not show that a list or a sheet goes on beyond its edge, or shows it where it does not, as sentences: a shadow lies
 * there, darker than the sheet. Runs in the page. */
export async function lookAtEdges(shot) {
  const image = new Image(), over = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main'), wrong = [], SHEET = [22, 54, 39];
  image.src = shot;
  await image.decode();
  const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d', { willReadFrequently: true }), scale = image.width / innerWidth;
  context.drawImage(image, 0, 0);
  const luma = ([r, g, b]) => .299 * r + .587 * g + .114 * b, light = (x, y) => luma(context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data);
  for (const part of over.querySelectorAll('.content, .list, .aside')) {
    const { left, top, bottom, height } = part.getBoundingClientRect(), { overflowY, paddingLeft } = getComputedStyle(part), { scrollTop } = part, below = part.scrollHeight - part.clientHeight - scrollTop;
    // In the review it is cards that are cut below, side by side, which shows by itself that they go on.
    if (!/auto|scroll/.test(overflowY) || height < 60 || part.matches('.whole .content')) continue;
    // Beside the words, where nothing reaches over the edge; but not in the round corners of a sheet, behind which it is dark.
    const beside = left + parseFloat(paddingLeft) - Math.min(4, parseFloat(paddingLeft) / 2);
    for (const [where, more, y] of [['below', below, bottom - 2], ['above', scrollTop, top + 2]]) {
      const isDark = light(beside, y) < luma(SHEET) - 8;
      // A shadow that has only begun to come out from under its cover is no matter.
      if (more > 14 && !isDark || more < 1 && isDark) wrong.push(`"${part.textContent.trim().slice(0, 30)}" ${isDark ? 'seems to go on' : 'goes on'} ${where}, ${isDark ? 'and does not' : 'and nothing shows it'}`);
    }
  }
  return wrong;
}

/** What a photograph of the screen does not show of the cards that are drawn from pictures, as sentences: each has to be there as it was drawn, point for
 * point. A browser may leave one out, or a part of it, and one that is stretched by a single point is blurred. Runs in the page. */
export async function lookAtPictures(shot) {
  const image = new Image(), over = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('main'), wrong = new Set(), VEIL = [27, 66, 48], VEILED = .62;
  image.src = shot;
  await image.decode();
  const surface = (width, height) => Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true });
  // One that is kept as a JPEG is a little off everywhere.
  const photograph = surface(image.width, image.height), scale = image.width / innerWidth, LIMIT = shot.startsWith('data:image/jpeg') ? 12 : 3;
  photograph.drawImage(image, 0, 0);
  for (const canvas of over.querySelectorAll('.card canvas')) {
    const { left, top, right, bottom } = canvas.getBoundingClientRect(), frames = ['.list', '.content', '.aside'].flatMap(frame => canvas.closest(frame)?.getBoundingClientRect() ?? []);
    if (right - left < 4 || [...frames, { left: 0, top: 0, right: innerWidth, bottom: innerHeight }].some(frame => left < frame.left || right > frame.right || top < frame.top || bottom > frame.bottom)) continue;
    const { width, height } = canvas, copy = surface(width, height), veil = canvas.closest('.veiled') ? VEILED : 0, called = canvas.closest('[aria-label]')?.getAttribute('aria-label') ?? `the card at ${left.toFixed()} ${top.toFixed()}`;
    copy.drawImage(canvas, 0, 0);
    const drawn = copy.getImageData(0, 0, width, height).data, luma = (data, at) => .299 * data[at] + .587 * data[at + 1] + .114 * data[at + 2], veiled = luma(VEIL, 0) * veil;
    // The mark of the card that led lies on it. The corners outside the edge are clear.
    const mark = canvas.closest('.lying, td')?.querySelector('b')?.getBoundingClientRect(), points = [];
    for (let y = 0; y < height; y += 2) for (let x = y % 4 / 2; x < width; x += 2) {
      const [across, down] = [left + (x + .5) / scale, top + (y + .5) / scale], at = 4 * (y * width + x);
      if (drawn[at + 3] === 255 && !(mark && across > mark.left - 2 && across < mark.right + 2 && down > mark.top - 2 && down < mark.bottom + 2)) points.push(at);
    }
    const middle = points.map(at => luma(drawn, at)).toSorted((a, b) => a - b)[points.length >> 1];
    if (points.filter(at => Math.abs(luma(drawn, at) - middle) > 24).length < .1 * points.length || !points.length) { wrong.add(`${called} is empty`); continue; }
    // Where the browser has put it, to the point.
    let off = Infinity;
    for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) {
      const { data } = photograph.getImageData(Math.round(left * scale) + dx, Math.round(top * scale) + dy, width, height);
      off = Math.min(off, points.reduce((sum, at) => sum + Math.abs(luma(data, at) - luma(drawn, at) * (1 - veil) - veiled), 0) / points.length);
    }
    if (off > LIMIT) wrong.add(`${called} is not on the screen as it was drawn, ${off.toFixed(1)} off`);
  }
  return [...wrong];
}

/** What is wrong with the rows of cards on a page of the gallery, as sentences, by a photograph of it: every card has something light on it, a trump a gold
 * border all around and every other card a dark edge, which are told from each other without colour too, a ring has its colour, and a veil darkens. Runs in
 * the page. */
export async function lookAtCards(shot) {
  const image = new Image(), wrong = [], INK = [29, 26, 22], GOLD = [224, 165, 38], VEIL = [27, 66, 48];
  image.src = shot;
  await image.decode();
  const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d', { willReadFrequently: true }), scale = image.width / innerWidth;
  context.drawImage(image, 0, 0);
  const at = (x, y) => [...context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data].slice(0, 3), isNear = (colour, other, by) => colour.every((v, i) => Math.abs(v - other[i]) < by);
  const light = rgb => rgb.map(v => v / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const across = Array.from({ length: 20 }, (_, step) => .12 + step * .04);
  const rows = [...document.querySelectorAll('.row')].map((row, number) => {
    let sum = 0;
    row.querySelectorAll('[data-trump]').forEach((slot, card) => {
      const { left, top, width, height } = slot.firstElementChild.getBoundingClientRect(), { ring } = slot.firstElementChild.dataset, called = `card ${card} of row ${number}`;
      const lights = high => across.map(x => light(at(left + x * width, top + high / 180 * height)));
      if ([20, 60, 100, 140].every(high => lights(high).every(v => v < .06))) wrong.push(`${called} is empty`);
      // On each side in three places, and there within the first two points; a card on a broken point is put on a whole one. The edge of the drawn cards is
      // 3 parts of 100 wide, which on the smallest is 1.7 points of the photograph: where it lies between two of them, either has 15 parts of 100 of
      // what is beside it, and is up to 34 lighter. The felt is 62 away from the ink, and the paper much more.
      const sides = [.2, .5, .8].flatMap(part => [[0, part, 1, 0], [1, part, -1, 0], [part, 0, 0, 1], [part, 1, 0, -1]]), isVeiled = number === 3;
      const goesAround = (colour, depths) => {
        const seen = isVeiled ? colour.map((v, i) => .38 * v + .62 * VEIL[i]) : colour;
        return sides.every(([x, y, dx, dy]) => depths.some(within => isNear(at(left + x * width + dx * within, top + y * height + dy * within), seen, isVeiled ? 20 : 45)));
      };
      const isGold = goesAround(GOLD, [.75, 1.25]);
      if (isGold !== (slot.dataset.trump === 'true')) wrong.push(`${called} ${isGold ? 'looks like a trump' : 'has no gold border'}`);
      if (!isGold && !isVeiled && !goesAround(INK, [-.25, .25, .75])) wrong.push(`${called} has no edge`);
      if (isGold && !isVeiled) {
        // Not below it, where its shadow on the felt is nearly as dark.
        if (sides.some(([x, y, dx, dy]) => dy >= 0 && isNear(at(left + x * width + dx * .25, top + y * height + dy * .25), INK, 30))) wrong.push(`${called} has a dark line outside its border`);
        if ([[0, 0], [1, 0], [0, 1], [1, 1]].some(([x, y]) => isNear(at(left + x * width + (x ? -.4 : .4), top + y * height + (y ? -.4 : .4)), GOLD, 45))) wrong.push(`${called} has square corners`);
      }
      for (let high = 9; high < 180; high += 18) sum += lights(high).reduce((a, b) => a + b);
      const colour = { takes: [247, 242, 228], lifted: [109, 179, 255] }[ring];
      if (colour && !isNear(at(left - 1.5, top + height / 2), colour, 40)) wrong.push(`${called} has no ring`);
    });
    return sum;
  });
  if (rows[3] > .5 * rows[1]) wrong.push('the veil is hardly seen');
  return wrong;
}
