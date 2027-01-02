import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { digitOf, followsPress, heldPress, isForTheTable, onePress, press, pressedByKeyboard, repeatedClick, stillLifted } from '../src/lib/press.js';

// Six cards side by side, each 50 wide: what a finger, a mouse and the keys do to them. The first of them ends at 50, the second at 100. The third is
// the Eichel-Sieben, whose number is 0.
const CARDS = [20, 11, 0, 22, 17, 26];
const [FIRST, SECOND, THIRD, , , LAST] = CARDS;
const x = card => CARDS.indexOf(card) * 50 + 25;

/** A hand and what is done to it. `did` holds what came of it, in order. */
function handOf({ open = CARDS, twice = true, mouse = false, lifted = null, turn = 1 } = {}) {
  const hand = { cards: CARDS, open, twice, turn }, did = [];
  let now = { lifted, down: null, x: 0, y: 0, turn: 0 };
  const send = event => {
    const { now: next, ...came } = press(now, { x: 0, y: 0, mouse, ...event }, hand);
    now = next;
    if (Object.keys(came).length) did.push(came);
  };
  const finger = type => (at, y = 100) => send({ type, card: CARDS[Math.floor(at / 50)], x: at, y });
  const [down, move, up, cancel] = ['down', 'move', 'up', 'cancel'].map(finger);
  return { hand, did, down, move, up, cancel, key: (key, card) => send({ type: 'key', key, card }), tap: card => { down(x(card)); up(x(card)); },
    get lifted() { return now.lifted; }, get isTouched() { return now.down !== null; } };
}

test('a touch lifts a card and a second one plays it', () => {
  const of = handOf();
  of.down(x(SECOND));
  assert.deepEqual([of.lifted, of.isTouched, of.did], [SECOND, true, []], 'at once, not only when the finger goes');
  of.up(x(SECOND));
  assert.deepEqual([of.lifted, of.isTouched, of.did], [SECOND, false, []]);
  of.tap(FIRST);
  assert.deepEqual([of.lifted, of.did], [FIRST, []], 'another card is lifted in its place');
  of.tap(FIRST);
  assert.deepEqual([of.lifted, of.did], [null, [{ play: FIRST }]]);
});

test('a finger that trembles still taps, also at the edge between two cards', () => {
  const of = handOf({ lifted: FIRST });
  of.down(48);
  of.move(51, 97);
  of.move(55, 109);
  of.up(55, 109);
  assert.deepEqual(of.did, [{ play: FIRST }]);
});

test('sliding sideways moves the lift, there and back, and plays nothing', () => {
  const of = handOf();
  of.down(x(FIRST));
  for (const [at, card] of [[49, FIRST], [60, SECOND], [75, SECOND], [110, THIRD], [90, SECOND], [40, FIRST]]) {
    of.move(at);
    assert.equal(of.lifted, card, `at ${at}`);
  }
  of.up(40);
  assert.deepEqual([of.lifted, of.did], [FIRST, []]);
  of.tap(FIRST);
  assert.deepEqual(of.did, [{ play: FIRST }], 'one tap more');
  const lifted = handOf({ lifted: FIRST });
  lifted.down(x(FIRST));
  lifted.move(x(SECOND));
  lifted.move(x(FIRST));
  lifted.up(x(FIRST));
  assert.deepEqual(lifted.did, [], 'nor one that slid away from the lifted card and came back');
});

test('a finger that slides sideways and rises by up to 30 degrees lifts one card after another, and plays none', () => {
  for (const degrees of [10, 20, 30, -20]) for (const side of [1, -1]) for (const step of [8, 25, 60]) {
    const of = handOf(), from = side > 0 ? FIRST : LAST, to = side > 0 ? LAST : FIRST, all = Math.abs(x(to) - x(from));
    of.down(x(from), 300);
    for (let gone = step; gone < all; gone += step) of.move(x(from) + side * gone, 300 - gone * Math.tan(degrees * Math.PI / 180));
    of.move(x(to), 300 - all * Math.tan(degrees * Math.PI / 180));
    of.up(x(to), 300 - all * Math.tan(degrees * Math.PI / 180));
    assert.deepEqual([of.did, of.lifted], [[], to], `${degrees} degrees, ${side > 0 ? 'to the right' : 'to the left'}, in steps of ${step}`);
  }
  // Steeper than that it is a stroke, though it leans over the next card.
  const steep = handOf();
  steep.down(x(FIRST), 300);
  for (let up = 10; up <= 80; up += 10) steep.move(x(FIRST) + up * .8, 300 - up);
  steep.up(x(FIRST) + 64, 220);
  assert.deepEqual(steep.did, [{ play: FIRST }]);
});

