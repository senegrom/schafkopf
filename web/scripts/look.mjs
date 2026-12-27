/** What is wrong with the picture on the screen, as sentences. Runs in the page. With `large` text only the buttons and the width of a sheet are asked about. */
export function look(large) {
  const wrong = new Set(), all = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, mayScroll = large || innerHeight < 501;
  const over = document.querySelector('.notice') ?? document.querySelector('dialog[open]') ?? document.querySelector('main');
  const called = element => `"${(element.getAttribute('aria-label') || element.textContent.trim() || element.className || element.tagName).slice(0, 40)}"`;
  const within = (inner, outer, beside, above = beside) => inner.left >= outer.left - beside && inner.right <= outer.right + beside && inner.top >= outer.top - above && inner.bottom <= outer.bottom + above;
  const shown = element => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !element.closest('.visually-hidden, .hurry');
  /** What lies over one of these points of a box, or that nothing does. */
  const coverOf = (element, box, points) => {
    const [hit] = points.map(([x, y]) => document.elementFromPoint(box.left + x * box.width, box.top + y * box.height)).filter(hit => !hit || !element.contains(hit) && !hit.contains(element));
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
    // Only a sheet in a low window may scroll, as on a phone on its side, and one in large text.
    if (element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(overflowY) && !(element.matches('.content') && mayScroll)) wrong.add(`${element.className} scrolls, ${element.scrollHeight} in ${element.clientHeight}`);
    // Down it may scroll, but at its side nothing may be lost, unless the page is enlarged as well.
    const mayBeCut = large && !(element.matches('.content') && innerWidth >= 320);
    if (element.scrollWidth > element.clientWidth + 1 && element.textContent.trim() && overflowX !== 'visible' && !mayBeCut) wrong.add(`${called(element)} is cut, ${element.scrollWidth} in ${element.clientWidth}`);
  }

  for (const button of over.querySelectorAll('button, a[href], label')) {
    if (!shown(button)) continue;
    const box = button.getBoundingClientRect(), card = button.closest('.hand');
    if (button.closest('.content') && !within(box, button.closest('.content').getBoundingClientRect(), 1)) continue;
    if (!within(box, all, .5)) wrong.add(`the button ${called(button)} leaves the window`);
    const cover = coverOf(button, box, [[.5, .5], [.12, .15], [.88, .15], [.12, .85], [.88, .85]]);
    if (cover) wrong.add(`the button ${called(button)} is ${cover}`);
    if (!card && Math.min(box.width, box.height) < 43.9) wrong.add(`the button ${called(button)} is only ${box.width.toFixed(1)} x ${box.height.toFixed(1)}`);
  }

  // A box may not grow over its neighbour.
  const boxes = [...over.querySelectorAll('.seat, .bubble, .naming, .you, .line')].filter(element => shown(element) && element.getClientRects().length).map(element => [element, element.getBoundingClientRect()]);
  for (const [element, box] of boxes) {
    if (!within(box, all, .5)) wrong.add(`${called(element)} leaves the window`);
    for (const [other, its] of boxes) if (element !== other && box.left < its.right - .5 && box.right > its.left + .5 && box.top < its.bottom - .5 && box.bottom > its.top + .5) wrong.add(`${called(element)} lies on ${called(other)}`);
  }

  const walker = document.createTreeWalker(over, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const parent = text.parentElement, held = parent.closest('button, a, .seat, .bubble, .you, .line, header, .sheet') ?? parent;
    const holder = getComputedStyle(held).display === 'contents' ? held.parentElement : held;
    if (!text.textContent.trim() || !shown(parent) || large && !parent.closest('button, a, label')) continue;
    const range = document.createRange(), content = parent.closest('.content')?.getBoundingClientRect();
    range.selectNodeContents(text);
    for (const box of range.getClientRects()) {
      if (content && mayScroll && !within(box, content, 1)) continue;
      const words = `"${text.textContent.trim().slice(0, 40)}"`;
      if (!within(box, all, .5)) wrong.add(`${words} leaves the window`);
      if (!within(box, holder.getBoundingClientRect(), .5, 3)) wrong.add(`${words} is wider or higher than what holds it`);
      const cover = coverOf(parent, box, [[.03, .5], [.5, .5], [.97, .5]]);
      if (cover) wrong.add(`${words} is ${cover}`);
    }
  }

  if (!large) for (const card of over.querySelectorAll('.card')) {
    if (!shown(card)) continue;
    const box = card.getBoundingClientRect(), ring = card.dataset.ring ? 3 : 0, content = card.closest('.content');
    if (content && mayScroll && !within(box, content.getBoundingClientRect(), 1)) continue;
    if (!within({ left: box.left - ring, right: box.right + ring, top: box.top - ring, bottom: box.bottom + ring }, all, .5)) wrong.add(`a card leaves the window at ${box.left.toFixed()} ${box.top.toFixed()}`);
    // The mark on the card that led is its own.
    const cover = coverOf(card.closest('.lying, button, td') ?? card, box, [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]]);
    if (cover) wrong.add(`a card at ${box.left.toFixed()} ${box.top.toFixed()} is ${cover}`);
  }
  solid.remove();
  return [...wrong];
}

