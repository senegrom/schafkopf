/** What is seen of a game with real cards, in every picture of the gallery and wherever a deal comes to. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { render } from 'svelte/server';
import { laid, THERE } from '../gallery/real-table.js';
import { SETS } from '../src/cards/sets.js';
import { heardThere } from '../src/lib/heard.js';
import { canCount, rowsOf, showReal, sortedHand } from '../src/lib/real-screen.js';
import { RULES } from '../src/lib/settings.js';
import { cardName, FROM_HERE, LEAVE, MORE, NAMES_THERE } from '../src/lib/words.de.js';
import { Reviewer } from '../src/lib/review.js';
import { price, Real } from '../src/wasm/schafkopf.js';
import { card, cards } from './fixtures/cards.js';
import { Deal } from './fixtures/engine.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';
import { deals, sitDownAt, tellAll } from './fixtures/real-game.js';
import { browser } from './fixtures/storage.js';

const face = await svelteModule('<script>let { card = null, suit = null, trump = false } = $props();</script><u data-card={card} data-suit={suit} data-trump={trump}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`) });
const RealScreen = await load('RealScreen.svelte'), on = new Proxy({}, { get: () => () => {} });
const shown = name => laid(name, { Real, price, Reviewer }), pictureOf = name => { const { state, held } = shown(name); return showReal(state, held); };
const drawn = name => { const { settings, ...rest } = shown(name); return render(RealScreen, { props: { ...rest, settings: { ...settings, cards: SETS[0].id }, on } }).body; };
const each = (html, pattern) => [...html.matchAll(pattern)].map(([, found]) => found), plain = html => html.split(/<[^>]*>/).join('');
const main = html => html.slice(html.indexOf('<main'), html.indexOf('</main>')), sheet = html => html.slice(html.indexOf('<dialog'));
const HELD = { lifted: null, aside: null, sheet: null, more: 0, tips: [], ki: { state: 'off', part: 0 }, tally: null, guess: null, canLook: false, back: null };

/** What stands on a button, and on its flag. */
const button = one => one && `${one.words}${one.flag ? ` (${one.flag.words})` : ''}${one.faint ? ' -' : ''}`;
/** A picture in words: the bar, what is asked, what the zone holds, the four buttons below, and what the KI says there. */
function told(name) {
  const { bar, stake, line, zone, open, who, foot, says } = pictureOf(name);
  return [[bar, stake].filter(Boolean).join(' '), line, `${zone}${open.length ? ` ${open.length}` : ''}`, ...(who.length ? [who.map(button).join(', ')] : []), foot.map(one => button(one) ?? '').join(' | '), ...(says ? [[says.title, ...says.lines].join(' ')] : [])]
    .map(words => words.replaceAll('\u00a0', ' '));
}

