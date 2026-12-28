import assert from 'node:assert/strict';
import test from 'node:test';
import { render } from 'svelte/server';
import { pictures, REAL } from '../gallery/pictures.js';
import { ASKED, BACK, BEFORE, CANCEL, CLEAR, CLOSE, KINDS, lastWritten, NO, PRICE, REAL_TABLE, realLine, RESTART, RESTART_QUESTION, SEATS, signed, STANDING, stepOf, sumOf, SWITCHES, WRITE, YES } from '../src/lib/words.de.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';

// The sheet for real cards as the gallery shows it, read as a page is read.
const face = await svelteModule('<script>let { card = null } = $props();</script><u data-card={card}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`) });
const Screen = await load('Screen.svelte'), on = new Proxy({}, { get: () => () => {} });
const drawn = ({ state, held, picture, hand, settings, network, ki, saved, note }) => render(Screen, { props: { state, held, picture, hand, settings, network, ki, saved, note, on } }).body;
const dialog = html => html.slice(html.indexOf('<dialog')), sheet = name => dialog(drawn(pictures[name]));
/** The sheet for real cards with this on it. */
const drawnWith = real => dialog(drawn({ ...REAL.price, held: { ...REAL.price.held, real } }));
const plain = html => html.split(/<[^>]*>/).join(''), each = (html, pattern) => [...html.matchAll(pattern)].map(([, found]) => found);
const ATTRIBUTE = name => new RegExp(` ${name}="([^"]*)"`);

/** The buttons in a piece of the page: what each says or is called, whether it is one of several and chosen, whether it is faint, and its look. */
const buttons = html => [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].map(([, tag, inside]) => ({
  words: ATTRIBUTE('aria-label').exec(tag)?.[1] ?? plain(inside).trim(), pressed: ATTRIBUTE('aria-pressed').exec(tag)?.[1], faint: tag.includes('aria-disabled="true"'), look: ['main', 'costs'].filter(look => new RegExp(`class="[^"]*\\b${look}\\b`).test(tag)).join(' '),
}));
const chosen = all => all.filter(({ pressed }) => pressed === 'true').map(({ words }) => words);
/** The groups of the sheet by their names, each up to where the next one begins, and those that are only there to keep their place. */
function groups(name) {
  const html = sheet(name), parts = html.slice(0, html.indexOf('class="result')).split(/(?=<div [^>]*(?:role="group"|class="[^"]*\bnumbers\b))/).slice(1);
  return parts.map(part => {
    const tag = /<div ([^>]*)>/.exec(part)[1], by = ATTRIBUTE('aria-labelledby').exec(tag)?.[1];
    return { name: ATTRIBUTE('aria-label').exec(tag)?.[1] ?? (by ? new RegExp(`id="${by}"[^>]*>([^<]*)<`).exec(part)[1] : ''), isGone: /class="[^"]*\bgone\b/.test(tag), html: part, buttons: buttons(part) };
  });
}
const group = (name, asked) => groups(name).find(group => group.name.startsWith(asked)) ?? assert.fail(`${name} does not ask ${asked}`);
const foot = name => { const html = sheet(name); return html.slice(html.indexOf('class="result')); };
/** What stands under each name: what he gets, and what he has. */
const standing = name => each(foot(name), /<li[^>]*>(.*?)<\/li>/gs).slice(1).map(entry => each(entry, /<(?:span|strong)[^>]*>([^<]*)<\/(?:span|strong)>/g).concat(plain(entry).trim().split(' ').at(-1)));

test('the way to the bill for real cards is in the sheet for help, whether some help is on or not', () => {
  for (const name of ['help', 'help-on', 'help-loading', 'help-given-up']) {
    const html = sheet(name), own = buttons(html).filter(({ words }) => words.startsWith(PRICE));
    assert.deepEqual(own, [{ words: `${PRICE} ${REAL_TABLE}`, pressed: undefined, faint: false, look: '' }], name);
    assert.match(html, new RegExp(`aria-haspopup="dialog"[^>]*>(?:(?!</button>).)*${PRICE}`, 's'));
  }
});

test('the sheet has its name, a button that closes it, and every question as a group with its name', () => {
  for (const [name, { held: { real: { told } } }] of Object.entries(REAL)) {
    assert.match(sheet(name), new RegExp(`^<dialog[^>]* aria-label="${PRICE}"`), name);
    assert.deepEqual(buttons(foot(name)).filter(({ words }) => words === CLOSE), [{ words: CLOSE, pressed: undefined, faint: false, look: '' }], name);
    const names = groups(name).map(({ name }) => name).filter(Boolean);
    assert.deepEqual(names.slice(0, 3), [ASKED.declarer, ASKED.kind, ASKED.partner], name);
    assert.match(names[3], told.tout ? /^Alle Stiche\?$/ : /^Augen de(r|s) Spielers?$/, name);
    assert.match(names[4], /^Laufende( ab [23])?$/, name);
  }
});