/** Which pictures on the cards are missing in a photograph of the screen, as sentences: a browser may leave one out until it has loaded it. The place of
 * a picture has many colours, and an empty one has a single one. Runs in the page. */
export async function lookAtPictures(shot) {
  const image = new Image(), over = document.querySelector('dialog[open]') ?? document.querySelector('main'), missing = new Set();
  image.src = shot;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), context = canvas.getContext('2d', { willReadFrequently: true }), scale = image.width / innerWidth;
  context.drawImage(image, 0, 0);
  for (const picture of over.querySelectorAll('.card canvas')) {
    const { left, top, right, bottom } = picture.getBoundingClientRect(), seen = picture.closest('.content')?.getBoundingClientRect() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    if (right - left < 4 || left < seen.left || right > seen.right || top < seen.top || bottom > seen.bottom) continue;
    const [x, y] = [left, top].map(edge => Math.ceil(edge * scale) + 1), { data } = context.getImageData(x, y, Math.floor(right * scale) - x - 1, Math.floor(bottom * scale) - y - 1), points = [];
    for (let at = 0; at < data.length; at += 4 * 7) points.push([data[at], data[at + 1], data[at + 2]]);
    const middle = [0, 1, 2].map(part => points.map(point => point[part]).toSorted((a, b) => a - b)[points.length >> 1]);
    if (points.filter(point => point.some((value, part) => Math.abs(value - middle[part]) > 24)).length < .1 * points.length) missing.add(`${picture.closest('[aria-label]')?.getAttribute('aria-label')} has no picture`);
  }
  return [...missing];
}

/** What is wrong with a row of cards of the gallery, as sentences, by a picture of it: a trump has a dark line over a lighter bar right across its foot,
 * which is seen without colour too, and no other card has one; and a ring has its colour. `light` is how light the row is as a whole. Runs in the page. */
export async function lookAtCards(row, shot) {
  const image = new Image(), all = row.getBoundingClientRect(), wrong = [];
  image.src = `data:image/png;base64,${shot}`;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), context = canvas.getContext('2d', { willReadFrequently: true }), scale = image.width / all.width;
  context.drawImage(image, 0, 0);
  const at = (x, y) => [...context.getImageData(Math.round((x - all.left) * scale), Math.round((y - all.top) * scale), 1, 1).data].slice(0, 3);
  const light = rgb => rgb.map(v => v / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const across = Array.from({ length: 20 }, (_, step) => .12 + step * .04);
  let sum = 0;
  row.querySelectorAll('[data-trump]').forEach((slot, number) => {
    const card = slot.firstElementChild, { left, top, width, height } = card.getBoundingClientRect(), { ring } = card.dataset;
    const lights = high => across.map(x => light(at(left + x * width, top + high / 180 * height)));
    const line = [162, 163, 164].map(lights).reduce((a, b) => a.map((v, i) => Math.min(v, b[i]))), bar = lights(172);
    const isBarred = line.every(v => v < .06) && bar.every(v => v > .08);
    if (isBarred !== (slot.dataset.trump === 'true')) wrong.push(`without its colours card ${number} ${isBarred ? 'looks like a trump' : 'is no trump to be seen'}`);
    for (let high = 9; high < 180; high += 18) sum += lights(high).reduce((a, b) => a + b);
    const colour = { takes: [240, 200, 105], lifted: [109, 179, 255] }[ring];
    if (colour && at(left - 1.5, top + height / 2).some((v, i) => Math.abs(v - colour[i]) > 40)) wrong.push(`card ${number} has no ring`);
  });
  return { wrong, light: sum };
}