test('one thing is asked at a time, in one line, and the same four buttons stand below it', () => {
  const HAND = 'Dein Blatt: 6 Trümpfe, davon 2 Ober und 2 Unter, in Eichel frei.', KONTRA = `Tipp: Kontra Verdoppelt alles. Euch reichen weiter 60 Augen. Warum: Deine hohen Trümpfe fehlen Links. ${HAND}`;
  assert.deepEqual(Object.fromEntries(Object.keys(THERE).filter(name => !shown(name).held.sheet).map(name => [name, told(name)])), {
    'there-first': ['Am echten Tisch', 'Wer gibt?', 'keys 32', 'Zurück - |  |  | '],
    'there-hand': ['Spiel 1 · Du gibst', 'Deine Karten, noch 3', 'keys 32', 'Zurück |  |  | '],
    'there-plays': ['Spiel 1 · Du gibst', 'Wer spielt?', 'who', 'Links, Drüben, Rechts, Keiner, Ich (2 %)', 'Zurück | Sie |  | Karte ändern', 'Tipp: Weiter Warum: Für ein Spiel fehlen dir Trümpfe. Dein Blatt: 3 Trümpfe.'],
    'there-plays-yes': ['Spiel 1 · Du gibst', 'Wer spielt?', 'who', 'Links, Drüben, Rechts, Keiner, Ich (Tipp 99 %)', 'Zurück |  |  | Karte ändern', `Tipp: Ich spiele Am liebsten mit der Gras-Sau. Warum: Das ist Trumpf genug für ein Rufspiel. ${HAND}`],
    'there-plays-loading': ['Spiel 1 · Du gibst', 'Wer spielt?', 'who', 'Links, Drüben, Rechts, Keiner, Ich', 'Zurück |  |  | Karte ändern', 'Lädt noch: 41 %'],
    'there-plays-off': ['Spiel 1 · Du gibst', 'Wer spielt?', 'who', 'Links, Drüben, Rechts, Keiner, Ich', 'Zurück |  |  | Karte ändern'],
    'there-higher': ['Links spielt', 'Was spielt Links?', 'games 13', 'Zurück | Höheres Spiel (1 %) | Genauer | Karte ändern'],
    'there-who-higher': ['Links spielt', 'Wer spielt höher?', 'who', 'Drüben, Rechts, Ich (1 %)', 'Zurück |  |  | ', `Tipp: Weiter Möglich wäre nur ein Wenz oder ein Solo. ${HAND}`],
    'there-who-sie': ['Spiel 1 · Du gibst', 'Wer hat einen Sie?', 'who', 'Links, Drüben, Rechts', 'Zurück |  |  | '],
    'there-name': ['Du spielst', 'Was spielst du?', 'games 10', 'Zurück |  | Genauer | Karte ändern'],
    'there-name-passed': ['Du spielst', 'Kein Tipp: Die KI sagt hier Weiter', 'games 13', 'Zurück |  |  | Karte ändern'],
    'there-lead': ['Links: Gras-Sau', 'Links: was liegt?', 'keys 23', 'Zurück | Kontra (Tipp 71 %) | Genauer | Karte ändern'],
    'there-lead-no': ['Links: Gras-Sau', 'Links: was liegt?', 'keys 23', 'Zurück | Kontra (0 %) | Genauer | Karte ändern'],
    'there-who-kontra': ['Links: Gras-Sau', 'Wer sagt Kontra?', 'who', 'Drüben, Rechts, Ich (Tipp 71 %)', 'Zurück |  |  | ', KONTRA],
    'there-card': ['Links: Gras-Sau', 'Rechts: was liegt?', 'keys 17', 'Zurück | Schon aus |  | Karte ändern'],
    'there-late-card': ['Links: Gras-Sau', 'Drüben: was liegt?', 'keys 11', 'Zurück | Schon aus |  | Karte ändern'],
    'there-wenz': ['Links: Wenz', 'Links: was liegt?', 'keys 24', 'Zurück | Kontra (0 %) | Genauer | Karte ändern'],
    'there-turn': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus |  | Karte ändern', 'Tipp: Gras-Unter Sticht, Links kann noch drüber, 16 Augen.'],
    'there-turn-asked': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus |  | Karte ändern', 'Tipp …'],
    'there-turn-late': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus | Tipp | Karte ändern', 'Kein Tipp: dauert zu lange'],
    'there-turn-off': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus |  | Karte ändern'],
    'there-turn-counted': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus |  | Karte ändern', 'Tipp: Schellen-Unter Sticht nicht. Kostet am wenigsten Augen. Die KI allein hätte Gras-Unter gespielt. Durchgerechnet bringt Schellen-Unter mehr.'],
    'there-own-lead': ['Drüben: Gras-Sau', 'Du kommst raus', 'tip', 'Zurück | Kontra (Tipp 71 %) | Genauer | Karte ändern',
      'Tipp: Herz-Acht 7 höhere sind noch draußen. Zieht Trumpf. Warum Trumpf: Wer mitspielt, zieht auch, sonst wird euch die Farbe gestochen. Fast genauso gern: Schellen-Unter.'],
    'there-tally': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus | Noch draußen | Karte ändern'],
    'there-tally-tips': ['Links: Gras-Sau', 'Du bist dran', 'tip', 'Zurück | Schon aus | Noch draußen | Karte ändern', 'Tipp: Gras-Unter Sticht, Links kann noch drüber, 16 Augen.'],
    'there-tally-card': ['Links: Gras-Sau', 'Rechts: was liegt?', 'keys 17', 'Zurück | Schon aus | Noch draußen | Karte ändern'],
    'there-refused': ['Links: Gras-Sau', 'Die hast du selbst', 'keys 17', 'Zurück | Schon aus |  | Karte ändern'],
    'there-instead': ['Links: Gras-Sau', 'Was lag statt Herz-Sieben?', 'keys 22', 'Zurück |  |  | '],
    'there-instead-refused': ['Links: Gras-Sau', '3. Stich: Drüben hatte keinen Trumpf', 'keys 22', 'Zurück |  |  | '],
    'there-instead-kontra': ['Links: Gras-Sau', 'Wer sagt Kontra?', 'who', 'Drüben, Rechts, Ich', 'Zurück |  |  | '],
    'there-instead-plays': ['Links: Gras-Sau', 'Wer spielt?', 'who', 'Drüben, Rechts, Ich', 'Zurück |  |  | '],
    'there-instead-own': ['Links: Gras-Sau', 'Was hast du statt Herz-Acht?', 'keys 24', 'Zurück |  |  | '],
    'there-instead-game': ['Links: Gras-Sau', 'Was spielt Links?', 'games 12', 'Zurück |  |  | '],
    'there-swapped': ['Links: Gras-Sau', 'Mit Herz-Sau getauscht', 'tip', 'Zurück | Schon aus |  | Karte ändern'],
    'there-early': ['Links: Gras-Sau ×2', 'Links: was liegt?', 'keys 10', 'Zurück | Schon aus |  | Karte ändern'],
    'there-early-told': ['Links: Gras-Sau ×2', 'Links: was liegt?', 'keys 10', 'Zurück | Schon aus |  | Karte ändern'],
    'there-early-first': ['Links: Gras-Sau', 'Du kommst raus', 'tip', 'Zurück | Schon aus |  | Karte ändern'],
    'there-early-tout': ['Links: Schellen-Solo-Tout', 'Rechts: was liegt?', 'keys 21', 'Zurück | Schon aus |  | Karte ändern'],
    'there-early-twice': ['Links: Gras-Sau ×2', 'Links: was liegt?', 'keys 10', 'Zurück | Schon aus |  | Karte ändern'],
    'longest-early': ['Links: Schellen-Solo ×4', 'Drüben: was liegt?', 'keys 16', 'Zurück | Schon aus |  | Karte ändern'],
    'there-thrown': ['Spiel 2 · Links gibt', 'Zusammengeworfen', 'keys 32', 'Zurück |  |  | '],
    'there-bill': ['Links: Gras-Sau ×2', '', 'null', 'Zurück |  |  | '],
    'there-bill-sie': ['Rechts hat einen Sie', '', 'null', 'Zurück |  |  | '],
    'longest-there': ['Drüben: Schellen-Solo-Tout ×4', 'Du bist dran', 'tip', 'Zurück | Schon aus |  | Karte ändern'],
    'longest-there-own': ['Du: Schellen-Solo ×2', 'Links: was liegt?', 'keys 24', 'Zurück | Re (36 %) | Tout (9 %) | Karte ändern'],
  });
});