test('a card pushed up by 40 and let go is played in one stroke, and one let go lower is not', () => {
  for (const [height, played] of [[39, []], [40, [{ play: THIRD }]], [140, [{ play: THIRD }]]]) {
    const of = handOf();
    of.down(x(THIRD), 100);
    for (let up = 0; up <= height; up += 13) of.move(x(THIRD), 100 - up);
    of.up(x(THIRD), 100 - height);
    assert.deepEqual([of.did, of.lifted], [played, played.length ? null : THIRD], `${height} high`);
  }
  // A lifted card that is pushed up a little and let go was not tapped, and neither is one from which the finger goes down and away.
  for (const y of [100 - 30, 100 + 30]) {
    const of = handOf({ lifted: THIRD });
    of.down(x(THIRD), 100);
    of.up(x(THIRD), y);
    assert.deepEqual([of.did, of.lifted], [[], THIRD], `let go at ${y}`);
  }
});

test('a finger on its way up keeps its card though it drifts over the next one, and after a slide a stroke plays the card it came to', () => {
  const of = handOf();
  of.down(x(FIRST), 100);
  of.move(30, 80);
  of.move(70, 60);
  of.up(70, 55);
  assert.deepEqual(of.did, [{ play: FIRST }]);
  const slid = handOf();
  slid.down(x(FIRST), 100);
  slid.move(x(THIRD), 95);
  slid.move(x(THIRD), 60);
  slid.up(x(THIRD), 50);
  assert.deepEqual(slid.did, [{ play: THIRD }]);
});

test('a touch from before your turn, or before the hand changed, lifts and never plays', () => {
  for (const stroke of [0, 60]) {
    const of = handOf({ open: [], lifted: FIRST });
    of.down(x(FIRST), 100);
    Object.assign(of.hand, { open: CARDS, turn: 2 });
    of.up(x(FIRST), 100 - stroke);
    assert.deepEqual([of.did, of.lifted], [[], FIRST], stroke ? 'pushed up' : 'tapped');
    of.tap(FIRST);
    assert.deepEqual(of.did, [{ play: FIRST }], 'one tap plays what was lifted before');
  }
  const early = handOf({ open: [] });
  early.tap(SECOND);
  early.tap(SECOND);
  assert.deepEqual([early.did, early.lifted], [[], SECOND], 'while others are to play nothing goes');
});

test('a card that may not go says so and is not lifted, and the lifted one stays', () => {
  const of = handOf({ open: [FIRST, SECOND], lifted: FIRST });
  of.tap(LAST);
  assert.deepEqual([of.did, of.lifted], [[{ closed: LAST }], FIRST]);
  of.down(x(LAST), 100);
  of.up(x(LAST), 40);
  assert.deepEqual(of.did, [{ closed: LAST }, { closed: LAST }], 'also pushed up, and it takes no other with it');
  of.down(x(LAST));
  of.move(x(SECOND));
  of.up(x(SECOND));
  assert.deepEqual([of.did.length, of.lifted], [2, SECOND], 'from there the finger may slide to one that may');
  of.down(x(SECOND));
  of.move(x(THIRD));
  assert.equal(of.lifted, SECOND);
  of.up(x(THIRD));
  assert.deepEqual([of.did.at(-1), of.lifted], [{ closed: THIRD }, SECOND]);
  // While nobody asks for a card none is closed.
  const early = handOf({ open: [] });
  early.tap(LAST);
  assert.deepEqual([early.did, early.lifted], [[], LAST]);
});

test('a mouse plays with one click on one card, and a finger too if it is set so', () => {
  for (const how of [{ mouse: true }, { twice: false }]) {
    const of = handOf(how);
    of.down(x(SECOND));
    assert.deepEqual([of.lifted, of.did], [SECOND, []], 'not before it is let go');
    of.up(x(SECOND));
    assert.deepEqual([of.lifted, of.did], [null, [{ play: SECOND }]]);
    of.down(x(SECOND));
    of.move(x(THIRD));
    of.up(x(THIRD));
    assert.deepEqual([of.lifted, of.did.length], [THIRD, 1], 'whoever slides is still looking');
    const early = handOf({ ...how, open: [] });
    early.tap(FIRST);
    assert.deepEqual([early.did, early.lifted], [[], FIRST], 'before your turn it lifts');
  }
});

