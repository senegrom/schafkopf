import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from 'svelte/server';
import { COUNTED, counts } from '../gallery/counts.js';
import { pictures } from '../gallery/pictures.js';
import { SIDE, sideOf, SIDES } from '../gallery/side.js';
import { FILES } from '../network/files.js';
import { SETS } from '../src/cards/sets.js';
import { guessesOf, outOf } from '../src/lib/counting.js';
import { earlierOf } from '../src/lib/earlier.js';
import { pastOf } from '../src/lib/past.js';
import { pointsOf } from '../src/lib/side-screen.js';
import { moreOf } from '../src/lib/screen.js';
import { ALL_TRICKS, amount, cardName, cardNames, cardsOf, costMark, COUNTS, GUESS, GUESS_NOTHING, guessed, GUIDE, HAS, HELP_IS, KI, LAY, LESS, LESS_LOST, lessSpoken, lessThanTip, loadKi, MARKS, needs, NEXT_DEAL, noGuess, OUT, OPPONENTS, part, partMeans, percent, percentSpoken, REVIEW, REVIEW_MARKS, STEPS, STRONG, SURE, TIP, TIPS_WHEN, TWICE_TO_WARN, TRUMPS, YOUR_CARDS } from '../src/lib/words.de.js';
import { Deal } from './fixtures/engine.js';
import { componentLoader, moduleUrl, svelteModule } from './fixtures/load-component.js';