test('the two fields stand on your own turn alone, and never beside a tip; the sheet with all that is out is there while something is asked, and not at the bill', () => {
  const fields = name => pictureOf(name).fields;
  assert.deepEqual(['there-tally', 'there-tally-tips', 'there-tally-card', 'there-turn'].map(name => fields(name) !== null), [true, false, false, false]);
  const { state, held } = shown('there-tally');
  assert.ok(held.tally);
  // The tip that is on its way has that room too.
  for (const tip of [{ state: 'asked', missing: null }, { state: 'none', missing: 'late' }]) assert.equal(showReal(state, { ...held, tips: [{ ...shown('there-tally-tips').held.tips[0], at: state.mine[0].state.at, advice: null, ...tip }] }).fields, null);
  assert.deepEqual([canCount(state, held), canCount(state, { tally: null }), canCount({ ...state, isEarly: true }, held)], [true, false, false]);
  // The engine still counts after the last card, and there is nothing out any more.
  const { state: over } = shown('there-bill');
  assert.equal(canCount(over, held), false);
});

test('every one of the 32 cards has a place of its own for the whole deal, trumps first, and there is room for all of them', () => {
  const sorted = list => list.toSorted((a, b) => a - b), deal = Deal.fresh(RULES, 0, 1, 2);
  for (const game of [null, 0, 1, 2, 3, 9, 10, 11, 12]) {
    const trumps = game === null ? [] : deal.sorted(game).trumps, isWenz = game === 3, { high, wide } = rowsOf(trumps), where = `game ${game}`;
    for (const rows of [high, wide]) {
      assert.deepEqual(sorted(rows.flat()), Array.from({ length: 32 }, (_, one) => one), where);
      if (trumps.length) assert.deepEqual(rows.flat().slice(0, trumps.length), trumps, `${where}: the trumps from the highest`);
      // After them every row is one suit, from its Sau down.
      for (const row of rows.slice(isWenz ? 1 : rows === high ? 3 : 2)) assert.ok(new Set(row.map(card => card >> 3)).size === 1 && row[0] % 8 === 7, `${where}: ${row}`);
    }
    assert.deepEqual([high.length, wide.length], isWenz ? [5, 5] : [6, 5], where);
    assert.ok(Math.max(...high.map(row => row.length)) <= (isWenz ? 7 : 6) && Math.max(...wide.map(row => row.length)) <= 7, where);
  }
  // Before the game is named they stand as in a Rufspiel, and in a Wenz an Ober stands between König and Neun.
  assert.deepEqual([rowsOf([]), rowsOf(cards('EU GU HU SU')).high[1]], [rowsOf(deal.sorted(1).trumps), cards('EA E10 EK EO E9 E8 E7')]);
  deal.free();
  // The hand that is still coming lies as it will.
  assert.deepEqual([sortedHand(cards('S9 H8 GU EO')), sortedHand([])], [{ hand: cards('EO GU H8 S9'), gap: 3, trumps: [] }, { hand: [], gap: 0, trumps: [] }]);
});