test('the four and the games are there to choose from, and what was chosen is seen', () => {
  for (const [name, { held: { real: { told } } }] of Object.entries(REAL)) {
    const [who, what] = [group(name, ASKED.declarer), group(name, ASKED.kind)].map(group => group.buttons);
    assert.deepEqual([who.map(({ words }) => words), what.map(({ words }) => words)], [SEATS, Object.values(KINDS)], name);
    assert.deepEqual([chosen(who), chosen(what)], [told.declarer === null ? [] : [SEATS[told.declarer]], told.kind ? [KINDS[told.kind]] : []], name);
  }
});

test('nobody is offered as his own partner, his place stays empty, and whoever plays alone is not asked at all', () => {
  const partners = name => { const { buttons, isGone, html } = group(name, ASKED.partner); return [buttons.map(({ words }) => words), chosen(buttons), isGone, each(html, /grid-column: ?(\d)/g).join('')]; };
  assert.deepEqual(partners('price'), [SEATS, [], false, '1234']);
  assert.deepEqual(partners('price-ruf'), [['Ich', 'Links', 'Rechts'], ['Rechts'], false, '124']);
  for (const name of ['price-wenz', 'price-schwarz', 'price-tout', 'price-sie']) assert.equal(partners(name)[2], true, name);
});

test('the Augen are a field for digits between two buttons, and a Tout asks for all the tricks in their place', () => {
  const { html, name, buttons: around } = group('price-ruf', 'Augen');
  assert.equal(name, 'Augen der Spieler');
  assert.match(html, /<input[^>]*type="text"[^>]*inputmode="numeric"[^>]*aria-labelledby="told-points"[^>]*value="71"/);
  assert.deepEqual(around.slice(0, 2).map(({ words }) => words), [stepOf('points', false), stepOf('points', true)]);
  assert.equal(group('price-wenz', 'Augen').name, 'Augen des Spielers');
  assert.match(group('price', 'Augen').html, /<input[^>]*value=""/, 'empty until somebody has said it');
  for (const [name, answer] of [['price-tout', []], ['price-tout-lost', [NO]]]) {
    const { buttons: both } = group(name, ASKED.all);
    assert.deepEqual([both.map(({ words }) => words), chosen(both), sheet(name).includes('<input')], [[YES, NO], answer, false], name);
  }
});

test('the Laufende say from how many on they count, and a button is faint where there is no other number', () => {
  const runs = name => { const { name: label, html, buttons } = group(name, 'Laufende'); return [label, /<b(?: [^>]*)?>([^<]*)<\/b>/.exec(html)[1], ...buttons.slice(0, 2).map(({ faint }) => faint)]; };
  assert.deepEqual(runs('price'), ['Laufende', '0', true, true]);
  assert.deepEqual(runs('price-ruf'), ['Laufende ab 3', '3', false, false]);
  assert.deepEqual(runs('price-wenz'), ['Laufende ab 2', '2', false, false]);
  assert.deepEqual(runs('longest-price'), ['Laufende ab 3', '13', false, true]);
  assert.deepEqual(group('price-schwarz', 'Augen').buttons.slice(0, 2).map(({ faint }) => faint), [false, true], 'nor are there more than 120 Augen');
});

test('what else counts is switched on and off, what cannot be is faint, and a Sie asks for nothing more', () => {
  for (const [name, { held: { real: { told, open } } }] of Object.entries(REAL)) {
    const html = sheet(name), last = html.slice(html.lastIndexOf('class="four'), html.indexOf('role="status"')), all = buttons(last);
    assert.deepEqual(all.map(({ words }) => words), Object.values(SWITCHES), name);
    assert.deepEqual(all.map(({ pressed, faint }) => [pressed === 'true', faint]), Object.keys(SWITCHES).map(part => [told[part], !open[part]]), name);
    assert.deepEqual([/^class="[^"]*\bgone\b/.test(last), groups(name).find(({ html }) => html.includes('numbers')).isGone], [told.kind === 'sie', told.kind === 'sie'], name);
  }
});