test('where you are to be warned of a card it is lifted first and played second, by a mouse too, and however it is set', () => {
  const finger = { type: 'down', card: 9, x: 0, y: 0, mouse: false }, hand = { cards: [8, 9, 10], open: [8, 9, 10], twice: true, turn: 1, warns: true }, nothing = { lifted: null, down: null, x: 0, y: 0, turn: 0 };
  const click = (now, { mouse, hand: its = hand }) => { const { now: down } = press(now, { ...finger, mouse }, its); return press(down, { ...finger, type: 'up', mouse }, its); };
  for (const mouse of [true, false]) for (const twice of [true, false]) {
    const how = { mouse, hand: { ...hand, twice } }, first = click(nothing, how), second = click(first.now, how);
    assert.deepEqual([first.play, first.now.lifted, second.play], [undefined, 9, 9], `${mouse} ${twice}`);
    assert.equal(click(nothing, { mouse, hand: { ...hand, twice, warns: false } }).play, mouse || !twice ? 9 : undefined, 'and else as it is set');
  }
  const enter = { type: 'key', key: 'Enter', card: 9, x: 0, y: 0, mouse: false }, once = press(nothing, enter, { ...hand, twice: false });
  assert.deepEqual([once.play, once.now.lifted, press(once.now, enter, { ...hand, twice: false }).play], [undefined, 9, 9]);
});

test('the numbers and the arrows lift a card, the same number or Enter plays it', () => {
  const of = handOf({ open: [FIRST, SECOND, LAST] });
  of.key('2');
  assert.deepEqual([of.lifted, of.did], [SECOND, []]);
  of.key('2');
  assert.deepEqual([of.lifted, of.did], [null, [{ play: SECOND }]]);
  of.key('4');
  assert.deepEqual([of.lifted, of.did.pop()], [null, { closed: 22 }]);
  // The arrows go only to cards that may be played, and stay at either end.
  for (const [key, card] of [['ArrowRight', FIRST], ['ArrowRight', SECOND], ['ArrowRight', LAST], ['ArrowRight', LAST], ['ArrowLeft', SECOND], ['ArrowLeft', FIRST], ['ArrowLeft', FIRST]]) {
    of.key(key);
    assert.equal(of.lifted, card, key);
  }
  of.key('Enter');
  assert.deepEqual([of.lifted, of.did], [null, [{ play: SECOND }, { play: FIRST }]]);
  of.key('ArrowLeft');
  assert.equal(of.lifted, LAST, 'from none to the last');
  for (const key of ['7', '8', '9', '0', 'a', '', 'Escape', ' ']) of.key(key);
  assert.deepEqual([of.lifted, of.did.length], [LAST, 2], 'no card has these');
  const none = handOf();
  none.key('Enter');
  assert.deepEqual([none.lifted, none.did], [null, []]);
  none.key('3');
  none.key('Enter');
  assert.deepEqual(none.did, [{ play: THIRD }]);
  const early = handOf({ open: [] });
  early.key('3');
  early.key('3');
  early.key('Enter');
  assert.deepEqual([early.lifted, early.did], [THIRD, []]);
});

test('Enter on the card that has focus, and a screen reader, press it as a finger does', () => {
  const of = handOf();
  of.key('Enter', SECOND);
  assert.deepEqual([of.lifted, of.did], [SECOND, []]);
  of.key('Enter', SECOND);
  assert.deepEqual([of.lifted, of.did], [null, [{ play: SECOND }]]);
  const once = handOf({ twice: false });
  once.key('Enter', SECOND);
  assert.deepEqual(once.did, [{ play: SECOND }]);
  const closed = handOf({ open: [FIRST, THIRD], twice: false });
  closed.key('Enter', SECOND);
  assert.deepEqual([closed.lifted, closed.did], [null, [{ closed: SECOND }]]);
});

test('a touch the browser takes over, and one beside the cards, do nothing', () => {
  const of = handOf({ lifted: FIRST });
  of.down(x(FIRST));
  of.cancel(x(FIRST));
  of.up(x(FIRST), 0);
  assert.deepEqual([of.did, of.lifted, of.isTouched], [[], FIRST, false]);
  of.down(400);
  assert.equal(of.isTouched, false);
  of.move(x(SECOND));
  of.up(x(SECOND));
  assert.deepEqual([of.did, of.lifted], [[], FIRST], 'a finger that came from beside them is no touch of theirs');
  // One that slides off them and lets go has thought better of it, and may come back before that.
  for (const y of [100, 20]) {
    of.down(x(FIRST), 100);
    of.move(400, 100);
    of.up(400, y);
    assert.deepEqual([of.did, of.lifted], [[], FIRST]);
  }
  of.down(x(FIRST));
  of.move(400);
  of.move(x(SECOND));
  assert.equal(of.lifted, SECOND);
  of.up(x(SECOND));
  assert.deepEqual(of.did, []);
});