// The faces of the cards are drawings alone, so any other pack may stand in for them.
const face = await svelteModule('<script>let { card = null, trump = false } = $props();</script><u data-card={card} data-trump={trump}></u>');
const load = componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`) });
const Screen = await load('Screen.svelte'), SideScreen = await load('SideScreen.svelte');
const on = new Proxy({}, { get: () => () => {} });
const drawn = ({ state, held, picture, hand, settings, network, ki, costs, canGuess, part, saved, note }) => render(Screen, { props: { state, held, picture, hand, settings, network, ki, costs, canGuess, part, saved, note, on } }).body;
const each = (html, pattern) => [...html.matchAll(pattern)].map(([, found]) => found);
const plain = html => html.split(/<[^>]*>/).join('');

test('every picture of the gallery is drawn, with its sentence, its words and its line', () => {
  for (const [name, shown] of Object.entries(pictures)) {
    const html = drawn(shown), text = plain(html), { bar, line, large, seats, left, right } = shown.picture;
    for (const words of [bar, line, large, ...seats.flatMap(seat => [seat.total, seat.tag, seat.words]), left?.words, right?.words]) if (words) assert.ok(text.includes(words), `${name}: ${words}`);
  }
});

test('at the side table a cross stands in place of the menu, a deal once more is called an exercise, and what one presses while the KI plays is always there', () => {
  const buttons = html => each(html, /<button([^>]*>(?:(?!<\/button>).)*)/gs).map(button => [plain(`<${button}`).trim().replace(/\s+/g, ' '), button.includes('aria-disabled="true"')]);
  for (const [name, { side, settings, network, ki }] of Object.entries(SIDE)) {
    const html = render(SideScreen, { props: { side, settings, network, ki, on, ondone() {} } }).body, { then, watch } = side, head = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.deepEqual([head.includes('Einstellungen'), head.includes(`aria-label="${then ? 'Übung' : 'Zuschauen'} beenden"`), plain(head).endsWith('Übung')], [false, true, then !== null], name);
    const [, controls = ''] = html.split('class="controls'), three = controls ? buttons(controls).slice(0, 3) : null;
    if (!watch) { assert.equal(three, null, name); continue; }
    const { isAuto, isReady, ki: its } = watch, isLost = its.state === 'failed' || side.held.tip?.missing === 'late', { last } = side.held, hasMore = side.held.tip?.state === 'there' && !last, isPassed = name === 'watch-passed', isOther = name === 'watch-lifted-other';
    assert.deepEqual(three, [[isAuto ? 'Halt' : 'Von selbst', !isReady || !isAuto && (last || isPassed)], ['Genauer', !hasMore], [isLost ? 'Nochmal versuchen' : 'Nächster Zug', !isLost && (!isReady || last || isPassed || isOther)]], name);
  }
  const billOf = name => { const { side, settings } = SIDE[name], html = render(SideScreen, { props: { side, settings, on, ondone() {} } }).body, sheet = html.slice(html.indexOf('<dialog')); return [plain(sheet), buttons(sheet).map(([words]) => words).filter(words => !/^(Rufspiel|Kontra|Schneider|3 Laufende)/.test(words))]; };
  const [exercise, ways] = billOf('again-bill'), [watched, on_] = billOf('watch-bill');
  assert.match(exercise, /^\s*Übung: gewonnen\s*\+40\s*Damals −40 mit 52 Augen/);
  assert.deepEqual([ways, exercise.includes('Stand'), watched.includes('Stand'), on_], [['Alle Stiche', 'Nochmal', 'Fertig'], false, true, ['Alle Stiche', 'Fertig', 'Nächstes Spiel']]);
});

test('whoever counts at the side table sees there what he would see at his own: the fields, all that is out, and the KI that guesses where it is here', () => {
  const at = (name, more = {}) => render(SideScreen, { props: { ...sideOf(name, { Deal }), ...more, on, ondone() {} } }).body, own = name => drawn(counts(name, { Deal }));
  const fields = html => each(html, /aria-label="([^"]*)"[^>]*class="tally|class="tally[^>]*aria-label="([^"]*)"/g).length, sheet = html => plain(html.slice(html.indexOf('<dialog')));
  for (const [there, here] of [['again-tally', 'tally'], ['watch-tally', 'tally-tips'], ['watch-tally-full', 'tally-full']]) {
    assert.ok(fields(own(here)) > 0, here);
    assert.equal(fields(at(there)), fields(own(here)), there);
  }
  assert.equal(sheet(at('watch-out')), sheet(own('out')));
  assert.ok(sheet(at('watch-out')).includes(GUESS));
  assert.ok(!sheet(at('watch-out', { canGuess: false })).includes(GUESS));
  assert.equal(sheet(at('watch-out', { guess: counts('out-guess', { Deal }).held.guess })), sheet(own('out-guess')));
});

test('the bill of an exercise has the Augen of then as the review has them that leads there', () => {
  const reviews = Object.values(pictures).filter(({ held }) => held.review).map(({ held: { review } }) => [pointsOf(review), Number(/mit (\d+)/.exec(pastOf(review, null, { state: 'off', part: 0 }).count)?.[1] ?? NaN)]);
  assert.ok(reviews.length > 5);
  for (const [points, told] of reviews) assert.equal(points ?? NaN, told);
  const { state } = pictures['bill-tout'], over = state.view;
  assert.deepEqual([pointsOf({ over, bill: state.bill }), pointsOf({ over: { ...over, game: { ...over.game, tout: false } }, bill: state.bill }), pointsOf({ over, bill: null })], [null, 109, null]);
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
  assert.deepEqual(red, Object.entries(pictures).filter(([, { picture, held }]) => picture.right && picture.wide || held.real?.asks).map(([name]) => name));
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
  const chosen = (name, settings = {}) => {
    const html = drawn({ ...pictures[name], settings: { ...pictures[name].settings, ...settings } }), group = html.slice(html.indexOf('aria-labelledby="opponent"')), [choice, line] = group.split(/<p class="stands[^>]*>/);
    assert.deepEqual(plain(choice).match(/stark|mittel|einfach/g), ['stark', 'mittel', 'einfach']);
    return [Object.keys(OPPONENTS)[each(choice, /<button[^>]*aria-pressed="(true|false)"/g).indexOf('true')], plain(line.slice(0, line.indexOf('</p>')))];
  };
  const costs = STRONG.costs(FILES.large.bytes), [, room] = /<p class="stands[^>]* data-room="([^"]*)"/.exec(drawn(pictures.settings));
  for (const words of [STRONG.loading(1), STRONG.failed(), STRONG.givenUp(), costs]) assert.ok(words.length <= room.length, `there is room for "${words}", and nothing moves as it comes`);
  assert.deepEqual(chosen('settings'), ['klein', costs]);
  assert.deepEqual(chosen('settings-simple'), ['einfach', costs]);
  assert.deepEqual(chosen('settings-large'), ['gross', '']);
  assert.deepEqual(chosen('settings-loading'), ['gross', STRONG.loading(0.4)]);
  assert.deepEqual([chosen('settings-failed'), chosen('settings-given-up')], [['klein', STRONG.failed()], ['gross', STRONG.givenUp()]], 'what comes back by itself, and what does not');
  assert.deepEqual([chosen('settings'), chosen('settings-simple')].map(([, line]) => line), [costs, costs]);
  // Once it is on the device, as for a deal that one has looked back at, it costs nothing.
  assert.ok(plain(drawn(pictures.settings)).includes(costs) && !plain(drawn({ ...pictures.settings, costs: 0 })).includes(costs));
  // Whoever has tips has what the strong ones need already.
  for (const tips of ['wunsch', 'immer']) assert.deepEqual([chosen('settings', { tips }), chosen('settings-simple', { tips }), chosen('settings-failed', { tips })], [['klein', ''], ['einfach', ''], ['klein', STRONG.failed()]]);
});

/** What stands over the open dialog, or in it. */
const sheet = html => html.slice(html.indexOf('<dialog')), table = html => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
const isChecked = input => / checked/.test(input), isDisabled = input => / disabled/.test(input);

test('a flag lies on its card or button, and is heard with the name of it', () => {
  const flagged = Object.entries(pictures).filter(([, { picture }]) => Object.keys(picture.flags).length);
  assert.ok(flagged.length > 25, `${flagged.length} pictures with flags`);
  for (const [name, shown] of flagged) {
    const html = table(drawn(shown)), { flags } = shown.picture, buttons = each(html, /(<button[^>]*>(?:(?!<\/button>).)*class="flag(?:(?!<\/button>).)*<\/button>)/gs);
    // The flags of a hand that is asked for a word lie on the buttons, whose games may be picked already.
    assert.equal(buttons.length, Object.keys(flags).length, name);
    for (const [move, { kind, words, spoken }] of Object.entries(flags)) {
      const own = buttons.filter(button => plain(button).includes(words) && (/class="flag[^"]*\bshare\b/.test(button) ? 'share' : 'tip') === kind);
      if (move < 32) assert.ok(own.some(button => button.includes(`aria-label="${cardName(Number(move), shown.hand.trumps.includes(Number(move)))}, ${spoken}"`)), `${name}: ${cardName(Number(move))}`);
      else assert.ok(own.some(button => plain(button).endsWith(`, ${spoken}`)), `${name}: ${words}`);
    }
  }
  // Once the game of the tip is picked the button that names it has no flag: that is on the panel.
  const { held, ...naming } = pictures['tip-name'], named = table(drawn({ ...naming, held: { ...held, picked: 1 } }));
  assert.deepEqual([named, named.slice(named.indexOf('<footer'))].map(html => each(html, /(class="flag)/g).length), [1, 0]);
  assert.match(drawn(pictures['tip-shares']), /aria-label="Gras-Unter, Trumpf, Tipp, 57 Prozent"/);
  assert.match(drawn(pictures.tip), /aria-label="Gras-Unter, Trumpf, Tipp"/);
});

test('the tip is told in a line of its own, beside the one for all that is said and played', () => {
  const lines = shown => each(drawn(shown), /<p class="visually-hidden" role="status">([^<]*)<\/p>/g);
  assert.deepEqual([lines(pictures['tip-shares']).at(-1), lines(pictures['tip-ask']).at(-1)], ['Tipp: Gras-Unter, 57 Prozent.', '']);
  assert.ok(!lines(pictures.tip)[0].includes('Tipp'));
});

test('the button for a tip is in the foot while cards are played and as you name a game, and else over the hand, and is the last to come to with the keys', () => {
  const asks = shown => { const html = table(drawn(shown)); return [each(html, /<div class="([^"]*\bask\b[^"]*)"/g).map(classes => classes.split(' ')[0]), html.indexOf('class="ask') > html.indexOf('</footer>')]; };
  assert.deepEqual(['tip', 'tip-name', 'tip-say', 'offer', 'turn'].map(name => asks(pictures[name])), [[['right'], false], [['left'], false], [['ask'], true], [['ask'], true], [[], false]]);
  const button = shown => /<div class="[^"]*\bask\b[^"]*">(?:(?!<button).)*<button([^>]*)>/s.exec(drawn(shown))[1];
  assert.deepEqual(['tip-ask', 'tip-turn', 'tip', 'offer'].map(name => { const own = button(pictures[name]); return [own.includes('aria-disabled="true"'), own.includes('aria-haspopup="dialog"')]; }), [[false, false], [true, false], [false, true], [false, true]]);
});

test('at the right of the foot there is never more than one thing, and the place of a button for a tip is kept only where one may still come, which is nowhere while the KI plays for you', () => {
  const rights = html => { const foot = html.slice(html.indexOf('<footer'), html.indexOf('</footer>')); return each(foot, /<div class="(right[^"]*)"/g).map(classes => classes.split(' ').find(name => name === 'room' || name === 'ask') ?? 'right'); };
  const own = Object.fromEntries(Object.entries(pictures).map(([name, shown]) => [name, rights(drawn(shown))]));
  const there = Object.fromEntries(SIDES.map(name => [name, rights(render(SideScreen, { props: { ...sideOf(name, { Deal }), on, ondone() {} } }).body)]));
  for (const [name, all] of Object.entries({ ...own, ...there })) assert.ok(all.length < 2, `${name}: ${all}`);
  assert.deepEqual(['warn', 'warn-costs', 'tip-thrown', 'warn-thrown', 'thrown', 'warn-kontra'].map(name => own[name]), [['room'], ['ask'], ['right'], ['right'], ['right'], ['right']]);
  assert.deepEqual([there['again-thrown-warn'], SIDES.filter(name => name.startsWith('watch') && there[name].some(one => one !== 'right'))], [['right'], []]);
});

test('with a mouse a card takes two clicks where you are to be warned between them, and while the KI plays for you nobody is', async () => {
  const Warns = await svelteModule('<script>let { warns } = $props();</script><u data-warns={warns}></u>'), There = await componentLoader({ 'faces.js': moduleUrl(`export { default as Shapes, default as Face, default as Back, default as Sign, default as Token } from ${JSON.stringify(face)};`), 'Hand.svelte': Warns })('SideScreen.svelte');
  const warns = (name, tips) => { const { side, settings, network, ki } = SIDE[name]; return /data-warns="(\w+)"/.exec(render(There, { props: { side, settings: { ...settings, tips }, network, ki, on, ondone() {} } }).body)[1]; };
  assert.deepEqual(['aus', 'warnen', 'wunsch', 'immer'].map(tips => [warns('again', tips), warns('watch', tips)]), [['false', 'false'], ['true', 'false'], ['false', 'false'], ['false', 'false']]);
});

test('the menu says that help is on, and the settings lead to it', () => {
  const menu = shown => /<button class="menu[^>]*aria-label="([^"]*)"[^>]*>((?:(?!<\/button>).)*)/s.exec(drawn(shown)).slice(1).map(part => plain(part));
  assert.deepEqual([menu(pictures.turn), menu(pictures.tip)], [['Einstellungen', ''], ['Einstellungen, Hilfe an', 'Hilfe']]);
  for (const [name, isOn] of [['settings', false], ['settings-help', true]]) assert.ok(plain(sheet(drawn(pictures[name]))).includes(HELP_IS(isOn)), name);
});

test('the sheet for help has one of four choices for the tips, says what they cost and then how it stands with the KI, and has no shares without tips', () => {
  const look = name => {
    const html = sheet(drawn(pictures[name])), [, shares, twice] = each(html, /(<input[^>]*type="checkbox"[^>]*>)/g);
    return { when: each(html, /<button[^>]*aria-pressed="(true|false)"/g).indexOf('true'), line: /<p class="stands[^>]*>([^<]*)</.exec(html)[1], shares: [isChecked(shares), isDisabled(shares)], twice: [isChecked(twice), isDisabled(twice)] };
  };
  const [AUS, WARNEN, WUNSCH, IMMER] = Object.keys(TIPS_WHEN).keys(), twice = [true, false], costs = KI.costs(FILES.large.bytes);
  assert.deepEqual(look('help'), { when: AUS, line: costs, shares: [false, true], twice });
  assert.deepEqual(look('help-strong'), { when: AUS, line: '', shares: [false, true], twice }, 'the strong opponents have it already');
  assert.deepEqual(look('help-on'), { when: WUNSCH, line: '', shares: [true, false], twice });
  // You are warned between two taps, so there have to be two, whatever was set before.
  assert.deepEqual([look('help-warns'), pictures['help-warns'].settings.twice], [{ when: WARNEN, line: '', shares: [false, false], twice: [true, true] }, false]);
  const isNeeded = name => plain(sheet(drawn(pictures[name]))).includes(TWICE_TO_WARN);
  assert.deepEqual(['help', 'help-on', 'help-warns'].map(isNeeded), [false, false, true]);
  assert.deepEqual(look('help-loading'), { when: IMMER, line: KI.loading(.41), shares: [false, false], twice });
  assert.deepEqual(look('help-failed'), { when: IMMER, line: KI.failed(), shares: [true, false], twice });
  assert.deepEqual(look('help-given-up'), { when: IMMER, line: KI.givenUp(), shares: [false, false], twice });
  assert.equal(/<p class="stands[^>]*>([^<]*)</.exec(sheet(drawn({ ...pictures.help, costs: 0 })))[1], '', 'nor does it cost anything once it is on the device');
  // How it stands with the opponents' own network is told in the settings alone.
  const { help } = pictures, line = (tips, ki, network) => /<p class="stands[^>]*>([^<]*)</.exec(sheet(drawn({ ...help, settings: { ...help.settings, tips }, ki, network })))[1];
  for (const network of [{ state: 'loading', part: .7 }, { state: 'failed', part: 0 }]) assert.deepEqual([line('aus', { state: 'off', part: 0 }, network), line('immer', { state: 'loading', part: 0 }, network), line('immer', { state: 'ready', part: 1 }, network)], [costs, KI.loading(0), '']);
});

test('behind a tip stands all that is said of it, a bar for each share, and what each card brings less', () => {
  for (const [name, shown] of Object.entries(pictures).filter(([, { held }]) => held.sheet === 'more')) {
    const html = sheet(drawn(shown)), text = plain(html), { title, says, rows, costs } = moreOf(shown.state, shown.held.tip), hasShares = rows.length > 0 && rows[0].part !== null;
    for (const words of [title, ...says]) assert.ok(text.includes(words), `${name}: ${words}`);
    assert.deepEqual(each(html, /<li[^>]*><span class="visually-hidden">([^<]*)</g), rows.map(({ words, part, isTip, less }) => [words, ...part === null ? [] : [percentSpoken(part)], ...isTip || less === null ? [] : [lessSpoken(less)]].join(', ')), name);
    assert.deepEqual(each(html, /style="width: ?([^;"]*)/g), rows.filter(({ part }) => part !== null && percent(part) !== percent(0)).map(({ part }) => `${100 * part}%`), name);
    assert.deepEqual(each(html, /<span class="less[^"]*" aria-hidden="true">([^<]*)</g), costs ? rows.map(({ isTip, less }) => (isTip ? TIP : costs === 'asked' ? '…' : costs === 'lost' ? '' : lessThanTip(less))) : [], name);
    assert.deepEqual([LESS, LESS_LOST].map(words => text.includes(words)), [costs === 'asked' || costs === 'there', costs === 'lost'], name);
    assert.deepEqual(each(html, /<li class="([^"]*)"/g).map(classes => classes.includes('tip')), rows.map(({ isTip }) => isTip), name);
    assert.equal(text.includes(SURE), hasShares, name);
    if (hasShares) assert.ok(text.includes(percent(rows[0].part)), name);
  }
});

test('under what was said stand the trumps of the game, what the cards count and what is needed; before there is a game only what was said', () => {
  const cards = html => each(html, /<li role="img" aria-label="([^"]*)"/g);
  for (const name of ['said', 'said-wenz', 'longest-said']) {
    const { state: { view } } = pictures[name], html = sheet(drawn(pictures[name])), text = plain(html);
    assert.deepEqual(cards(html), view.trumps.map(card => cardName(card)), name);
    assert.deepEqual([text.includes(TRUMPS), text.includes(COUNTS), text.includes(needs(view.game))], [true, !view.game.tout, true], name);
  }
  const early = sheet(drawn(pictures['said-early']));
  assert.deepEqual([cards(early), plain(early).includes(TRUMPS), plain(early).includes('Ich spiele')], [[], false, true]);
});

/** The entries of a list of marks, and what lies on the cards among its samples. */
const marksIn = html => ({ entries: each(html, /<div data-mark=("\w+"[^>]*>(?:(?!<\/dd>).)*)/gs), cards: each(html, /<span class="card([^"]*)"/g).map(classes => ['trump', 'veiled'].filter(mark => new RegExp(`\\b${mark}\\b`).test(classes)).join()), rings: each(html, /data-ring="(\w+)"/g) });
test('every mark is explained beside a sample of it, which is not read out: those of the table, and over a review its own', () => {
  const over = drawn(pictures['review-guide']), [table, review] = [sheet(drawn(pictures.guide)), over.slice(over.lastIndexOf('<dialog'))].map(marksIn);
  for (const [marks, { entries }] of [[MARKS, table], [REVIEW_MARKS, review]]) {
    assert.deepEqual(entries.map(entry => /"(\w+)"/.exec(entry)[1]), marks.map(({ mark }) => mark));
    marks.forEach(({ mark, name, means }, index) => {
      const entry = entries[index], isDrawn = entry.includes('aria-hidden="true"');
      assert.ok(plain(entry).includes(name) && plain(entry).endsWith(means), mark);
      assert.equal(isDrawn, !['trumps', 'suits', 'lacks', 'ki', 'sure', 'opened', 'prices', 'keys'].includes(mark), mark);
    });
    // Every move that is not the KI's has a dark flag, and its own a light one with its share.
    const flag = mark => { const entry = entries[marks.findIndex(one => one.mark === mark)], [, classes, words] = /<span class="(flag[^"]*)"><span aria-hidden="true">([^<]*)</.exec(entry); return [classes.includes('share'), words]; };
    assert.deepEqual(['clear', 'share'].map(flag), [[false, percent(.57)], [true, percent(.35)]]);
    if (marks === MARKS) assert.deepEqual(flag('tip'), [false, TIP]);
  }
  assert.deepEqual([table.cards, table.rings], [['trump', '', '', 'veiled'], ['takes', 'lifted']]);
  assert.deepEqual([review.cards, review.rings], [['', 'veiled', ''], ['takes', 'lifted']]);
});

// ---- What you can keep count of.

test('the two fields are buttons that say in full what they show, and at a name stands what he has none of in place of his total', () => {
  for (const name of Object.keys(COUNTED)) {
    const shown = counts(name, { Deal }), html = drawn(shown), main = html.slice(0, html.indexOf('</main>')), { fields, seats } = shown.picture;
    const labels = [...main.matchAll(/<button class="tally[^"]*"[^>]*aria-haspopup="dialog" aria-label="([^"]*)"/g)].map(([, label]) => label);
    assert.deepEqual(labels, [...fields.spoken, fields.spoken.join(' ')], `${name}: one in each corner, and one in their place on a phone on its side`);
    const text = plain(main), { line } = shown.picture;
    assert.equal(/<p class="line[^"]* long"/.test(main), line.length > 30, `${name}: ${line}`);
    for (const words of [fields.trumps, ...fields.augen, ...fields.sau ?? []]) assert.ok(text.includes(words), `${name}: ${words}`);
    assert.deepEqual(each(main, /class="free[^"]*" role="img" aria-label="([^"]*)"/g), [1, 2, 3].flatMap(place => (seats[place].free ? [seats[place].free.spoken] : [])), name);
    for (const { free, total } of seats.slice(1)) assert.ok(free || text.includes(total), name);
  }
  // Whoever does not count has none of it in the page, seen or unseen.
  const { state, held, picture, ...more } = counts('tally', { Deal }), { fields: _, seats, ...bare } = picture;
  const drawnWith = line => drawn({ ...more, state, held: { ...held, tally: null }, picture: { ...bare, line, fields: null, seats: seats.map(({ free: _, ...seat }) => seat) } }), without = drawnWith(picture.line);
  assert.doesNotMatch(without, /class="(tally|free|counts)/);
  assert.doesNotMatch(drawnWith('a'.repeat(40)), /class="line[^"]* long/);
});

test('the sheet has every card that is out, by name for whoever does not see it, who can have what, and the button for a guess only where there is a KI', () => {
  const names = Object.keys(COUNTED).filter(name => COUNTED[name].held.sheet === 'out');
  assert.ok(names.length > 10);
  for (const name of names) {
    const shown = counts(name, { Deal }), html = sheet(drawn(shown)), text = plain(html), { held: { tally, guess }, state: { view } } = shown, out = outOf(tally, view);
    assert.match(html, new RegExp(`aria-label="${OUT}"`));
    for (const { words, spoken, cards } of out.rows) for (const said of [words, spoken, ...cards.map(({ with: name }) => name)]) assert.ok(text.includes(said), `${name}: ${said}`);
    for (const said of [...out.augen, out.sau, ...(!guess || guess.parts && guessesOf(guess.parts, tally, view).length ? out.names : [])]) assert.ok(text.includes(said), `${name}: ${said}`);
    const cells = each(html, /<td class="[^"]*">([^<]*)<\/td>/g).filter(cell => Object.values(HAS).includes(cell));
    // What the KI guesses takes the place of what is certain.
    assert.deepEqual(cells, guess ? [] : out.who.flatMap(({ has }) => has.map(one => HAS[one])), name);
    assert.equal(text.includes(GUESS), Boolean(shown.canGuess), name);
    const likely = guess?.parts ? guessesOf(guess.parts, tally, view) : [];
    if (guess?.missing) assert.ok(text.includes(noGuess({ missing: guess.missing, part: shown.part })), name);
    else if (guess?.parts && !likely.length) assert.ok(text.includes(GUESS_NOTHING), name);
    for (const { card, parts } of likely.slice(0, Math.max(3, out.who.length))) assert.ok(text.includes(`${cardName(card)}`) && parts.every(part => text.includes(guessed(part))), `${name}: ${cardName(card)}`);
  }
});

// ---- After a deal.

/** Every review in the gallery, with what is drawn of it and the sheet. */
const reviews = Object.entries(pictures).filter(([, { held }]) => held.sheet === 'review').map(([name, shown]) => [name, pastOf(shown.held.review, shown.held.asked, shown.ki), sheet(drawn(shown)).split('</dialog>')[0]]);
const reviewOf = name => reviews.find(([other]) => other === name).slice(1), buttonsOf = html => each(html.slice(html.indexOf('class="buttons')), /(<button[^>]*>(?:(?!<\/button>).)*)/gs);
const labelsOf = html => each(html, /aria-label="([^"]*)"/g);

test('a line of the bill is a button that says whether it is open, and what stands in one that is', () => {
  for (const [name, shown] of Object.entries(pictures).filter(([, { held }]) => held.sheet === 'bill')) {
    const { state: { bill, view }, held: { part: open } } = shown, html = sheet(drawn(shown)), lines = each(html, /(<button[^>]*aria-expanded="(?:(?!<\/button>).)*)/gs);
    assert.deepEqual(lines.map(line => plain(line).replace(/\s+/g, ' ').trim()), bill.parts.map(entry => `${part(entry, view.game)} ${amount(entry)}`), name);
    assert.deepEqual(lines.map(line => /aria-expanded="(\w+)"/.exec(line)[1]), bill.parts.map((_, line) => String(line === open)), name);
    for (const [line, { what, count }] of bill.parts.entries()) {
      const means = /<div class="means[^>]*>((?:(?!<\/div>).)*)/s.exec(html.slice(html.indexOf(`id="line-${line}"`) - 40))[1], isCards = line === open && what === 'laufende', cards = view.trumps.slice(0, count);
      assert.equal(plain(means).trim(), line === open ? `${partMeans(what, bill)}${isCards ? ` ${cardNames(cards)}` : ''}` : '', name);
      assert.deepEqual(each(means, /data-card="(\d+)"/g).map(Number), isCards ? cards : [], `${name}: the cards themselves`);
    }
  }
});

test('from the bill one looks back at the deal, but not after a Sie, and between the two buttons that were there before', () => {
  const words = name => buttonsOf(sheet(drawn(pictures[name]))).map(button => plain(button).trim());
  assert.deepEqual([words('bill'), words('bill-sie')], [[ALL_TRICKS, REVIEW, NEXT_DEAL], [NEXT_DEAL]]);
  // A deal that was thrown in has no bill, so the button stands beside you.
  const foot = held => { const html = drawn({ ...pictures.thrown, held: { ...pictures.thrown.held, ...held }, picture: { ...pictures.thrown.picture, ...(held.decided ? {} : { right: null }) } }); return html.slice(html.indexOf('<footer')); };
  assert.match(foot({ decided: true }), new RegExp(`<div class="right[^>]*><button class="(?![^"]*costs)[^>]*aria-haspopup="dialog"[^>]*><span[^>]*><!--.*?-->?.*${REVIEW}`, 's'));
  assert.ok(!plain(foot({ decided: false })).includes(REVIEW));
});