test('what can be told is light, all else is dark and can be asked about, and for the Tab key the 32 of them are one stop', () => {
  for (const name of ['there-lead', 'there-card', 'there-wenz', 'there-hand', 'there-instead-own']) {
    const { state } = shown(name), { open, chosen } = pictureOf(name), html = main(drawn(name)), keys = each(html.slice(html.indexOf('class="keys'), html.indexOf('class="mine')), /<button([^>]*)>/g), trumps = state.view?.trumps ?? [];
    assert.deepEqual(keys.map(key => /aria-label="([^"]*)"/.exec(key)[1]), rowsOf(trumps).high.flat().map(card => cardName(card, trumps.includes(card))), name);
    assert.deepEqual(keys.map(key => key.includes('aria-disabled="true"')), rowsOf(trumps).high.flat().map(card => !open.includes(card)), name);
    assert.equal(keys.filter(key => key.includes('tabindex="0"')).length, 1, name);
    // Which are in your hand is said as they are chosen, and never else.
    assert.deepEqual(keys.map(key => /aria-pressed="(\w+)"/.exec(key)?.[1]), rowsOf(trumps).high.flat().map(card => (chosen ? String(chosen.includes(card)) : undefined)), name);
  }
});

test('at his place stands what somebody is, and the card that he has laid into this trick, or into the last one until somebody leads to the next', () => {
  const seats = name => pictureOf(name).seats.map(({ name, tag, won, card: one, led, takes, isOld, next }) => [name, tag, won, one && [one.card, led, takes, isOld], next]);
  assert.deepEqual(seats('there-card'), [['Links', 'spielt', 0, null, false], ['Drüben', 'spielt mit', 1, [card('HK'), true, true, false], false], ['Rechts', '', 0, null, true], ['Du', '', 1, null, false]]);
  assert.deepEqual(seats('there-lead'), [['Links', 'spielt', 0, null, true], ['Drüben', '', 0, null, false], ['Rechts', '', 0, null, false], ['Du', '', 0, null, false]]);
  // The first trick is yours, and you are to lead to the next one.
  assert.deepEqual(seats('there-swapped'), [['Links', 'spielt', 0, [card('GO'), true, false, true], false], ['Drüben', '', 0, [card('HA'), false, false, true], false], ['Rechts', '', 0, [card('H7'), false, false, true], false], ['Du', '', 1, [card('EO'), false, true, true], true]]);
  assert.deepEqual([seats('there-first').map(seat => seat[4]), seats('there-hand').map(seat => seat[1])], [[true, true, true, true], ['', '', '', 'gibst']], 'and whoever deals is asked of all four');
  // A place can be tapped on as long as it says who deals, and then for the card that lies there.
  const pressed = name => each(main(drawn(name)).split('class="line')[0], /<button class="seat[^"]*"([^>]*)>/g).map(one => [/aria-label="([^"]*)"/.exec(one)[1], /aria-pressed="(\w+)"/.exec(one)?.[1]]);
  assert.deepEqual(pressed('there-hand'), NAMES_THERE.map((_, at) => [...NAMES_THERE.slice(1), NAMES_THERE[0]][at]).map(name => [name === 'Du' ? 'Du gibst' : `${name} gibt`, String(name === 'Du')]));
  assert.deepEqual([pressed('there-card'), pressed('there-lead')], [[['Drüben: Herz-König, Trumpf, ändern', undefined]], []]);
  // Who deals can be put right until somebody has said something, but not where it is asked who has said some word.
  assert.deepEqual([pressed('there-plays'), pressed('there-who-sie'), pressed('there-higher')], [pressed('there-hand'), [], []]);
});