test('at the start of a turn the only card that may go is lifted, and else the one lifted before stays if it may', () => {
  const lifted = (before, open, cards = CARDS) => stillLifted(before, { cards, open });
  assert.equal(lifted(null, [SECOND]), SECOND);
  assert.equal(lifted(FIRST, [SECOND]), SECOND);
  assert.equal(lifted(FIRST, [FIRST, SECOND]), FIRST);
  assert.equal(lifted(THIRD, [FIRST, SECOND]), null);
  assert.equal(lifted(THIRD, []), THIRD, 'while others play');
  assert.equal(lifted(THIRD, [], [FIRST, SECOND]), null, 'a card that is gone');
  assert.equal(lifted(null, []), null);
  assert.equal(lifted(FIRST, [SECOND, THIRD]), null);
});

test('whatever is done to the hand, only a card that may go is played, by a finger that came to it in this turn', () => {
  // Chance in the test's own hands, so that a failure can be repeated.
  let seed = 1;
  const below = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * n);
  };
  const seen = { plays: 0, strokes: 0, closed: 0, keys: 0 };
  for (let round = 0; round < 20_000; round += 1) {
    const twice = below(3) > 0, mouse = below(4) === 0, hand = { cards: CARDS, open: [], twice, turn: 0 };
    let now = { lifted: null, down: null, x: 0, y: 0, turn: 0 }, touch = null;
    for (let step = 0; step < 12; step += 1) {
      if (below(5) === 0) {
        hand.turn += 1;
        hand.open = below(3) ? CARDS.filter(() => below(2)) : [];
        now = { ...now, lifted: stillLifted(now.lifted, hand) };
      }
      const type = below(8) === 0 ? 'key' : touch ? ['move', 'move', 'up', 'up', 'cancel'][below(5)] : 'down';
      const at = below(320) - 10, y = 100 - (below(3) ? below(20) : below(90)), card = CARDS[Math.floor(at / 50)], before = now;
      const event = { type, card: type === 'key' ? (below(2) ? CARDS[below(6)] : undefined) : card, x: at, y, mouse, key: type === 'key' ? ['1', '4', 'Enter', 'ArrowLeft', 'ArrowRight'][below(5)] : undefined };
      const { now: next, play, closed } = press(now, event, hand);
      now = next;
      if (type === 'down') touch = { turn: hand.turn, lifted: before.lifted, y, slid: false };
      else if (type === 'move' && next.down !== before.down) touch.slid = true;
      assert.ok(now.lifted === null || CARDS.includes(now.lifted));
      if (closed !== undefined) {
        seen.closed += 1;
        assert.ok(hand.open.length && !hand.open.includes(closed) && ['up', 'key'].includes(type));
      }
      if (play !== undefined) {
        seen.plays += 1;
        assert.ok(hand.open.includes(play), 'a card that may go');
        assert.deepEqual([now.lifted, now.down], [null, type === 'key' ? before.down : null]);
        if (type === 'key') {
          seen.keys += 1;
          assert.ok(play === before.lifted || (play === event.card && !twice));
        } else {
          assert.equal(type, 'up');
          assert.deepEqual([play, touch.turn], [before.down, hand.turn], 'the card the finger is on, touched in this turn');
          const stroke = before.y - y >= 40;
          seen.strokes += stroke;
          assert.ok(stroke || (!touch.slid && (mouse || !twice || touch.lifted === play)), 'pushed up, or touched for the second time');
        }
      }
      if (['up', 'cancel'].includes(type)) touch = null;
    }
  }
  assert.ok(seen.plays > 2_000 && seen.strokes > 200 && seen.closed > 2_000 && seen.keys > 200, JSON.stringify(seen));
});

test('only the second and later presses of a multiple click are let go, never a single press or a key\'s', () => {
  for (const [detail, again] of [[0, false], [1, false], [2, true], [3, true]]) assert.equal(repeatedClick({ detail }), again, `detail ${detail}`);
  for (const event of [undefined, null, {}]) assert.equal(repeatedClick(event), false);
  assert.equal(pressedByKeyboard({ detail: 0 }) && !repeatedClick({ detail: 0 }), true);
  const pressed = [], one = onePress(event => pressed.push(event.detail));
  for (const detail of [1, 2, 0, 3, 1]) one({ detail });
  assert.deepEqual(pressed, [1, 0, 1]);
});