test('the review says what was played, how it stood and what became of it, and every sentence', () => {
  assert.equal(reviews.length, 44);
  for (const [name, { title, played, stake, count, had, took, says }, html] of reviews) {
    const inOneLine = words => words.replace(/\s+/g, ' ').trim(), text = inOneLine(plain(html));
    assert.equal(labelsOf(html)[0], title, name);
    for (const words of [`${played} ${stake}`, count, had, took, ...says.map(({ about, words, more }) => `${about} ${words}${more ? ` ${more.words}` : ''}`)]) assert.ok(text.includes(inOneLine(words)), `${name}: ${words}`);
    // What only takes the room of something is neither seen nor read out.
    assert.deepEqual(each(html, /<p class="says([^"]*)"/g).filter(classes => /roomy/.test(classes)).length, each(html, /(<span class="room[^"]*" aria-hidden="true">)/g).length, name);
    assert.equal(each(html, /(<span class="room)/g).length, says.filter(({ room }) => room).length, name);
    assert.deepEqual(each(html, /<p class="says([^"]*)"/g).map(classes => !/waits/.test(classes)), says.filter(({ words }) => words).map(({ known }) => known), `${name}: what is still to come is fainter`);
  }
});

test('the strip is one control that says where it stands, with a column for each decision and a line under the cards', () => {
  for (const [name, { columns, at, spoken }, html] of reviews) {
    const strip = /<div class="strip[^>]*>/.exec(html)?.[0], all = html.split('<div class="column').slice(1);
    if (at < 0) { assert.equal(strip, undefined, name); continue; }
    assert.deepEqual(['role', 'tabindex', 'aria-valuenow', 'aria-valuemax', 'aria-valuetext'].map(what => new RegExp(` ${what}="([^"]*)"`).exec(strip)[1]), ['slider', '0', String(at + 1), String(columns.length), spoken], name);
    assert.equal(all.length, columns.length, name);
    all.forEach((column, nth) => {
      const { words, mark, less, won } = columns[nth], end = column.indexOf('<div'), own = end < 0 ? column : column.slice(0, end);
      assert.deepEqual([/^[^"]*\bchosen\b/.test(own), plain(own.split('<ul')[0]).replace(/\s/g, '').includes(`${words}${less ? costMark(less) : ''}`), /<path|<circle/.test(own.split('<svg').at(-1)) && !less], [nth === at, true, mark !== null && !less], `${name}, ${nth}`);
      assert.deepEqual(each(own, /<i class="([^"]*)"/g).map(classes => (/\bwon\b/.test(classes) ? true : /\blost\b/.test(classes) ? false : null)), won ?? [], `${name}, ${nth}`);
    });
  }
});

test('all hands lie open, each as a list with its name, and the card of the trick says what it was', () => {
  for (const [name, { others, trumps }, html] of reviews) for (const { place, lies, led, takes, later, hand, tag } of others) {
    const row = html.slice(html.indexOf(`aria-label="${cardsOf(place)}"`)).split('</ul>')[0], cards = lies === null ? hand : [lies, ...hand], [who] = html.split(`aria-label="${cardsOf(place)}"`)[0].split('<div class="other').slice(-1);
    assert.deepEqual(labelsOf(row).slice(1), cards.map(card => [cardName(card, trumps.includes(card)), card === lies && led ? LAY.led : '', card === lies && later ? LAY.later : ''].filter(Boolean).join(', ')), name);
    assert.deepEqual([/<b[^>]*>1\.<\/b>/.test(who), plain(who).includes(tag)], [led, true], name);
    assert.deepEqual([each(row, /class="card([^"]*)"/g).map(classes => /veiled/.test(classes)), each(row, /data-ring="(\w+)"/g)], [cards.map(card => card === lies && later), takes ? ['takes'] : []], name);
  }
});

test('of your cards the one that you played is lifted, the one that is spoken of has the ring, and only one that might have gone can be pressed', () => {
  for (const [name, { hand, trumps }, html] of reviews) {
    const row = html.slice(html.indexOf(`aria-label="${YOUR_CARDS}"`)).split('class="aside')[0], cards = each(row, /(<button(?:(?!<\/button>).)*)/gs);
    assert.deepEqual(cards.map(button => labelsOf(button)[0]), hand.map(({ card, played, lies, flag }) => [cardName(card, trumps.includes(card)), lies ? LAY.led : played ? LAY.yours : '', flag?.spoken].filter(Boolean).join(', ')), name);
    assert.deepEqual(cards.map(button => />1\.<\/b>/.test(button)), hand.map(({ lies }) => lies), `${name}: your lead has the mark of one`);
    assert.deepEqual(cards.map(button => [/class="[^"]*\bplayed\b/.test(button), /data-ring="lifted"/.test(button), /aria-disabled="true"/.test(button), /aria-pressed="true"/.test(button), /\bveiled\b/.test(button), plain(button).includes('%') || /class="flag/.test(button)]),
      hand.map(({ open, closed, played, lies, asked, flag }) => [played || lies, asked, !open, asked, closed, flag !== null]), name);
  }
  const [{ hand }] = reviewOf('review-card');
  assert.ok(hand.some(({ played, asked }) => played && !asked) && hand.some(({ played, asked }) => asked && !played), 'also where these are two');
});

test('the answers to a question stand below, with yours marked and the KI\'s flag, and are no buttons', () => {
  let count = 0;
  for (const [name, { answers }, html] of reviews) {
    const aside = html.slice(html.indexOf('class="aside')).split('class="buttons')[0], all = each(aside, /(<li(?:(?!<\/li>).)*)/gs);
    count += all.length;
    assert.ok(!aside.split('</ul>')[0].includes('<button') || !answers.length, name);
    assert.deepEqual(all.map(one => [/<span class="visually-hidden[^>]*>([^<]*)</.exec(one)[1], /^<li class="[^"]*\bchosen\b/.test(one), plain(one).trim().split(', ').slice(-1)[0].endsWith('Prozent')]),
      answers.map(({ words, said, flag }) => [`${words}${said ? `, ${LAY.said}` : ''}`, said, Boolean(flag?.spoken.endsWith('Prozent'))]), name);
  }
  assert.ok(count > 10, `${count} answers`);
});

test('at the foot stand back, the way to play on from here, what the marks mean, and a step to either side, faint where there is none', () => {
  const buttons = name => buttonsOf(reviewOf(name)[1]).map(button => `${plain(button).trim().replace(/\s+/g, ' ')}${/aria-disabled="true"/.test(button) ? ' (faint)' : ''}`), ways = ['Zurück', 'Ab hier nochmal', `${GUIDE} ?`];
  assert.deepEqual(['review', 'review-say', 'review-thrown'].map(buttons), [[...ways, STEPS.back, STEPS.on], [...ways, `${STEPS.back} (faint)`, STEPS.on], [...ways, STEPS.back, `${STEPS.on} (faint)`]]);
  assert.equal(buttons('review-opening')[1], 'Ab hier nochmal (faint)', 'as long as no step is on show');
  // The sign is only seen, and the name of the list is heard.
  const [, , asks] = buttonsOf(reviewOf('review')[1]);
  assert.match(asks, /aria-haspopup="dialog".*visually-hidden[^>]*>.*Zeichen.*<span aria-hidden="true">\?<\/span>/s);
});

test('the button that brings the KI stands among the sentences, where its own would be, and calls it off while it comes as you wished', () => {
  for (const [name, wanted, after] of [['review-off', loadKi(FILES.large.bytes), ''], ['review-failed', 'Nochmal versuchen', 'Ohne KI.'], ['review-loading', 'Abbrechen', 'Lädt noch: 41\u00a0%'], ['review', null, null]]) {
    const [{ says }, html] = reviewOf(name), aside = html.slice(html.indexOf('class="aside')).split('class="buttons')[0], pressed = each(aside, /(<button[^>]*>(?:(?!<\/button>).)*)/gs).map(button => plain(button).trim());
    assert.deepEqual(pressed, wanted ? [wanted] : [], name);
    if (!wanted) continue;
    const [before] = aside.split('<button'), last = says.at(-1).words;
    assert.ok(plain(before).trim().endsWith(after || 'mit.') && plain(aside).indexOf(wanted) < plain(aside).indexOf(last), `${name}: after what the card does, and before the open cards`);
  }
});

test('the sheet for help leads to the KI that one watches and to the earlier deals side by side', () => {
  const ways = drawn(pictures.help).split('<div class="pair').slice(1).map(row => each(row.split('</div>')[0], /<button[^>]*>(.*?)<\/button>/gs).map(button => plain(button).trim().replaceAll('\u00a0', ' ').replace(/\s+/g, ' ')));
  assert.deepEqual(ways, [['Zuschauen lädt einmal 55 MB', 'Frühere Spiele'], ['Ganzes Spiel lädt einmal 55 MB', 'Abrechnung']]);
});

test('the list of earlier deals has a row for each, which is heard in full, and only what can be opened is a button; for the Tab key all of them are one stop', () => {
  for (const name of ['earlier', 'earlier-given', 'earlier-counting', 'longest-earlier']) {
    const { held, costs } = pictures[name], { rows, line, yours, press } = earlierOf(held.earlier, costs), html = drawn(pictures[name]), sheet = html.slice(html.indexOf('<dialog')), items = each(sheet, /<li[^>]*>(.*?)<\/li>/gs), text = plain(sheet);
    assert.equal(items.length, rows.length, name);
    for (const [nth, { opens, spoken, number, played, says, paid, cost, tipped }] of rows.entries()) {
      const [item, seen] = [items[nth], plain(items[nth].split('aria-hidden="true"')[1] ?? '')];
      assert.deepEqual([/<button/.test(item), plain(item.split('aria-hidden="true"')[0]).includes(spoken)], [opens, true], `${name}: ${spoken}`);
      for (const words of [number, played, says, paid, cost, tipped ? TIP : '']) assert.ok(seen.replaceAll('\u2060', '').includes(words) || plain(item).includes(words), `${name}: ${words}`);
    }
    assert.equal(each(items.join(''), /<button[^>]*(tabindex="0")/g).length, 1, name);
    for (const words of [line, yours, press.words, 'gebracht', 'verschenkt']) assert.ok(text.includes(words), `${name}: ${words}`);
  }
  const none = drawn(pictures['earlier-none']), foot = html => buttonsOf(html.slice(html.lastIndexOf('class="buttons')));
  assert.ok(plain(none).includes('Noch kein Spiel zu Ende.') && !/<li/.test(none.slice(none.indexOf('<dialog'))) && !plain(none.slice(none.indexOf('<dialog'))).includes('gebracht'));
  assert.deepEqual(['earlier-none', 'earlier-given', 'earlier', 'earlier-counting'].map(name => { const [one, done] = foot(drawn(pictures[name])); return [plain(one).trim(), /aria-disabled/.test(one), plain(done).trim()]; }),
    [['Alle nachrechnen', true, 'Fertig'], ['Alle nachrechnen', true, 'Fertig'], ['Alle nachrechnen', false, 'Fertig'], ['Halt', false, 'Fertig']]);
  assert.match(plain(foot(drawn(pictures['earlier-first']))[0]), /lädt einmal 55 MB/);
  // Whatever the button says by turns, it has the room for the most of it.
  const roomOf = name => { const [button] = foot(drawn(pictures[name])); return [/data-room="([^"]*)"/, /data-room-small="([^"]*)"/].map(room => room.exec(button)?.[1].replaceAll('\u00a0', ' ') ?? ''); };
  assert.deepEqual(['earlier-first', 'earlier-counting', 'earlier-failed', 'earlier'].map(roomOf), [...Array(3).fill(['Alle nachrechnen', 'lädt einmal 55 MB']), ['Alle nachrechnen', '']]);
});

test('a deal that was opened from the list lies over it, and the list stays', () => {
  const { held, ...picture } = pictures.review, html = drawn({ ...picture, held: { ...held, earlier: pictures.earlier.held.earlier } }), dialogs = each(html, /<dialog[^>]*aria-label="([^"]*)"/g);
  assert.deepEqual(dialogs, ['Frühere Spiele', 'Rückblick, Spiel 12']);
});