test('on your turn the card of the KI lies there large, with why, and the shares are on your cards', () => {
  const html = main(drawn('there-turn')), { says, flags } = pictureOf('there-turn');
  assert.equal(says.card, card('GU'));
  assert.match(html, /<div class="spot[^"]*">(?:<!--[^>]*>)*<button aria-label="Tipp: Gras-Unter"/);
  assert.deepEqual(Object.values(flags).map(({ words, kind }) => [words, kind]).toSorted(), [['35 %', 'share'], ['57 %', 'tip'], ['7 %', 'share']]);
  assert.equal(each(html, /(aria-label="Gras-Unter, Trumpf, Tipp, 57 Prozent")/g).length, 1);
  // Its place is there before it comes, and without tips there is nothing to wait for.
  assert.deepEqual(['there-turn-asked', 'there-turn-off'].map(name => main(drawn(name)).includes('class="spot')), [true, false]);
});

test('what stands behind a tip is one press away wherever it is not told at length', () => {
  const more = name => pictureOf(name).foot[2]?.id ?? null;
  assert.deepEqual(['there-name', 'there-lead', 'there-own-lead', 'there-turn', 'there-plays', 'there-card', 'there-turn-late'].map(more), ['more-0', 'more-0', 'more-1', null, null, null, 'tip-0']);
  const html = sheet(drawn('there-more'));
  assert.ok(plain(html).includes('Tipp: Kontra') && plain(html).includes('Deine hohen Trümpfe fehlen Links.'));
  assert.ok(main(drawn('there-lead')).includes(`>${MORE}<`));
});

test('everything that was told and can have been wrong is on one sheet, the last trick first', () => {
  const html = sheet(drawn('there-change')), labels = each(html, /<button aria-label="([^"]*, ändern)"/g), { view, tricks } = shown('there-change').state;
  assert.deepEqual(labels.slice(0, view.hand.length), view.hand.map(card => `Dein Blatt: ${cardName(card, view.trumps.includes(card))}, ändern`));
  assert.deepEqual(labels.slice(view.hand.length), tricks.toReversed().flatMap(({ cards }) => [1, 2, 3, 0].flatMap(place => (cards[place] ? [`${NAMES_THERE[place]}: ${cardName(cards[place].card, view.trumps.includes(cards[place].card))}, ändern`] : []))));
  const words = name => plain(sheet(drawn(name)));
  assert.ok(words('there-change').includes('Es spielt: Links') && words('there-change').includes('Spiel: Gras-Sau') && words('there-change').includes('Kontra: Keiner') && !words('there-change').includes('Re:'), 'nobody is asked for Re without a Kontra');
});

test('at the end there is the bill with the names of this table, one press writes it down and goes on, and one goes on without', () => {
  const buttons = name => each(sheet(drawn(name)), /<button class="button[^"]*"[^>]*>(.*?)<\/button>/gs).map(html => plain(html).trim().replace(/\s+/g, ' ')), html = plain(sheet(drawn('there-bill')));
  assert.deepEqual(buttons('there-bill'), ['Zurück', 'Karte ändern', 'Rückblick', 'Nächstes Spiel ohne Aufschreiben', 'Aufschreiben und nächstes Spiel']);
  assert.ok(html.includes('Du und Rechts') && html.includes('Links und Drüben') && !/Resi|Sepp|Toni/.test(html));
  assert.ok(!buttons('there-bill-sie').includes('Rückblick') && buttons('there-bill-sie').length === 4, 'in a Sie there was nothing to decide');
});