test('two quick taps that a phone counts as one each are told by their time and place', async () => {
  const tap = (timeStamp, clientX = 100, clientY = 500, detail = 1) => ({ timeStamp, clientX, clientY, detail });
  for (const [second, follows] of [[tap(1180), true], [tap(1350, 110, 510), true], [tap(1351), false], [tap(1180, 125), false], [tap(1180, 100, 500, 0), false]]) {
    assert.equal(followsPress(tap(1000), second), follows, JSON.stringify(second));
  }
  assert.equal(followsPress(null, tap(1000)), false);
  // The page's own copy, listening on a window: each tap is known before the button it lands on is told of it.
  const heard = [];
  globalThis.window = { addEventListener: (type, listen, capture) => heard.push([type, listen, capture]) };
  try {
    const source = await readFile(new URL('../src/lib/press.js', import.meta.url), 'utf8');
    const page = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
    const [[type, listen, capture]] = heard;
    assert.deepEqual([heard.length, type, capture], [1, 'click', true]);
    const lands = event => { listen(event); return page.repeatedClick(event); };
    // "Weiter", and at once whatever took its place; a tap that is close upon that one alone, and so a press of its own; Enter between two taps.
    const key = { detail: 0, timeStamp: 1500, clientX: 0, clientY: 0 };
    assert.deepEqual([tap(1000), tap(1180), tap(1400), key, tap(1700), tap(2100)].map(lands), [false, true, false, false, true, false]);
    // New buttons in the foot: the end of a double tap does not press them, however slow it was, and a single press does, however soon it comes.
    const presses = [tap(5000), tap(5380), tap(7000), tap(7390, 160), tap(8000), { ...key, timeStamp: 9000 }, { ...key, timeStamp: 9200 }];
    for (const press of presses) listen(press);
    assert.deepEqual([[0, 4900], [1, 5000], [2, 6700], [3, 7000], [4, 7599], [5, 8990], [6, 9000]].map(([at, since]) => page.cameTooSoon(presses[at], since)), [false, true, false, true, false, false, true]);
    assert.equal(page.cameTooSoon({ timeStamp: 5 }, 0), false, 'a press that nobody heard of');
    // Where something was pressed by itself until just now, a single press comes too soon as well, but only for so long.
    assert.deepEqual([[0, 4900], [0, 4601], [0, 4600], [5, 8990]].map(([at, since]) => page.cameTooSoon(presses[at], since, true)), [true, true, false, true]);
  } finally {
    delete globalThis.window;
  }
});

test('a tap that comes soon after one on the table may still be meant for it, but not one that comes later, or without another before it', () => {
  // Something comes at 5000, where somebody has tapped at that moment to get on, and taps on.
  const at = (timeStamp, tapped = 5000) => isForTheTable({ timeStamp }, 5000, tapped);
  assert.deepEqual([5360, 5500, 5700, 5799, 5800, 6400].map(timeStamp => at(timeStamp)), [true, true, true, true, false, false]);
  assert.deepEqual([at(5300, -Infinity), at(5300, 4400), at(6000, 5700)], [false, false, false], 'nobody has tapped, or long before; and what has stood there for so long is seen');
});

test('Enter held down presses nothing twice, and a held arrow still moves', () => {
  const on = kind => ({ closest: selector => (selector.split(',').some(part => part.trim() === kind) ? {} : null) });
  const held = (target, more = {}) => heldPress({ key: 'Enter', repeat: true, target, ...more });
  for (const kind of ['button', 'summary', 'a[href]', '[role="button"]']) assert.equal(held(on(kind)), true, kind);
  assert.equal(held(on('div')), false);
  assert.equal(held(on('button'), { repeat: false }), false);
  assert.equal(held(on('button'), { key: 'ArrowLeft' }), false);
  for (const target of [null, undefined, {}]) assert.equal(held(target), false);
  assert.equal(heldPress(null), false);
});

test('a digit is read as it is typed, and where the row over the letters types signs by its place', () => {
  assert.deepEqual([{ key: '3' }, { key: '3', shiftKey: true }, { key: '"', code: 'Digit3' }, { key: '"', code: 'Digit3', shiftKey: true }, { key: 'End', code: 'Numpad1' }, { key: 'a', code: 'KeyA' }, {}].map(digitOf),
    ['3', '3', '3', null, null, null, null]);
});
