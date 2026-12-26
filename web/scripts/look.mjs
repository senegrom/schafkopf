/** What is wrong with the picture on the screen, as sentences. Runs in the page. With `large` text only the buttons and the width of a sheet are asked about. */
export function look(large) {
  const wrong = new Set(), all = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, mayScroll = large || innerHeight < 501;
  const over = document.querySelector('.notice') ?? document.querySelector('dialog[open]') ?? document.querySelector('main');
  const called = element => `"${(element.getAttribute('aria-label') || element.textContent.trim() || element.className || element.tagName).slice(0, 40)}"`;
  const within = (inner, outer, beside, above = beside) => inner.left >= outer.left - beside && inner.right <= outer.right + beside && inner.top >= outer.top - above && inner.bottom <= outer.bottom + above;
  const shown = element => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !element.closest('.visually-hidden, .hurry');
  const free = (element, box, points) => points.every(([x, y]) => {
    const hit = document.elementFromPoint(box.left + x * box.width, box.top + y * box.height);
    return hit && (element.contains(hit) || hit.contains(element));
  });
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
    if (element.scrollWidth > element.clientWidth + 1 && overflowX !== 'visible' && !mayBeCut) wrong.add(`${called(element)} is cut, ${element.scrollWidth} in ${element.clientWidth}`);
  }

  for (const button of over.querySelectorAll('button, a[href], label')) {
    if (!shown(button)) continue;
    const box = button.getBoundingClientRect(), card = button.closest('.hand');
    if (button.closest('.content') && !within(box, button.closest('.content').getBoundingClientRect(), 1)) continue;
    if (!within(box, all, .5)) wrong.add(`the button ${called(button)} leaves the window`);
    if (!free(button, box, [[.5, .5], [.12, .15], [.88, .15], [.12, .85], [.88, .85]])) wrong.add(`the button ${called(button)} is covered`);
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
      if (!free(parent, box, [[.03, .5], [.5, .5], [.97, .5]])) wrong.add(`${words} is covered`);
    }
  }

  if (!large) for (const card of over.querySelectorAll('.card')) {
    if (!shown(card)) continue;
    const box = card.getBoundingClientRect(), ring = card.dataset.ring ? 3 : 0;
    if (!within({ left: box.left - ring, right: box.right + ring, top: box.top - ring, bottom: box.bottom + ring }, all, .5)) wrong.add(`a card leaves the window at ${box.left.toFixed()} ${box.top.toFixed()}`);
    if (!free(card.closest('.lying, button') ?? card, box, [[.5, .5], [.1, .1], [.9, .1], [.1, .9], [.9, .9]])) wrong.add(`a card is covered at ${box.left.toFixed()} ${box.top.toFixed()}`);
  }
  solid.remove();
  return [...wrong];
}