test('the menu leads to the last deal that is over, and says why it does not as long as there is none', () => {
  const button = name => each(sheet(drawn(name)), /(<button class="button[^"]*"[^>]*>.*?<\/button>)/gs).find(html => plain(html).includes('Rückblick'));
  assert.match(button('there-menu'), /aria-disabled="true"/);
  assert.match(plain(button('there-menu')), /noch kein Spiel zu Ende/);
  assert.ok(!/aria-disabled/.test(button('there-menu-early')) && !/noch kein/.test(plain(button('there-menu-early'))));
});

const NAMES_HERE = /Resi|Sepp|Toni/;
test('a deal of this table is looked back at on the same sheet, with the names of this one, and says of one that ended early only what is known', () => {
  const names = Object.keys(THERE).filter(name => shown(name).held.sheet === 'review'), text = name => plain(sheet(drawn(name))).replace(/\s+/g, ' ').replaceAll('\u00a0', ' ');
  assert.equal(names.length, 8);
  for (const name of names) {
    const html = drawn(name), { review } = shown(name).held.back, backs = /(\d) Karten? verdeckt/g;
    assert.ok(!NAMES_HERE.test(sheet(html)), name);
    assert.ok(!html.includes(FROM_HERE), `${name}: of one with real cards nothing is played again`);
    assert.deepEqual(each(html, backs).map(Number), review.steps[review.on].closed.filter(Boolean), name);
    assert.equal(review.isOpen, ['there-review', 'there-review-kontra'].includes(name), name);
    // What the line for that means stands among the marks.
    if (!review.isOpen && !name.endsWith('guide')) assert.ok(!/offenen Karten/.test(text(name)), name);
  }
  assert.match(text('there-review'), /Mit offenen Karten wären es/);
  assert.match(text('there-review'), /Links spielt mit der Gras-Sau ×2.*Spiel 1 · gewonnen mit 71 · 6\s+Punkte verschenkt/);
  assert.match(text('there-review-early'), /Spiel 1 · gewonnen mit 72 · 6\s+Punkte verschenkt.*Ihr \d+, sie \d+ Augen Dein Stich: 17/);
  assert.match(text('there-review-cut'), /Spiel 1 · gewonnen · /, 'nobody has counted, and the last trick did not come to its end');
  assert.ok(!/Stich für|Dein Stich/.test(text('there-review-cut')));
  assert.match(text('there-review-thrown'), /Zusammengeworfen/);
  assert.match(text('there-review-guide'), /Kartenrücken Diese Karte wurde nicht mehr gespielt\./);
  // On the lowest phone the line under the head has no room, and then the deal and its end stand over the sentences.
  const ended = name => /<p class="ended (?=[^"]*there)[^>]*>([^<]*)</.exec(drawn(name))?.[1];
  assert.deepEqual(['there-review-early', 'there-review-cut', 'there-review-thrown'].map(ended), ['Spiel 1 · gewonnen mit 72', 'Spiel 1 · gewonnen', 'Spiel 1']);
});

test('one press leads back to the other table, from every state', () => {
  for (const name of Object.keys(THERE)) assert.equal(each(main(drawn(name)), new RegExp(`(aria-label="${LEAVE}")`, 'g')).length, 1, name);
});

test('what has come to lie there is heard, card by card, and then what is asked', async () => {
  const deal = deals(1, 200)[0], page = sitDownAt(browser().window()), heard = [];
  let before = { state: page.state, picture: showReal(page.state, HELD) };
  const listen = () => { const now = { state: page.state, picture: showReal(page.state, HELD) }; heard.push(heardThere(before, now)); before = now; };
  await tellAll(page, deal, listen);
  listen();
  const cardsHeard = heard.join(' ').match(/(Links|Drüben|Rechts|Du): \p{L}+-\p{L}+/gu), { tricks } = page.state;
  assert.deepEqual(cardsHeard.filter(words => !/-Sau$/.test(words) || cardsHeard.indexOf(words) > 0), tricks.flatMap(({ cards, led }) => [0, 1, 2, 3].map(step => (led + step) % 4).map(place => `${NAMES_THERE[place]}: ${cardName(cards[place].card)}`)), heard.join('\n'));
  assert.ok(heard.slice(1, -1).every(words => /(\?|raus|dran)$/.test(words)), heard.join('\n'));
  // The same question asked again is heard again, and what is put right is not told from the first card on.
  const state = shown('there-card').state, picture = showReal(state, HELD);
  assert.deepEqual([heardThere({ state, picture }, { state, picture }), heardThere({ state: shown('there-lead').state, picture: { line: picture.line } }, { state, picture })].map(words => words === '' ? '' : 'something'), ['', 'something']);
  page.table.dispose();
});