test('over the buttons stands what it comes to, how that adds up, what each gets and what each has without it', () => {
  for (const [name, { held: { real } }] of Object.entries(REAL)) {
    const { priced: { price }, totals, asks } = real, [says, sum] = each(foot(name), /<p[^>]*>([^<]*)<\/p>/g), isShown = price && !asks;
    assert.deepEqual([says, sum], [realLine(real), isShown ? sumOf(price) : ''], name);
    assert.deepEqual(standing(name).map(([who, gets, , has]) => [who, gets, has]), SEATS.map((who, place) => [who, isShown ? signed(price.paid[place]) : '', signed(totals[place])]), name);
  }
  assert.deepEqual(['price', 'price-ruf', 'price-wenz', 'price-schwarz', 'price-tout-lost', 'price-sie', 'price-lacks', 'price-cannot', 'price-written', 'price-asks', 'price-unsaved', 'longest-price'].map(name => each(foot(name), /<p[^>]*>([^<]*)<\/p>/g)), [
    ['', ''], ['Gewonnen, macht 100', '(20 + 30) × 2'], ['Schneider verloren, macht 80', '50 + 10 + 20'], ['Schwarz gewonnen, macht 70', '50 + 10 + 10'], ['Verloren, macht 360', '(50 + 40) × 4'], ['Gewonnen, macht 520', '(50 + 80) × 4'],
    ['Mit wem?', ''], ['Schwarz nur bei 0 oder 120 Augen', '(20 + 30) × 2'], ['Aufgeschrieben', ''], [RESTART_QUESTION, ''], ['Hier wird nichts gespeichert.', ''], ['Schwarz verloren, macht 800', '(50 + 10 + 10 + 130) × 4'],
  ]);
});

/** The word over the totals of a bill, as it is seen and as it is heard with each of them, and the totals themselves. */
function totalsIn(html) {
  const [heading, ...four] = each(html, /<li([^>]*>.*?)<\/li>/gs);
  const seen = [...heading.matchAll(/<span([^>]*)>([^<]*)<\/span>/g)].filter(([, tag]) => !/\bgone\b/.test(tag)).map(([, , word]) => word);
  return { seen, heard: [...new Set(four.flatMap(entry => each(entry, /visually-hidden[^>]*>([^<]*)</g)))], totals: four.map(entry => plain(`<li${entry}`).trim().split(' ').at(-1)) };
}
test('in both bills "Stand" is what everybody has with all that stands above it, and with real cards it is "Bisher" until the game is written down', () => {
  const own = Object.entries(pictures).filter(([, { state, held }]) => held.sheet === 'bill' && state.bill);
  assert.ok(own.length > 3);
  for (const [name, { state: { bill, totals } }] of own) assert.deepEqual(totalsIn(sheet(name)), { seen: [STANDING], heard: [STANDING], totals: totals.map((total, place) => signed(total + bill.paid[place])) }, name);
  for (const [name, { held: { real: { priced: { price }, totals, asks } } }] of Object.entries(REAL)) {
    const word = price && !asks ? BEFORE : STANDING;
    assert.deepEqual(totalsIn(foot(name)), { seen: [word], heard: [word], totals: totals.map(signed) }, name);
  }
  // Written down the game is in them.
  const [{ priced: { price }, totals: before }, { totals: after }] = ['price-ruf', 'price-written'].map(name => REAL[name].held.real);
  assert.deepEqual(after, before.map((total, place) => total + price.paid[place]));
});

test('a game can be written down once it is whole, "Zurück" says what it takes away, and all of it goes only after a question', () => {
  for (const [name, { held: { real: { begun, priced, last, totals, asks } } }] of Object.entries(REAL)) {
    const [, back, write] = buttons(foot(name)), [anew] = buttons(sheet(name));
    assert.deepEqual([anew.words, anew.faint], [RESTART, asks || !begun && !last && totals.every(total => total === 0)], name);
    if (asks) {
      assert.deepEqual([back, write].map(({ words, faint, look }) => [words, faint, look]), [[CANCEL, false, ''], [RESTART, false, 'costs']], name);
      continue;
    }
    assert.deepEqual([back.words, back.faint], [[BACK, begun ? CLEAR : lastWritten(last)].filter(Boolean).join(' '), !begun && !last], name);
    assert.deepEqual([write.words, write.faint, write.look], [WRITE, !priced.price, 'main'], name);
  }
  assert.deepEqual(['price', 'price-first', 'price-ruf', 'price-no-more', 'longest-last'].map(name => { const [anew] = buttons(sheet(name)), [, back] = buttons(foot(name)); return [back.words, back.faint, anew.faint]; }),
    [['Zurück Drüben +150', false, false], ['Zurück', true, true], ['Zurück Eingabe leeren', false, false], ['Zurück', true, false], ['Zurück Drüben −4.320', false, false]]);
  // In the first game of an evening there is something to be dropped as well.
  const first = drawnWith({ ...REAL['price-ruf'].held.real, totals: [0, 0, 0, 0], last: null }), [anew] = buttons(first), [, back] = buttons(first.slice(first.indexOf('class="result')));
  assert.deepEqual([[anew.words, anew.faint], [back.words, back.faint]], [[RESTART, false], ['Zurück Eingabe leeren', false]]);
});
