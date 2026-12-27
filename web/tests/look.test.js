import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from 'svelte/server';
import { pictures } from '../gallery/pictures.js';
import { FILES } from '../network/files.js';
import { SETS } from '../src/cards/sets.js';
import { cardName, OPPONENTS, STRONG } from '../src/lib/words.de.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';

// The faces of the cards are drawings alone, so any other pack may stand in for them.
const face = await svelteModule('<script>let { card = null, trump = false } = $props();</script><u data-card={card} data-trump={trump}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign } from ${JSON.stringify(face)};`) });
const Screen = await load('Screen.svelte');
const on = new Proxy({}, { get: () => () => {} });
const drawn = ({ state, held, picture, hand, settings, network, saved, note }) => render(Screen, { props: { state, held, picture, hand, settings, network, saved, note, on } }).body;
const each = (html, pattern) => [...html.matchAll(pattern)].map(([, found]) => found);
const plain = html => html.split(/<[^>]*>/).join('');

test('every picture of the gallery is drawn, with its sentence, its words and its line', () => {
  for (const [name, shown] of Object.entries(pictures)) {
    const html = drawn(shown), text = plain(html), { bar, line, large, seats, left, right } = shown.picture;
    for (const words of [bar, line, large, ...seats.flatMap(seat => [seat.total, seat.tag, seat.words]), left?.words, right?.words]) if (words) assert.ok(text.includes(words), `${name}: ${words}`);
  }
});

test('your cards are buttons that are read out by name, and one that may not go says so', () => {
  const html = drawn(pictures.turn), hand = html.slice(html.indexOf('class="hand'));
  const cards = each(hand, /<button([^>]*aria-label="[^"]*"[^>]*)>/g).filter(button => /-(Ober|Unter|Zehn|Acht|Neun)/.test(button));
  const { hand: held, trumps } = pictures.turn.hand;
  assert.deepEqual(cards.map(button => /aria-label="([^"]*)"/.exec(button)[1]), held.map(card => cardName(card, trumps.includes(card))));
  assert.deepEqual(cards.map(button => button.includes('aria-disabled="true"')), held.map(card => !pictures.turn.state.choices.includes(card)));
});

test('the place of the card you have played stays empty until the trick is gone', () => {
  const slots = shown => (drawn(shown).match(/class="slot/g) ?? []).length;
  assert.deepEqual([slots(pictures.turn), slots(pictures.full), slots(pictures.last)], [6, 6, 4]);
  // And where you lead the next one until you have, so that no card moves under a mouse that is about to press it.
  const { state } = pictures.full, next = turn => ({ ...pictures.full, state: { ...state, stage: 'play', view: { ...state.view, turn } } });
  assert.deepEqual([slots(next(0)), slots(next(2))], [6, 5]);
});

test('for the Tab key the hand is one stop: the lifted card, or else the first', () => {
  const stops = shown => each(drawn(shown), /<button([^>]*aria-label="[^"]*-[^"]*"[^>]*)>/g).filter(button => button.includes('tabindex="0"')).map(button => /aria-label="([^",]*)/.exec(button)[1]);
  assert.deepEqual([stops(pictures.turn), stops(pictures.only)], [['Herz-Ober'], ['Schellen-Neun']]);
});

test('the bill names the row of the totals, all tricks have the mark of the card that led, and the bar says that it opens', () => {
  const bill = drawn(pictures.bill), tricks = drawn(pictures.tricks);
  assert.equal(each(bill, /(Stand)/g).length, 1 + 4, 'once to be seen, and with each total to be heard');
  assert.deepEqual([each(tricks, /(<b [^>]*>1\.<\/b>)/g).length, tricks.indexOf('Gras-Ober') < tricks.search(/1\.<\/b>/)], [8, true]);
  assert.deepEqual([pictures.turn, pictures.dealt].map(shown => [plain(drawn(shown)).includes('Angesagt'), drawn(shown).includes('aria-haspopup="dialog"')]), [[true, true], [false, false]]);
});

test('red is for what binds you or takes something from you, and every other button is not', () => {
  const red = Object.entries(pictures).filter(([, shown]) => /<button class="[^"]*\bcosts\b/.test(drawn(shown))).map(([name]) => name);
  assert.deepEqual(red, Object.entries(pictures).filter(([, { picture }]) => picture.right && picture.wide).map(([name]) => name));
  for (const name of ['bill', 'bill-sie', 'tricks', 'settings-update']) assert.match(drawn(pictures[name]), /<button class="[^"]*\bmain\b/, name);
});

test('the settings show every set of cards by its name, one of them chosen, and say who drew it', () => {
  for (const { id, by } of SETS) {
    const html = drawn({ ...pictures.settings, settings: { ...pictures.settings.settings, cards: id } }), sets = html.slice(html.indexOf('role="radiogroup"'));
    const choices = each(sets, /(<input[^>]*type="radio"[^>]*>)/g), value = input => /value="([^"]*)"/.exec(input)[1];
    assert.deepEqual(choices.map(value), SETS.map(set => set.id));
    assert.deepEqual(choices.filter(input => / checked/.test(input)).map(value), [id]);
    for (const set of SETS) assert.ok(plain(sets).includes(set.name), set.name);
    assert.deepEqual(each(sets, /<span id="by-[^"]*"(?: class="(?:s(?:velte)?-\w+)?\s*")?>([^<]*)<\/span>/g), [by], 'only that of the chosen one is seen');
  }
});

test('a tap on the table is for the finger alone, and the menu is read with what its dot says', () => {
  assert.match(drawn(pictures.turn), /<button class="hurry[^"]*" tabindex="-1" aria-hidden="true">/);
  const menu = shown => /class="menu[^"]*" aria-label="([^"]*)"/.exec(drawn(shown))[1];
  assert.notEqual(menu(pictures.turn), menu(pictures['longest-say']));
});

test('the settings say who plays against you, how it stands with them while they do not play yet, and else what the strong ones cost', () => {
  const chosen = name => {
    const html = drawn(pictures[name]), group = html.slice(html.indexOf('aria-labelledby="opponent"')), [choice, line] = group.split(/<p class="stands[^>]*>/);
    assert.deepEqual(plain(choice).match(/stark|mittel|einfach/g), ['stark', 'mittel', 'einfach']);
    return [Object.keys(OPPONENTS)[each(choice, /<button[^>]*aria-pressed="(true|false)"/g).indexOf('true')], plain(line.slice(0, line.indexOf('</p>')))];
  };
  const costs = STRONG.costs(FILES.large.bytes), [, room] = /<p class="stands[^>]* data-room="([^"]*)"/.exec(drawn(pictures.settings));
  for (const words of [STRONG.loading(1), STRONG.failed(), costs]) assert.ok(words.length <= room.length, `there is room for "${words}", and nothing moves as it comes`);
  assert.deepEqual(chosen('settings'), ['klein', costs]);
  assert.deepEqual(chosen('settings-simple'), ['einfach', costs]);
  assert.deepEqual(chosen('settings-large'), ['gross', '']);
  assert.deepEqual(chosen('settings-loading'), ['gross', STRONG.loading(0.4)]);
  assert.deepEqual(chosen('settings-failed'), ['klein', STRONG.failed()]);
});
